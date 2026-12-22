package com.example.examdrill.service;

import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.common.ApiException;
import com.example.examdrill.common.Db;
import com.example.examdrill.common.Req;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 题库：共享题库由管理员维护，私有题库仅创建者可见。
 */
@Service
public class BankService {

    private final Db db;

    public BankService(Db db) {
        this.db = db;
    }

    public record Scope(String sql, List<Object> params) {
    }

    public Scope scope(SessionUser user, String alias, boolean manage) {
        String shared = user.isAdmin() ? "1=1" : (manage ? "1=0" : alias + ".status='published'");
        String sql = "((" + alias + ".visibility='private' AND " + alias + ".created_by=?) OR ("
                + alias + ".visibility='shared' AND " + shared + "))";
        List<Object> params = new ArrayList<>();
        params.add(user.id());
        return new Scope(sql, params);
    }

    public boolean canView(Map<String, Object> bank, SessionUser user) {
        if ("private".equals(bank.get("visibility"))) {
            return ((Number) bank.get("created_by")).longValue() == user.id();
        }
        return user.isAdmin() || "published".equals(bank.get("status"));
    }

    public boolean canManage(Map<String, Object> bank, SessionUser user) {
        if ("private".equals(bank.get("visibility"))) {
            return ((Number) bank.get("created_by")).longValue() == user.id();
        }
        return user.isAdmin();
    }

    public Map<String, Object> bankById(long id, boolean lock, boolean manage, SessionUser user) {
        Map<String, Object> bank = db.first("SELECT * FROM question_banks WHERE id=?"
                + (lock ? " FOR UPDATE" : ""), id);
        if (bank == null || !canView(bank, user)) {
            throw new ApiException("题库不存在或尚未发布", 404);
        }
        if (manage && !canManage(bank, user)) {
            throw new ApiException("只能管理自己的私有题库，共享题库由管理员维护", 403);
        }
        return bank;
    }

    public List<Map<String, Object>> list(SessionUser user, String keyword, boolean manage) {
        Scope scope = scope(user, "b", manage);
        String sql = "SELECT b.id,b.name,b.description,b.status,b.visibility,b.created_by,"
                + "DATE_FORMAT(b.created_at,'%Y-%m-%d %H:%i:%s') AS created_at,"
                + "DATE_FORMAT(b.updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at,"
                + "u.username AS creator,"
                + "(SELECT COUNT(*) FROM questions q WHERE q.bank_id=b.id AND q.status='active') AS question_count,"
                + "(SELECT COUNT(DISTINCT r.question_id) FROM answer_records r JOIN questions q ON q.id=r.question_id "
                + "WHERE q.bank_id=b.id AND r.user_id=? AND q.status='active') AS practiced_count "
                + "FROM question_banks b JOIN users u ON u.id=b.created_by WHERE " + scope.sql()
                + " AND b.name LIKE ? ORDER BY b.updated_at DESC,b.id DESC";
        List<Object> params = new ArrayList<>();
        params.add(user.id());
        params.addAll(scope.params());
        params.add("%" + keyword + "%");
        return db.query(sql, params.toArray());
    }

    @Transactional
    public long create(SessionUser user, Map<String, Object> data) {
        String visibility = data.get("visibility") instanceof String text ? text : "shared";
        if (!"shared".equals(visibility) && !"private".equals(visibility)) {
            throw new ApiException("题库可见范围无效");
        }
        if (!user.isAdmin() && !"private".equals(visibility)) {
            throw new ApiException("学生只能创建仅自己可见的私有题库", 403);
        }
        String name = Req.text(data, "name", "题库名称", 100, true);
        String description = Req.text(data, "description", "题库说明", 2000, false);
        String status = data.get("status") instanceof String text ? text : "published";
        if (!"published".equals(status) && !"draft".equals(status)) {
            throw new ApiException("题库状态无效");
        }
        return db.insert("INSERT INTO question_banks (name,description,status,visibility,created_by) "
                + "VALUES (?,?,?,?,?)", name, description, status, visibility, user.id());
    }

    @Transactional
    public void edit(long id, SessionUser user, Map<String, Object> data) {
        Map<String, Object> bank = bankById(id, true, true, user);
        String visibility = data.get("visibility") instanceof String text ? text : String.valueOf(bank.get("visibility"));
        if (!visibility.equals(bank.get("visibility"))) {
            throw new ApiException("题库创建后不可改变可见范围");
        }
        String status = data.get("status") instanceof String text ? text : "published";
        if (!"published".equals(status) && !"draft".equals(status)) {
            throw new ApiException("题库状态无效");
        }
        db.update("UPDATE question_banks SET name=?,description=?,status=? WHERE id=?",
                Req.text(data, "name", "题库名称", 100, true),
                Req.text(data, "description", "题库说明", 2000, false), status, id);
    }

    @Transactional
    public void delete(long id, SessionUser user) {
        bankById(id, true, true, user);
        if (db.first("SELECT id FROM questions WHERE bank_id=? LIMIT 1", id) != null) {
            throw new ApiException("题库中仍有题目，请先处理题目；有历史作答时建议改为草稿", 409);
        }
        db.update("DELETE FROM question_banks WHERE id=?", id);
    }
}
