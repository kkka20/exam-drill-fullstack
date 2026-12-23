package com.example.examdrill.service;

import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.common.ApiException;
import com.example.examdrill.common.Db;
import com.example.examdrill.common.JsonSupport;
import com.example.examdrill.common.Req;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 题目：六种题型的校验、保存、导入、练习作答与错题状态。
 */
@Service
public class QuestionService {

    public static final Set<String> TYPES = Set.of("single", "multiple", "judge", "blank", "short", "essay");
    private static final Set<String> STATE_FIELDS = Set.of("is_wrong", "is_bookmarked", "is_mastered", "draft");

    private final Db db;
    private final BankService banks;

    public QuestionService(Db db, BankService banks) {
        this.db = db;
        this.banks = banks;
    }

    public record QuestionInput(long bankId, String type, String question, Object answer,
                                String analysis, List<String> options, String status) {
    }

    public Map<String, Object> questionById(long id, boolean reveal, boolean lock, boolean editing, SessionUser user) {
        Map<String, Object> row = db.first(
                "SELECT q.id,q.bank_id,q.type,q.question,q.answer,q.analysis,q.status,q.version,"
                        + "DATE_FORMAT(q.created_at,'%Y-%m-%d %H:%i:%s') AS created_at,"
                        + "DATE_FORMAT(q.updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at,"
                        + "b.name AS bank_name,b.status AS bank_status,b.visibility AS bank_visibility,"
                        + "b.created_by AS bank_created_by "
                        + "FROM questions q JOIN question_banks b ON b.id=q.bank_id WHERE q.id=?"
                        + (lock ? " FOR UPDATE" : ""), id);
        if (row == null) {
            throw new ApiException("题目不存在或已停用", 404);
        }
        Map<String, Object> bank = new LinkedHashMap<>();
        bank.put("status", row.get("bank_status"));
        bank.put("visibility", row.get("bank_visibility"));
        bank.put("created_by", row.get("bank_created_by"));
        boolean manageable = banks.canManage(bank, user);
        String status = String.valueOf(row.get("status"));
        if (!banks.canView(bank, user)
                || (!user.isAdmin() && !"active".equals(status) && !(editing && manageable))) {
            throw new ApiException("题目不存在或已停用", 404);
        }
        if (editing) {
            reveal = manageable;
        }

        String type = String.valueOf(row.get("type"));
        List<Map<String, Object>> optionRows = db.query(
                "SELECT option_label,content,is_correct FROM question_options WHERE question_id=? "
                        + "ORDER BY option_label", id);
        List<String> options = new ArrayList<>();
        for (Map<String, Object> option : optionRows) {
            options.add(String.valueOf(option.get("content")));
        }
        if ("judge".equals(type)) {
            options = List.of("正确", "错误");
        }

        Object answer;
        if ("single".equals(type) || "multiple".equals(type)) {
            List<String> correct = new ArrayList<>();
            for (Map<String, Object> option : optionRows) {
                if (((Number) option.get("is_correct")).intValue() == 1) {
                    correct.add(String.valueOf(option.get("option_label")));
                }
            }
            answer = "single".equals(type) ? (correct.isEmpty() ? null : correct.get(0)) : correct;
        } else {
            answer = JsonSupport.parse((String) row.get("answer"));
        }

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", row.get("id"));
        item.put("bank_id", row.get("bank_id"));
        item.put("type", type);
        item.put("question", row.get("question"));
        item.put("status", status);
        item.put("version", row.get("version"));
        item.put("created_at", row.get("created_at"));
        item.put("updated_at", row.get("updated_at"));
        item.put("bank_name", row.get("bank_name"));
        item.put("bank_status", row.get("bank_status"));
        item.put("options", options);
        if ("blank".equals(type)) {
            item.put("blank_count", answer instanceof List<?> list ? list.size() : 0);
        }
        if (reveal) {
            item.put("answer", answer);
            item.put("analysis", row.get("analysis"));
        }
        return item;
    }

    /** 练习页读取单题：附带当前用户的错题、标记、草稿状态。 */
    public Map<String, Object> detail(long id, boolean editing, SessionUser user) {
        Map<String, Object> item = questionById(id, false, false, editing, user);
        Map<String, Object> state = db.first("SELECT is_wrong,is_bookmarked,is_mastered,draft "
                + "FROM user_question_states WHERE user_id=? AND question_id=?", user.id(), id);
        if (state == null) {
            state = new LinkedHashMap<>();
        } else if (state.get("draft") != null) {
            state.put("draft", JsonSupport.parse(String.valueOf(state.get("draft"))));
        }
        item.put("state", state);
        return item;
    }

