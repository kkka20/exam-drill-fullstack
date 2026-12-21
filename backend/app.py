import json
import os
import re
import secrets
from datetime import date, datetime, timedelta
from decimal import Decimal
from functools import wraps
from uuid import UUID

import pymysql
from flask import Flask, g, jsonify, redirect, request, send_from_directory, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash

from database import close_db, execute, get_db, query
from settings import ROOT, database_config, session_secret


TYPES = {"single", "multiple", "judge", "blank", "short", "essay"}
FRONTEND = ROOT / "期末考试刷题系统_源代码"


class ApiError(Exception):
    def __init__(self, message, status=400):
        self.message = message
        self.status = status


def json_value(value):
    return json.loads(value) if isinstance(value, str) else value


def encode(value):
    return json.dumps(value, ensure_ascii=False)


def clean_json(value):
    if isinstance(value, dict):
        return {key: clean_json(item) for key, item in value.items()}
    if isinstance(value, (tuple, list)):
        return [clean_json(item) for item in value]
    if isinstance(value, (datetime, date)):
        return value.isoformat(sep=" ") if isinstance(value, datetime) else value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def success(**data):
    return jsonify(clean_json({"ok": True, **data}))


def payload():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError("请提交 JSON 对象")
    return data


def text(data, field, maximum, required=True):
    value = data.get(field, "")
    if not isinstance(value, str):
        raise ApiError(f"{field} 必须为文本")
    value = value.strip()
    if required and not value:
        raise ApiError(f"{field} 不能为空")
    if len(value) > maximum:
        raise ApiError(f"{field} 不得超过 {maximum} 字")
    return value


def positive_id(value, field="编号"):
    try:
        if isinstance(value, bool) or not re.fullmatch(r"[1-9][0-9]{0,17}", str(value)):
            raise ValueError
        return int(value)
    except (TypeError, ValueError):
        raise ApiError(f"{field}无效") from None


def pagination():
    page = positive_id(request.args.get("page", "1"), "页码")
    size = min(positive_id(request.args.get("size", "20"), "每页数量"), 100)
    return page, size, (page - 1) * size


def require_user(admin=False):
    def decorate(function):
        @wraps(function)
        def wrapped(*args, **kwargs):
            if not g.user:
                raise ApiError("请先登录", 401)
            if admin and g.user["role"] != "admin":
                raise ApiError("仅管理员可以执行此操作", 403)
            return function(*args, **kwargs)
        return wrapped
    return decorate


def can_view_bank(bank):
    if bank["visibility"] == "private":
        return bank["created_by"] == g.user["id"]
    return g.user["role"] == "admin" or bank["status"] == "published"


def can_manage_bank(bank):
    if bank["visibility"] == "private":
        return bank["created_by"] == g.user["id"]
    return g.user["role"] == "admin"


def bank_scope(alias="b", manage=False):
    shared = "1=1" if g.user["role"] == "admin" else ("1=0" if manage else f"{alias}.status='published'")
    return (f"(({alias}.visibility='private' AND {alias}.created_by=%s) OR "
            f"({alias}.visibility='shared' AND {shared}))", [g.user["id"]])


def bank_by_id(bank_id, lock=False, manage=False):
    bank = query("SELECT * FROM question_banks WHERE id=%s" + (" FOR UPDATE" if lock else ""),
                 (bank_id,), one=True)
    if not bank or not can_view_bank(bank):
        raise ApiError("题库不存在或尚未发布", 404)
    if manage and not can_manage_bank(bank):
        raise ApiError("只能管理自己的私有题库，共享题库由管理员维护", 403)
    return bank