    /** 导入到一个新的私有题库；任何一题失败都会整体回滚，不留下空题库。 */
    @Transactional
    public Map<String, Object> importIntoNewPrivateBank(Map<String, Object> data, SessionUser user) {
        Map<String, Object> bankData = new LinkedHashMap<>(data);
        bankData.put("visibility", "private");
        bankData.put("status", "published");
        long bankId = banks.create(user, bankData);
        int[] counts = importInto(bankId, data.get("questions"), user);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", bankId);
        result.put("added", counts[0]);
        result.put("duplicates", counts[1]);
        return result;
    }

    public QuestionInput validate(Map<String, Object> data, SessionUser user) {
        long bankId = Req.id(data.get("bank_id"), "题库编号");
        banks.bankById(bankId, true, true, user);
        String type = Req.text(data, "type", "题型", 20, true);
        if (!TYPES.contains(type)) {
            throw new ApiException("请选择有效题型");
        }
        String question = Req.text(data, "question", "题干", 10000, true);
        String analysis = Req.text(data, "analysis", "解析", 10000, false);
        Object statusRaw = data.containsKey("status") ? data.get("status") : "active";
        String status = statusRaw instanceof String text ? text : "";
        if (!"active".equals(status) && !"disabled".equals(status)) {
            throw new ApiException("题目状态无效");
        }
        Object optionsRaw = data.get("options");
        Object answerRaw = data.get("answer");
        List<String> options = List.of();
        Object answer;

        if ("single".equals(type) || "multiple".equals(type)) {
            if (!(optionsRaw instanceof List<?> rawOptions) || rawOptions.size() < 2 || rawOptions.size() > 8) {
                throw new ApiException("选择题需要 2 至 8 个选项");
            }
            List<String> cleaned = new ArrayList<>();
            for (Object raw : rawOptions) {
                if (!(raw instanceof String text) || text.isBlank() || text.length() > 2000) {
                    throw new ApiException("每个选项不能为空且不得超过 2000 字");
                }
                cleaned.add(text.strip());
            }
            options = cleaned;
            List<String> selected = new ArrayList<>();
            if ("single".equals(type)) {
                if (answerRaw instanceof String text) {
                    selected.add(text);
                }
            } else if (answerRaw instanceof String text) {
                for (char character : text.toCharArray()) {
                    selected.add(String.valueOf(character));
                }
            } else if (answerRaw instanceof List<?> rawList) {
                for (Object raw : rawList) {
                    selected.add(raw instanceof String text ? text : "");
                }
            }
            List<String> valid = new ArrayList<>();
            for (int position = 0; position < options.size(); position++) {
                valid.add(String.valueOf((char) ('A' + position)));
            }
            if (selected.isEmpty() || selected.stream().anyMatch(label -> !valid.contains(label))) {
                throw new ApiException("正确答案必须对应有效选项");
            }
            if (new HashSet<>(selected).size() != selected.size()
                    || ("multiple".equals(type) && selected.size() < 2)) {
                throw new ApiException("多选题至少选两个不同答案，答案不能重复");
            }
            if ("single".equals(type)) {
                answer = selected.get(0);
            } else {
                List<String> sorted = new ArrayList<>(selected);
                Collections.sort(sorted);
                answer = sorted;
            }
        } else if ("judge".equals(type)) {
            if (!"正确".equals(answerRaw) && !"错误".equals(answerRaw)) {
                throw new ApiException("判断题答案只能是正确或错误");
            }
            answer = answerRaw;
        } else if ("blank".equals(type)) {
            if (!(answerRaw instanceof List<?> rawList) || rawList.isEmpty() || rawList.size() > 30) {
                throw new ApiException("填空题答案必须为 1 至 30 项的数组");
            }
            List<String> cleaned = new ArrayList<>();
            for (Object raw : rawList) {
                if (!(raw instanceof String text) || text.isBlank() || text.length() > 2000) {
                    throw new ApiException("每个填空答案不能为空且不得超过 2000 字");
                }
                cleaned.add(text.strip());
            }
            answer = cleaned;
        } else {
            if (!(answerRaw instanceof String text) || text.isBlank() || text.length() > 10000) {
                throw new ApiException("请填写参考答案，最多 10000 字");
            }
            answer = text.strip();
        }
        return new QuestionInput(bankId, type, question, answer, analysis, options, status);
    }

    @Transactional
    public long save(Map<String, Object> data, Long questionId, SessionUser user) {
        QuestionInput input = validate(data, user);
        boolean choice = "single".equals(input.type()) || "multiple".equals(input.type());
        String storedAnswer = choice ? null : JsonSupport.stringify(input.answer());
        long id;
        if (questionId != null) {
            Map<String, Object> old = questionById(questionId, true, true, true, user);
            if (((Number) old.get("bank_id")).longValue() != input.bankId()) {
                throw new ApiException("编辑时不可改变所属题库");
            }
            Integer version = Req.version(data.get("version"));
            if (version == null || version != ((Number) old.get("version")).intValue()) {
                throw new ApiException("题目已被修改，请刷新后重试", 409);
            }
            db.update("UPDATE questions SET bank_id=?,type=?,question=?,answer=?,analysis=?,status=?,"
                            + "version=version+1 WHERE id=?",
                    input.bankId(), input.type(), input.question(), storedAnswer, input.analysis(),
                    input.status(), questionId);
            db.update("DELETE FROM question_options WHERE question_id=?", questionId);
            id = questionId;
        } else {
            id = db.insert("INSERT INTO questions (bank_id,type,question,answer,analysis,status) "
                            + "VALUES (?,?,?,?,?,?)",
                    input.bankId(), input.type(), input.question(), storedAnswer, input.analysis(), input.status());
        }
        List<String> correct = new ArrayList<>();
        if (input.answer() instanceof String text) {
            correct.add(text);
        } else if (input.answer() instanceof List<?> list) {
            list.forEach(value -> correct.add(String.valueOf(value)));
        }
        for (int position = 0; position < input.options().size(); position++) {
            String label = String.valueOf((char) ('A' + position));
            db.update("INSERT INTO question_options (question_id,option_label,content,is_correct) "
                            + "VALUES (?,?,?,?)",
                    id, label, input.options().get(position), correct.contains(label) ? 1 : 0);
        }
        return id;
    }

    @Transactional
    public int[] importInto(long bankId, Object itemsRaw, SessionUser user) {
        banks.bankById(bankId, true, true, user);
        if (!(itemsRaw instanceof List<?> items) || items.isEmpty() || items.size() > 500) {
            throw new ApiException("每次请导入 1 至 500 道题");
        }
        Set<String> fingerprints = existingFingerprints(bankId);
        int added = 0;
        int duplicates = 0;
        for (int index = 0; index < items.size(); index++) {
            Object raw = items.get(index);
            if (!(raw instanceof Map<?, ?> rawMap)) {
                throw new ApiException("第 " + (index + 1) + " 题格式不正确");
            }
            Map<String, Object> data = new LinkedHashMap<>();
            rawMap.forEach((key, value) -> data.put(String.valueOf(key), value));
            data.put("bank_id", bankId);
            try {
                QuestionInput input = validate(data, user);
                String key = fingerprint(input);
                if (fingerprints.contains(key)) {
                    duplicates++;
                    continue;
                }
                save(data, null, user);
                fingerprints.add(key);
                added++;
            } catch (ApiException error) {
                throw new ApiException("第 " + (index + 1) + " 题：" + error.getMessage(), error.getStatus());
            }
        }
        return new int[]{added, duplicates};
    }