def question_by_id(question_id, reveal=False, lock=False, editing=False):
    item = query(
        "SELECT q.*, b.name AS bank_name, b.status AS bank_status, "
        "b.visibility AS bank_visibility, b.created_by AS bank_created_by "
        "FROM questions q JOIN question_banks b ON b.id=q.bank_id WHERE q.id=%s" +
        (" FOR UPDATE" if lock else ""), (question_id,), one=True)
    if not item:
        raise ApiError("题目不存在或已停用", 404)
    bank = {"status": item["bank_status"], "visibility": item["bank_visibility"],
            "created_by": item["bank_created_by"]}
    if not can_view_bank(bank) or (g.user["role"] != "admin" and item["status"] != "active"
                                   and not (editing and can_manage_bank(bank))):
        raise ApiError("题目不存在或已停用", 404)
    if editing:
        reveal = can_manage_bank(bank)
    options = query("SELECT option_label,content,is_correct FROM question_options "
                    "WHERE question_id=%s ORDER BY option_label", (question_id,))
    item["options"] = [option["content"] for option in options]
    if item["type"] == "judge":
        item["options"] = ["正确", "错误"]
    if item["type"] == "blank":
        item["blank_count"] = len(json_value(item["answer"]))
    if reveal:
        if item["type"] in ("single", "multiple"):
            correct = [option["option_label"] for option in options if option["is_correct"]]
            item["answer"] = correct[0] if item["type"] == "single" else correct
        else:
            item["answer"] = json_value(item["answer"])
    else:
        item.pop("answer", None)
        item.pop("analysis", None)
    return item


def validate_question(data):
    bank_id = positive_id(data.get("bank_id"), "题库编号")
    bank_by_id(bank_id, lock=True, manage=True)
    kind = text(data, "type", 20)
    if kind not in TYPES:
        raise ApiError("请选择有效题型")
    stem = text(data, "question", 10000)
    analysis = text(data, "analysis", 10000, False)
    status = data.get("status", "active")
    if status not in ("active", "disabled"):
        raise ApiError("题目状态无效")
    options = data.get("options", [])
    answer = data.get("answer")
    if kind in ("single", "multiple"):
        if not isinstance(options, list) or not 2 <= len(options) <= 8:
            raise ApiError("选择题需要 2 至 8 个选项")
        if any(not isinstance(option, str) or not option.strip() or len(option) > 2000 for option in options):
            raise ApiError("每个选项不能为空且不得超过 2000 字")
        options = [option.strip() for option in options]
        if kind == "single":
            selected = [answer] if isinstance(answer, str) else []
        else:
            selected = list(answer) if isinstance(answer, (str, list)) else []
        valid = [chr(65 + position) for position in range(len(options))]
        if not selected or any(not isinstance(label, str) or label not in valid for label in selected):
            raise ApiError("正确答案必须对应有效选项")
        if len(set(selected)) != len(selected) or (kind == "multiple" and len(selected) < 2):
            raise ApiError("多选题至少选两个不同答案，答案不能重复")
        answer = selected[0] if kind == "single" else sorted(selected)
    elif kind == "judge":
        if answer not in ("正确", "错误"):
            raise ApiError("判断题答案只能是正确或错误")
        options = []
    elif kind == "blank":
        if not isinstance(answer, list) or not answer or len(answer) > 30:
            raise ApiError("填空题答案必须为 1 至 30 项的数组")
        if any(not isinstance(item, str) or not item.strip() or len(item) > 2000 for item in answer):
            raise ApiError("每个填空答案不能为空且不得超过 2000 字")
        answer = [item.strip() for item in answer]
        options = []
    else:
        if not isinstance(answer, str) or not answer.strip() or len(answer) > 10000:
            raise ApiError("请填写参考答案，最多 10000 字")
        answer = answer.strip()
        options = []
    return {"bank_id": bank_id, "type": kind, "question": stem, "answer": answer,
            "analysis": analysis, "options": options, "status": status}


def save_question(data, question_id=None):
    item = validate_question(data)
    stored_answer = None if item["type"] in ("single", "multiple") else encode(item["answer"])
    values = (item["bank_id"], item["type"], item["question"], stored_answer,
              item["analysis"], item["status"])
    if question_id:
        old = question_by_id(question_id, reveal=True, lock=True, editing=True)
        if old["bank_id"] != item["bank_id"]:
            raise ApiError("编辑时不可改变所属题库")
        if data.get("version") != old["version"]:
            raise ApiError("题目已被修改，请刷新后重试", 409)
        execute("UPDATE questions SET bank_id=%s,type=%s,question=%s,answer=%s,"
                "analysis=%s,status=%s,version=version+1 WHERE id=%s", (*values, question_id))
        execute("DELETE FROM question_options WHERE question_id=%s", (question_id,))
    else:
        question_id = execute("INSERT INTO questions "
                              "(bank_id,type,question,answer,analysis,status) VALUES (%s,%s,%s,%s,%s,%s)", values)
    correct = [item["answer"]] if item["type"] == "single" else item["answer"]
    for position, content in enumerate(item["options"]):
        label = chr(65 + position)
        execute("INSERT INTO question_options (question_id,option_label,content,is_correct) "
                "VALUES (%s,%s,%s,%s)", (question_id, label, content, int(label in correct)))
    return question_id


def import_into_bank(bank_id, items):
    bank_by_id(bank_id, lock=True, manage=True)
    if not isinstance(items, list) or not 1 <= len(items) <= 500:
        raise ApiError("每次请导入 1 至 500 道题")
    existing = [question_by_id(row["id"], reveal=True, editing=True) for row in
                query("SELECT id FROM questions WHERE bank_id=%s", (bank_id,))]

    def fingerprint(item):
        options = item["options"] if item["type"] in ("single", "multiple") else []
        return encode([item["type"], item["question"], options, item["answer"]])

    fingerprints = {fingerprint(item) for item in existing}
    added, duplicates = 0, 0
    for position, raw in enumerate(items, 1):
        if not isinstance(raw, dict):
            raise ApiError(f"第 {position} 题格式不正确")
        try:
            item = validate_question({**raw, "bank_id": bank_id})
            key = fingerprint(item)
            if key in fingerprints:
                duplicates += 1
                continue
            save_question({**raw, "bank_id": bank_id})
            fingerprints.add(key)
            added += 1
        except ApiError as error:
            raise ApiError(f"第 {position} 题：{error.message}", error.status) from None
    return added, duplicates


def state_upsert(user_id, question_id, fields):
    execute("INSERT INTO user_question_states (user_id,question_id) VALUES (%s,%s) "
            "ON DUPLICATE KEY UPDATE id=id", (user_id, question_id))
    permitted = {"is_wrong", "is_bookmarked", "is_mastered", "draft"}
    if not fields or set(fields) - permitted:
        raise ApiError("学习状态字段无效")
    assignments = ",".join(f"{field}=%s" for field in fields)
    execute(f"UPDATE user_question_states SET {assignments} WHERE user_id=%s AND question_id=%s",
            (*fields.values(), user_id, question_id))


def record_filters():
    visibility, values = bank_scope()
    conditions = [visibility]
    if g.user["role"] != "admin":
        conditions.append("r.user_id=%s")
        values.append(g.user["id"])
    elif request.args.get("user_id"):
        conditions.append("r.user_id=%s")
        values.append(positive_id(request.args["user_id"]))
    if request.args.get("bank_id"):
        bank_by_id(positive_id(request.args["bank_id"]))
        conditions.append("q.bank_id=%s")
        values.append(positive_id(request.args["bank_id"]))
    result = request.args.get("result", "")
    if result:
        if result not in ("correct", "wrong", "subjective"):
            raise ApiError("作答结果筛选无效")
        conditions.append({"correct": "r.is_correct=1", "wrong": "r.is_correct=0",
                           "subjective": "r.is_correct IS NULL"}[result])
    dates = {}
    for field, comparison in (("start", ">="), ("end", "<")):
        if request.args.get(field):
            try:
                parsed = date.fromisoformat(request.args[field])
                dates[field] = parsed
                if field == "end":
                    parsed += timedelta(days=1)
            except (ValueError, OverflowError):
                raise ApiError("日期格式应为 YYYY-MM-DD") from None
            conditions.append(f"r.submitted_at{comparison}%s")
            values.append(parsed)
    if "start" in dates and "end" in dates and dates["start"] > dates["end"]:
        raise ApiError("开始日期不能晚于结束日期")
    return " AND ".join(conditions), values