    public Map<String, Object> list(SessionUser user, String bankIdRaw, String typeRaw, String searchRaw,
                                    String scopeRaw, boolean managing, boolean practice, Req.Page page) {
        String type = typeRaw == null ? "" : typeRaw.trim();
        String search = searchRaw == null ? "" : searchRaw.trim();
        if (search.length() > 100) {
            throw new ApiException("搜索关键词过长");
        }
        String scopeName = scopeRaw == null || scopeRaw.isBlank() ? "all" : scopeRaw.trim();
        if (!Set.of("all", "wrong", "bookmarked", "unanswered").contains(scopeName)) {
            throw new ApiException("练习范围无效");
        }

        BankService.Scope scope = banks.scope(user, "b", managing);
        List<String> conditions = new ArrayList<>();
        conditions.add(scope.sql());
        List<Object> values = new ArrayList<>();
        values.add(user.id());
        values.addAll(scope.params());
        if (bankIdRaw != null && !bankIdRaw.isBlank()) {
            long bankId = Req.id(bankIdRaw, "题库编号");
            banks.bankById(bankId, false, managing, user);
            conditions.add("q.bank_id=?");
            values.add(bankId);
        }
        if (!type.isEmpty()) {
            if (!TYPES.contains(type)) {
                throw new ApiException("题型无效");
            }
            conditions.add("q.type=?");
            values.add(type);
        }
        if (!search.isEmpty()) {
            conditions.add("q.question LIKE ?");
            values.add("%" + search + "%");
        }
        if ((!user.isAdmin() && !managing) || practice) {
            conditions.add("b.status='published'");
            conditions.add("q.status='active'");
        }
        if ("wrong".equals(scopeName)) {
            conditions.add("s.is_wrong=1 AND s.is_mastered=0");
        } else if ("bookmarked".equals(scopeName)) {
            conditions.add("s.is_bookmarked=1");
        } else if ("unanswered".equals(scopeName)) {
            conditions.add("NOT EXISTS (SELECT 1 FROM answer_records r "
                    + "WHERE r.question_id=q.id AND r.user_id=?)");
            values.add(user.id());
        }

        String base = " FROM questions q JOIN question_banks b ON b.id=q.bank_id "
                + "LEFT JOIN user_question_states s ON s.question_id=q.id AND s.user_id=? WHERE "
                + String.join(" AND ", conditions);
        long total = ((Number) db.first("SELECT COUNT(*) AS total" + base, values.toArray())
                .get("total")).longValue();
        int size = page.size();
        int pageNumber = Math.min(page.number(), Math.max(1, (int) ((total + size - 1) / size)));
        long offset = (long) (pageNumber - 1) * size;
        List<Object> pageValues = new ArrayList<>(values);
        pageValues.add(size);
        pageValues.add(offset);
        List<Map<String, Object>> items = db.query(
                "SELECT q.id,q.bank_id,q.type,q.question,q.status,q.version,b.name AS bank_name,"
                        + "COALESCE(s.is_wrong,0) AS is_wrong,COALESCE(s.is_bookmarked,0) AS is_bookmarked"
                        + base + " ORDER BY q.id LIMIT ? OFFSET ?", pageValues.toArray());
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", total);
        result.put("page", pageNumber);
        result.put("size", size);
        return result;
    }

    @Transactional
    public void changeState(long questionId, Map<String, Object> data, SessionUser user) {
        Map<String, Object> item = questionById(questionId, false, true, false, user);
        if (data.isEmpty() || !STATE_FIELDS.containsAll(data.keySet())) {
            throw new ApiException("只允许修改错题、标记、掌握状态或草稿");
        }
        Map<String, Object> fields = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : data.entrySet()) {
            String field = entry.getKey();
            Object value = entry.getValue();
            if ("draft".equals(field)) {
                if (value != null && (!(value instanceof Map<?, ?> draft)
                        || !item.get("version").equals(Req.version(draft.get("version"))))) {
                    throw new ApiException("题目已经更新，请重新载入后保存草稿", 409);
                }
                if (value != null && JsonSupport.stringify(value).length() > 20000) {
                    throw new ApiException("草稿过长");
                }
                fields.put(field, value == null ? null : JsonSupport.stringify(value));
            } else {
                if (!(value instanceof Boolean flag)) {
                    throw new ApiException("状态必须为布尔值");
                }
                if ("is_wrong".equals(field) && !"short".equals(item.get("type"))
                        && !"essay".equals(item.get("type"))) {
                    throw new ApiException("客观题错题状态由后端判分更新");
                }
                fields.put(field, flag ? 1 : 0);
            }
        }
        stateUpsert(user.id(), questionId, fields);
    }

    @Transactional
    public Map<String, Object> submitAnswer(long questionId, Map<String, Object> data, SessionUser user) {
        String requestId = requestId(data.get("request_id"));
        Map<String, Object> item = questionById(questionId, true, true, false, user);
        if (!"active".equals(item.get("status")) || !"published".equals(item.get("bank_status"))) {
            throw new ApiException("此题当前不可练习", 409);
        }
        Map<String, Object> previous = db.first(
                "SELECT * FROM answer_records WHERE user_id=? AND request_id=?", user.id(), requestId);
        if (previous != null) {
            if (((Number) previous.get("question_id")).longValue() != questionId) {
                throw new ApiException("提交编号已用于其他题目", 409);
            }
            Object snapshotValue = JsonSupport.parse((String) previous.get("question_snapshot"));
            Map<?, ?> snapshot = snapshotValue instanceof Map<?, ?> map ? map : Map.of();
            Map<String, Object> repeated = new LinkedHashMap<>();
            repeated.put("id", previous.get("id"));
            repeated.put("correct", previous.get("is_correct"));
            repeated.put("answer", snapshot.get("answer"));
            repeated.put("analysis", snapshot.get("analysis"));
            repeated.put("repeated", true);
            repeated.put("submitted_answer", JsonSupport.parse((String) previous.get("submitted_answer")));
            repeated.put("question_version", snapshot.get("version"));
            return repeated;
        }
        Integer version = Req.version(data.get("version"));
        if (version == null || version != ((Number) item.get("version")).intValue()) {
            throw new ApiException("题目已经更新，请重新载入后作答", 409);
        }

        String type = String.valueOf(item.get("type"));
        Object answer = data.get("answer");
        List<String> optionLabels = new ArrayList<>();
        for (int position = 0; position < ((List<?>) item.get("options")).size(); position++) {
            optionLabels.add(String.valueOf((char) ('A' + position)));
        }
        Integer correct;
        switch (type) {
            case "single" -> {
                if (!(answer instanceof String selected)) {
                    throw new ApiException("请选择一个选项");
                }
                checkLabels(List.of(selected), optionLabels);
                correct = sortedEquals(List.of(selected), List.of(String.valueOf(item.get("answer")))) ? 1 : 0;
            }
            case "multiple" -> {
                if (!(answer instanceof List<?> rawList) || rawList.isEmpty()) {
                    throw new ApiException("请至少选择一个选项");
                }
                List<String> selected = new ArrayList<>();
                rawList.forEach(value -> selected.add(value instanceof String text ? text : ""));
                checkLabels(selected, optionLabels);
                correct = sortedEquals(selected, toStringList(item.get("answer"))) ? 1 : 0;
            }
            case "judge" -> {
                if (!"正确".equals(answer) && !"错误".equals(answer)) {
                    throw new ApiException("请选择正确或错误");
                }
                correct = String.valueOf(item.get("answer")).equals(answer) ? 1 : 0;
            }
            case "blank" -> {
                List<String> expected = toStringList(item.get("answer"));
                if (!(answer instanceof List<?> rawList) || rawList.size() != expected.size()) {
                    throw new ApiException("请填写全部空格");
                }
                List<String> values = new ArrayList<>();
                for (Object raw : rawList) {
                    if (!(raw instanceof String text) || text.isBlank() || text.length() > 2000) {
                        throw new ApiException("每个空都需要填写，且不得超过 2000 字");
                    }
                    values.add(text);
                }
                boolean allMatched = true;
                for (int index = 0; index < values.size(); index++) {
                    if (!normalize(values.get(index)).equals(normalize(expected.get(index)))) {
                        allMatched = false;
                        break;
                    }
                }
                correct = allMatched ? 1 : 0;
            }
            default -> {
                if (!(answer instanceof String text) || text.isBlank() || text.length() > 10000) {
                    throw new ApiException("请填写作答内容，最多 10000 字");
                }
                correct = null;
            }
        }

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("question", item.get("question"));
        snapshot.put("type", type);
        snapshot.put("options", item.get("options"));
        snapshot.put("answer", item.get("answer"));
        snapshot.put("analysis", item.get("analysis"));
        snapshot.put("version", item.get("version"));
        long recordId = db.insert("INSERT INTO answer_records "
                        + "(user_id,question_id,request_id,submitted_answer,is_correct,question_snapshot) "
                        + "VALUES (?,?,?,?,?,?)",
                user.id(), questionId, requestId, JsonSupport.stringify(answer), correct,
                JsonSupport.stringify(snapshot));

        Map<String, Object> fields = new LinkedHashMap<>();
        fields.put("draft", null);
        if (correct != null) {
            fields.put("is_wrong", correct == 0 ? 1 : 0);
            fields.put("is_mastered", 0);
        }
        stateUpsert(user.id(), questionId, fields);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", recordId);
        result.put("correct", correct);
        result.put("answer", item.get("answer"));
        result.put("analysis", item.get("analysis"));
        result.put("submitted_answer", answer);
        result.put("question_version", item.get("version"));
        return result;
    }

    @Transactional
    public void delete(long questionId, SessionUser user) {
        Map<String, Object> item = questionById(questionId, false, true, true, user);
        banks.bankById(((Number) item.get("bank_id")).longValue(), true, true, user);
        if (db.first("SELECT id FROM answer_records WHERE question_id=? LIMIT 1", questionId) != null) {
            throw new ApiException("该题已有作答记录，不可删除；请编辑题目并设置为停用", 409);
        }
        db.update("DELETE FROM questions WHERE id=?", questionId);
    }

    private void stateUpsert(long userId, long questionId, Map<String, Object> fields) {
        db.update("INSERT INTO user_question_states (user_id,question_id) VALUES (?,?) "
                + "ON DUPLICATE KEY UPDATE id=id", userId, questionId);
        if (fields.isEmpty() || !STATE_FIELDS.containsAll(fields.keySet())) {
            throw new ApiException("学习状态字段无效");
        }
        List<String> assignments = new ArrayList<>();
        List<Object> params = new ArrayList<>();
        for (Map.Entry<String, Object> entry : fields.entrySet()) {
            assignments.add(entry.getKey() + "=?");
            params.add(entry.getValue());
        }
        params.add(userId);
        params.add(questionId);
        db.update("UPDATE user_question_states SET " + String.join(",", assignments)
                + " WHERE user_id=? AND question_id=?", params.toArray());
    }

    private Set<String> existingFingerprints(long bankId) {
        List<Map<String, Object>> rows = db.query(
                "SELECT q.id,q.type,q.question,q.answer,o.option_label,o.content,o.is_correct "
                        + "FROM questions q LEFT JOIN question_options o ON o.question_id=q.id "
                        + "WHERE q.bank_id=? ORDER BY q.id,o.option_label", bankId);
        Map<Long, List<Map<String, Object>>> grouped = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            long id = ((Number) row.get("id")).longValue();
            grouped.computeIfAbsent(id, key -> new ArrayList<>()).add(row);
        }
        Set<String> fingerprints = new HashSet<>();
        for (List<Map<String, Object>> group : grouped.values()) {
            Map<String, Object> first = group.get(0);
            String type = String.valueOf(first.get("type"));
            List<String> options = new ArrayList<>();
            List<String> correct = new ArrayList<>();
            for (Map<String, Object> row : group) {
                if (row.get("option_label") == null) {
                    continue;
                }
                options.add(String.valueOf(row.get("content")));
                if (((Number) row.get("is_correct")).intValue() == 1) {
                    correct.add(String.valueOf(row.get("option_label")));
                }
            }
            Object answer;
            if ("single".equals(type)) {
                answer = correct.isEmpty() ? "" : correct.get(0);
            } else if ("multiple".equals(type)) {
                answer = correct;
            } else {
                answer = JsonSupport.parse((String) first.get("answer"));
            }
            fingerprints.add(fingerprint(new QuestionInput(0, type,
                    String.valueOf(first.get("question")), answer, "", options, "active")));
        }
        return fingerprints;
    }

    private String fingerprint(QuestionInput input) {
        boolean choice = "single".equals(input.type()) || "multiple".equals(input.type());
        Object answer = input.answer() == null ? "" : input.answer();
        return JsonSupport.stringify(List.of(input.type(), input.question(),
                choice ? input.options() : List.of(), answer));
    }

    private void checkLabels(List<String> selected, List<String> valid) {
        if (selected.stream().anyMatch(label -> !valid.contains(label))
                || new HashSet<>(selected).size() != selected.size()) {
            throw new ApiException("提交的选项无效");
        }
    }

    private boolean sortedEquals(List<String> first, List<String> second) {
        List<String> left = new ArrayList<>(first);
        List<String> right = new ArrayList<>(second);
        Collections.sort(left);
        Collections.sort(right);
        return left.equals(right);
    }

    private List<String> toStringList(Object value) {
        if (!(value instanceof List<?> list)) {
            return List.of();
        }
        List<String> result = new ArrayList<>();
        list.forEach(item -> result.add(String.valueOf(item)));
        return result;
    }

    private String normalize(String value) {
        return value.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
    }

    private String requestId(Object raw) {
        if (raw instanceof String text) {
            try {
                return UUID.fromString(text).toString();
            } catch (IllegalArgumentException error) {
                throw new ApiException("提交编号无效，请刷新后重试");
            }
        }
        throw new ApiException("提交编号无效，请刷新后重试");
    }
}