def create_app(test_config=None):
    app = Flask(__name__, static_folder=str(FRONTEND), static_url_path="/assets")
    app.config.update(SECRET_KEY=session_secret(), DB_CONFIG=database_config(),
                      SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                      SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE") == "1",
                      PERMANENT_SESSION_LIFETIME=timedelta(hours=8),
                      MAX_CONTENT_LENGTH=12 * 1024 * 1024)
    if test_config:
        app.config.update(test_config)
    app.json.ensure_ascii = False
    app.teardown_appcontext(close_db)

    @app.before_request
    def protect_request():
        g.user = None
        if request.path.startswith("/assets/"):
            return None
        if session.get("user_id"):
            g.user = query("SELECT id,username,role FROM users WHERE id=%s",
                           (session["user_id"],), one=True)
        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            expected = session.get("csrf_token", "")
            provided = request.headers.get("X-CSRF-Token", "")
            if not expected or not secrets.compare_digest(expected, provided):
                raise ApiError("会话校验失败，请刷新页面后重试", 403)
        return None

    @app.after_request
    def response_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        if not request.path.startswith("/assets/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.errorhandler(ApiError)
    def api_error(error):
        return jsonify(ok=False, msg=error.message), error.status

    @app.errorhandler(pymysql.MySQLError)
    def database_error(error):
        app.logger.error("Database operation failed: %s", type(error).__name__)
        if isinstance(error, pymysql.IntegrityError):
            return jsonify(ok=False, msg="数据存在关联或唯一值冲突，请刷新后重试"), 409
        return jsonify(ok=False, msg="数据库暂不可用，请确认 MySQL 服务和连接配置"), 503

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(ok=False, msg={404: "页面或接口不存在", 405: "请求方法不允许",
                                     413: "提交内容过大"}.get(error.code, error.description)), error.code

    @app.get("/login")
    def login_page():
        return send_from_directory(FRONTEND, "login.html")

    @app.get("/index.html")
    def old_index():
        return redirect("/")

    @app.get("/")
    @app.get("/manage")
    @app.get("/editor")
    @app.get("/practice")
    @app.get("/records")
    def page():
        if not g.user:
            return redirect("/login")
        return send_from_directory(FRONTEND, "web.html")

    @app.get("/api/session")
    def api_session():
        if "csrf_token" not in session:
            session["csrf_token"] = secrets.token_urlsafe(32)
        return success(csrf_token=session["csrf_token"], user=g.user)

    @app.get("/api/me")
    @require_user()
    def api_me():
        return success(**g.user, csrf_token=session.get("csrf_token"))

    @app.get("/api/health")
    def health():
        query("SELECT 1", one=True)
        return success(service="exam-drill-training", database=app.config["DB_CONFIG"]["database"])

    @app.post("/api/register")
    def register():
        data = payload()
        username = text(data, "username", 50)
        password = data.get("password", "")
        if len(username) < 3 or not re.fullmatch(r"[\w\-\u3400-\u9fff]+", username):
            raise ApiError("用户名需为 3—50 位字母、数字、中文、下划线或短横线")
        if not isinstance(password, str) or not 6 <= len(password) <= 128:
            raise ApiError("密码长度需为 6—128 位")
        if query("SELECT id FROM users WHERE username=%s", (username,), one=True):
            raise ApiError("用户名已存在", 409)
        execute("INSERT INTO users (username,password_hash,role) VALUES (%s,%s,'student')",
                (username, generate_password_hash(password)))
        get_db().commit()
        return success(msg="注册成功，请登录")

    @app.post("/api/login")
    def login():
        data = payload()
        username = text(data, "username", 50)
        password = data.get("password", "")
        if not isinstance(password, str) or not password or len(password) > 128:
            raise ApiError("请输入有效密码")
        user = query("SELECT * FROM users WHERE username=%s", (username,), one=True)
        if not user or not check_password_hash(user["password_hash"], password):
            raise ApiError("用户名或密码错误", 401)
        session.clear()
        session.permanent = True
        session.update(user_id=user["id"], csrf_token=secrets.token_urlsafe(32))
        return success(username=user["username"], role=user["role"], csrf_token=session["csrf_token"])

    @app.post("/api/logout")
    @require_user()
    def logout():
        session.clear()
        return success()

    @app.get("/api/banks")
    @require_user()
    def banks():
        keyword = request.args.get("search", "").strip()
        if len(keyword) > 100:
            raise ApiError("搜索关键词过长")
        visibility, values = bank_scope(manage=request.args.get("manage") == "1")
        conditions = [visibility, "b.name LIKE %s"]
        values.append("%" + keyword + "%")
        rows = query(
            "SELECT b.*,u.username AS creator,"
            "(SELECT COUNT(*) FROM questions q WHERE q.bank_id=b.id AND q.status='active') AS question_count,"
            "(SELECT COUNT(DISTINCT r.question_id) FROM answer_records r JOIN questions q ON q.id=r.question_id "
            "WHERE q.bank_id=b.id AND r.user_id=%s AND q.status='active') AS practiced_count "
            "FROM question_banks b JOIN users u ON u.id=b.created_by WHERE " +
            " AND ".join(conditions) + " ORDER BY b.updated_at DESC,b.id DESC", [g.user["id"], *values])
        return success(items=rows)

    @app.post("/api/banks")
    @require_user()
    def create_bank():
        data = payload()
        visibility = data.get("visibility", "shared")
        if visibility not in ("shared", "private"):
            raise ApiError("题库可见范围无效")
        if g.user["role"] != "admin" and visibility != "private":
            raise ApiError("学生只能创建仅自己可见的私有题库", 403)
        name = text(data, "name", 100)
        description = text(data, "description", 2000, False)
        status = data.get("status", "published")
        if status not in ("published", "draft"):
            raise ApiError("题库状态无效")
        bank_id = execute("INSERT INTO question_banks (name,description,status,visibility,created_by) "
                          "VALUES (%s,%s,%s,%s,%s)",
                          (name, description, status, visibility, g.user["id"]))
        get_db().commit()
        return success(id=bank_id)

    @app.put("/api/banks/<int:bank_id>")
    @require_user()
    def edit_bank(bank_id):
        bank = bank_by_id(bank_id, lock=True, manage=True)
        data = payload()
        if data.get("visibility", bank["visibility"]) != bank["visibility"]:
            raise ApiError("题库创建后不可改变可见范围")
        status = data.get("status", "published")
        if status not in ("published", "draft"):
            raise ApiError("题库状态无效")
        execute("UPDATE question_banks SET name=%s,description=%s,status=%s WHERE id=%s",
                (text(data, "name", 100), text(data, "description", 2000, False), status, bank_id))
        get_db().commit()
        return success()

    @app.delete("/api/banks/<int:bank_id>")
    @require_user()
    def delete_bank(bank_id):
        bank_by_id(bank_id, lock=True, manage=True)
        if query("SELECT id FROM questions WHERE bank_id=%s LIMIT 1", (bank_id,), one=True):
            raise ApiError("题库中仍有题目，请先处理题目；有历史作答时建议改为草稿", 409)
        execute("DELETE FROM question_banks WHERE id=%s", (bank_id,))
        get_db().commit()
        return success()

    @app.get("/api/questions")
    @require_user()
    def questions():
        page_number, size, offset = pagination()
        managing = request.args.get("manage") == "1"
        visibility, scope_values = bank_scope(manage=managing)
        conditions = [visibility]
        values = [g.user["id"], *scope_values]
        if request.args.get("bank_id"):
            bank_by_id(positive_id(request.args["bank_id"]), manage=managing)
            conditions.append("q.bank_id=%s")
            values.append(positive_id(request.args["bank_id"]))
        kind = request.args.get("type")
        if kind:
            if kind not in TYPES:
                raise ApiError("题型无效")
            conditions.append("q.type=%s")
            values.append(kind)
        search = request.args.get("search", "").strip()
        if len(search) > 100:
            raise ApiError("搜索关键词过长")
        if search:
            conditions.append("q.question LIKE %s")
            values.append("%" + search + "%")
        if (g.user["role"] != "admin" and not managing) or request.args.get("practice") == "1":
            conditions.extend(["b.status='published'", "q.status='active'"])
        scope = request.args.get("scope", "all")
        if scope not in ("all", "wrong", "bookmarked", "unanswered"):
            raise ApiError("练习范围无效")
        if scope in ("wrong", "bookmarked"):
            conditions.append("s.is_wrong=1 AND s.is_mastered=0" if scope == "wrong" else "s.is_bookmarked=1")
        elif scope == "unanswered":
            conditions.append("NOT EXISTS (SELECT 1 FROM answer_records r WHERE r.question_id=q.id AND r.user_id=%s)")
            values.append(g.user["id"])
        base = (" FROM questions q JOIN question_banks b ON b.id=q.bank_id "
                "LEFT JOIN user_question_states s ON s.question_id=q.id AND s.user_id=%s WHERE " +
                " AND ".join(conditions))
        total = query("SELECT COUNT(*) AS total" + base, values, one=True)["total"]
        page_number = min(page_number, max(1, (total + size - 1) // size))
        offset = (page_number - 1) * size
        rows = query("SELECT q.id,q.bank_id,q.type,q.question,q.status,q.version,b.name AS bank_name,"
                     "COALESCE(s.is_wrong,0) AS is_wrong,COALESCE(s.is_bookmarked,0) AS is_bookmarked" +
                     base + " ORDER BY q.id LIMIT %s OFFSET %s", [*values, size, offset])
        return success(items=rows, total=total, page=page_number, size=size)

    @app.get("/api/questions/<int:question_id>")
    @require_user()
    def get_question(question_id):
        item = question_by_id(question_id, editing=request.args.get("edit") == "1")
        item["state"] = query("SELECT is_wrong,is_bookmarked,is_mastered,draft FROM user_question_states "
                              "WHERE user_id=%s AND question_id=%s", (g.user["id"], question_id), one=True) or {}
        if item["state"].get("draft") is not None:
            item["state"]["draft"] = json_value(item["state"]["draft"])
        return success(item=item)

    @app.post("/api/questions")
    @require_user()
    def create_question():
        question_id = save_question(payload())
        get_db().commit()
        return success(id=question_id)

    @app.put("/api/questions/<int:question_id>")
    @require_user()
    def edit_question(question_id):
        save_question(payload(), question_id)
        get_db().commit()
        return success()

    @app.delete("/api/questions/<int:question_id>")
    @require_user()
    def delete_question(question_id):
        item = question_by_id(question_id, lock=True, editing=True)
        bank_by_id(item["bank_id"], lock=True, manage=True)
        if query("SELECT id FROM answer_records WHERE question_id=%s LIMIT 1", (question_id,), one=True):
            raise ApiError("该题已有作答记录，不可删除；请编辑题目并设置为停用", 409)
        execute("DELETE FROM questions WHERE id=%s", (question_id,))
        get_db().commit()
        return success()

    @app.post("/api/banks/<int:bank_id>/import")
    @require_user()
    def import_questions(bank_id):
        added, duplicates = import_into_bank(bank_id, payload().get("questions"))
        get_db().commit()
        return success(added=added, duplicates=duplicates)

    @app.post("/api/banks/import")
    @require_user()
    def import_private_bank():
        data = payload()
        bank_id = execute("INSERT INTO question_banks (name,description,status,visibility,created_by) "
                          "VALUES (%s,%s,'published','private',%s)",
                          (text(data, "name", 100), text(data, "description", 2000, False), g.user["id"]))
        added, duplicates = import_into_bank(bank_id, data.get("questions"))
        get_db().commit()
        return success(id=bank_id, added=added, duplicates=duplicates)

    @app.patch("/api/questions/<int:question_id>/state")
    @require_user()
    def change_state(question_id):
        item = question_by_id(question_id)
        data = payload()
        if not data or set(data) - {"is_wrong", "is_bookmarked", "is_mastered", "draft"}:
            raise ApiError("只允许修改错题、标记、掌握状态或草稿")
        fields = {}
        for field, value in data.items():
            if field == "draft":
                if len(encode(value)) > 20000:
                    raise ApiError("草稿过长")
                fields[field] = encode(value) if value is not None else None
            else:
                if not isinstance(value, bool):
                    raise ApiError("状态必须为布尔值")
                if field == "is_wrong" and item["type"] not in ("short", "essay"):
                    raise ApiError("客观题错题状态由后端判分更新")
                fields[field] = int(value)
        state_upsert(g.user["id"], question_id, fields)
        get_db().commit()
        return success()

    @app.post("/api/questions/<int:question_id>/answers")
    @require_user()
    def submit_answer(question_id):
        data = payload()
        request_id = data.get("request_id")
        try:
            if not isinstance(request_id, str):
                raise ValueError
            request_id = str(UUID(request_id))
        except (ValueError, TypeError, AttributeError):
            raise ApiError("提交编号无效，请刷新后重试") from None
        item = question_by_id(question_id, reveal=True, lock=True)
        if item["status"] != "active" or item["bank_status"] != "published":
            raise ApiError("此题当前不可练习", 409)
        previous = query("SELECT * FROM answer_records WHERE user_id=%s AND request_id=%s",
                         (g.user["id"], request_id), one=True)
        if previous:
            if previous["question_id"] != question_id:
                raise ApiError("提交编号已用于其他题目", 409)
            snapshot = json_value(previous["question_snapshot"])
            return success(id=previous["id"], correct=previous["is_correct"], answer=snapshot["answer"],
                           analysis=snapshot["analysis"], repeated=True,
                           submitted_answer=json_value(previous["submitted_answer"]),
                           question_version=snapshot["version"])
        if data.get("version") != item["version"]:
            raise ApiError("题目已经更新，请重新载入后作答", 409)
        answer = data.get("answer")
        if item["type"] in ("single", "multiple"):
            if item["type"] == "single":
                if not isinstance(answer, str):
                    raise ApiError("请选择一个选项")
                selected = [answer]
                expected = [item["answer"]]
            else:
                if not isinstance(answer, list) or not answer:
                    raise ApiError("请至少选择一个选项")
                selected = answer
                expected = item["answer"]
            valid = [chr(65 + position) for position in range(len(item["options"]))]
            if any(not isinstance(label, str) or label not in valid for label in selected) or len(set(selected)) != len(selected):
                raise ApiError("提交的选项无效")
            correct = int(sorted(selected) == sorted(expected))
        elif item["type"] == "judge":
            if answer not in ("正确", "错误"):
                raise ApiError("请选择正确或错误")
            correct = int(answer == item["answer"])
        elif item["type"] == "blank":
            if not isinstance(answer, list) or len(answer) != len(item["answer"]):
                raise ApiError("请填写全部空格")
            if any(not isinstance(value, str) or not value.strip() or len(value) > 2000 for value in answer):
                raise ApiError("每个空都需要填写，且不得超过 2000 字")
            normalize = lambda value: re.sub(r"\s+", "", value).casefold()
            correct = int(all(normalize(actual) == normalize(expected)
                              for actual, expected in zip(answer, item["answer"])))
        else:
            if not isinstance(answer, str) or not answer.strip() or len(answer) > 10000:
                raise ApiError("请填写作答内容，最多 10000 字")
            correct = None
        snapshot = {key: item[key] for key in ("question", "type", "options", "answer", "analysis", "version")}
        record_id = execute("INSERT INTO answer_records "
                            "(user_id,question_id,request_id,submitted_answer,is_correct,question_snapshot) "
                            "VALUES (%s,%s,%s,%s,%s,%s)",
                            (g.user["id"], question_id, request_id, encode(answer), correct, encode(snapshot)))
        fields = {"draft": None}
        if correct is not None:
            fields.update(is_wrong=int(not correct), is_mastered=0)
        state_upsert(g.user["id"], question_id, fields)
        get_db().commit()
        return success(id=record_id, correct=correct, answer=item["answer"], analysis=item["analysis"],
                       submitted_answer=answer, question_version=item["version"])

    @app.get("/api/records")
    @require_user()
    def records():
        page_number, size, offset = pagination()
        where, values = record_filters()
        base = (" FROM answer_records r JOIN users u ON u.id=r.user_id "
                "JOIN questions q ON q.id=r.question_id JOIN question_banks b ON b.id=q.bank_id WHERE " + where)
        total = query("SELECT COUNT(*) AS total" + base, values, one=True)["total"]
        page_number = min(page_number, max(1, (total + size - 1) // size))
        offset = (page_number - 1) * size
        rows = query("SELECT r.id,r.user_id,u.username,r.question_id,r.submitted_answer,r.is_correct,"
                     "r.question_snapshot,r.submitted_at,b.name AS bank_name" +
                     base + " ORDER BY r.id DESC LIMIT %s OFFSET %s", [*values, size, offset])
        for row in rows:
            row["submitted_answer"] = json_value(row["submitted_answer"])
            row["question_snapshot"] = json_value(row["question_snapshot"])
        return success(items=rows, total=total, page=page_number, size=size)

    @app.get("/api/stats")
    @require_user()
    def stats():
        where, values = record_filters()
        summary = query(
            "SELECT COUNT(*) AS attempts,COUNT(DISTINCT r.question_id) AS practiced,"
            "COUNT(r.is_correct) AS graded,COALESCE(SUM(r.is_correct=1),0) AS correct "
            "FROM answer_records r JOIN questions q ON q.id=r.question_id "
            "JOIN question_banks b ON b.id=q.bank_id WHERE " + where, values, one=True)
        summary["accuracy"] = round(summary["correct"] * 100 / summary["graded"], 1) if summary["graded"] else None
        by_bank = query(
            "SELECT b.id,b.name,COUNT(*) AS attempts,COUNT(r.is_correct) AS graded,"
            "COALESCE(SUM(r.is_correct=1),0) AS correct FROM answer_records r "
            "JOIN questions q ON q.id=r.question_id JOIN question_banks b ON b.id=q.bank_id WHERE " +
            where + " GROUP BY b.id,b.name ORDER BY attempts DESC,b.id", values)
        visibility, scope_values = bank_scope()
        summary["wrong"] = query("SELECT COUNT(*) AS total FROM user_question_states s "
                                  "JOIN questions q ON q.id=s.question_id JOIN question_banks b ON b.id=q.bank_id "
                                  "WHERE s.user_id=%s AND s.is_wrong=1 AND s.is_mastered=0 "
                                  "AND q.status='active' AND b.status='published' AND " + visibility,
                                  (g.user["id"], *scope_values), one=True)["total"]
        return success(summary=summary, by_bank=by_bank)

    @app.get("/api/users")
    @require_user(admin=True)
    def users():
        return success(items=query("SELECT id,username,role,created_at FROM users ORDER BY id"))

    return app


if __name__ == "__main__":
    application = create_app()
    print("刷题宝典 · 数据库实训版")
    print(f"数据库：{application.config['DB_CONFIG']['database']}（原 exam_drill 数据库不修改）")
    application.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5000")), debug=False)
