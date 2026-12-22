package com.example.examdrill.service;

import com.example.examdrill.auth.SessionUser;
import com.example.examdrill.common.ApiException;
import com.example.examdrill.common.Db;
import com.example.examdrill.common.JsonSupport;
import com.example.examdrill.common.Req;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * 作答记录与统计：多表连接、条件筛选和聚合统计都在这里。
 */
@Service
public class RecordService {

    private final Db db;
    private final BankService banks;

    public RecordService(Db db, BankService banks) {
        this.db = db;
        this.banks = banks;
    }

    private record Filters(String where, List<Object> params) {
    }

    private Filters filters(SessionUser user, Map<String, String> query) {
        BankService.Scope scope = banks.scope(user, "b", false);
        List<String> conditions = new ArrayList<>();
        conditions.add(scope.sql());
        List<Object> values = new ArrayList<>(scope.params());

        if (!user.isAdmin()) {
            conditions.add("r.user_id=?");
            values.add(user.id());
        } else if (!Req.optionalText(query, "user_id").isEmpty()) {
            conditions.add("r.user_id=?");
            values.add(Req.id(Req.optionalText(query, "user_id"), "用户编号"));
        }
        if (!Req.optionalText(query, "bank_id").isEmpty()) {
            long bankId = Req.id(Req.optionalText(query, "bank_id"), "题库编号");
            banks.bankById(bankId, false, false, user);
            conditions.add("q.bank_id=?");
            values.add(bankId);
        }
        String result = Req.optionalText(query, "result");
        if (!result.isEmpty()) {
            switch (result) {
                case "correct" -> conditions.add("r.is_correct=1");
                case "wrong" -> conditions.add("r.is_correct=0");
                case "subjective" -> conditions.add("r.is_correct IS NULL");
                default -> throw new ApiException("作答结果筛选无效");
            }
        }
        LocalDate start = null;
        LocalDate end = null;
        if (!Req.optionalText(query, "start").isEmpty()) {
            start = parseDate(Req.optionalText(query, "start"));
            conditions.add("r.submitted_at>=?");
            values.add(start);
        }
        if (!Req.optionalText(query, "end").isEmpty()) {
            end = parseDate(Req.optionalText(query, "end"));
            conditions.add("r.submitted_at<?");
            values.add(end.plusDays(1));
        }
        if (start != null && end != null && start.isAfter(end)) {
            throw new ApiException("开始日期不能晚于结束日期");
        }
        return new Filters(String.join(" AND ", conditions), values);
    }

    public Map<String, Object> records(SessionUser user, Map<String, String> query, Req.Page page) {
        Filters filters = filters(user, query);
        String base = " FROM answer_records r JOIN users u ON u.id=r.user_id "
                + "JOIN questions q ON q.id=r.question_id JOIN question_banks b ON b.id=q.bank_id WHERE "
                + filters.where();
        long total = ((Number) db.first("SELECT COUNT(*) AS total" + base, filters.params().toArray())
                .get("total")).longValue();
        int size = page.size();
        int pageNumber = Math.min(page.number(), Math.max(1, (int) ((total + size - 1) / size)));
        long offset = (long) (pageNumber - 1) * size;
        List<Object> values = new ArrayList<>(filters.params());
        values.add(size);
        values.add(offset);
        List<Map<String, Object>> items = db.query(
                "SELECT r.id,r.user_id,u.username,r.question_id,r.submitted_answer,r.is_correct,"
                        + "r.question_snapshot,DATE_FORMAT(r.submitted_at,'%Y-%m-%d %H:%i:%s') AS submitted_at,"
                        + "b.name AS bank_name" + base + " ORDER BY r.id DESC LIMIT ? OFFSET ?", values.toArray());
        for (Map<String, Object> row : items) {
            row.put("submitted_answer", JsonSupport.parse(String.valueOf(row.get("submitted_answer"))));
            row.put("question_snapshot", JsonSupport.parse(String.valueOf(row.get("question_snapshot"))));
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", total);
        result.put("page", pageNumber);
        result.put("size", size);
        return result;
    }

    public Map<String, Object> stats(SessionUser user, Map<String, String> query) {
        Filters filters = filters(user, query);
        Map<String, Object> summary = db.first(
                "SELECT COUNT(*) AS attempts,COUNT(DISTINCT r.question_id) AS practiced,"
                        + "COUNT(r.is_correct) AS graded,COALESCE(SUM(r.is_correct=1),0) AS correct "
                        + "FROM answer_records r JOIN questions q ON q.id=r.question_id "
                        + "JOIN question_banks b ON b.id=q.bank_id WHERE " + filters.where(),
                filters.params().toArray());
        long graded = ((Number) summary.get("graded")).longValue();
        if (graded > 0) {
            double rate = ((Number) summary.get("correct")).doubleValue() * 100 / graded;
            summary.put("accuracy", Math.round(rate * 10) / 10.0);
        } else {
            summary.put("accuracy", null);
        }
        List<Map<String, Object>> byBank = db.query(
                "SELECT b.id,b.name,COUNT(*) AS attempts,COUNT(r.is_correct) AS graded,"
                        + "COALESCE(SUM(r.is_correct=1),0) AS correct FROM answer_records r "
                        + "JOIN questions q ON q.id=r.question_id JOIN question_banks b ON b.id=q.bank_id WHERE "
                        + filters.where() + " GROUP BY b.id,b.name ORDER BY attempts DESC,b.id",
                filters.params().toArray());

        BankService.Scope scope = banks.scope(user, "b", false);
        List<Object> wrongParams = new ArrayList<>();
        wrongParams.add(user.id());
        wrongParams.addAll(scope.params());
        long wrong = ((Number) db.first("SELECT COUNT(*) AS total FROM user_question_states s "
                        + "JOIN questions q ON q.id=s.question_id JOIN question_banks b ON b.id=q.bank_id "
                        + "WHERE s.user_id=? AND s.is_wrong=1 AND s.is_mastered=0 "
                        + "AND q.status='active' AND b.status='published' AND " + scope.sql(),
                wrongParams.toArray()).get("total")).longValue();
        summary.put("wrong", wrong);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("summary", summary);
        result.put("by_bank", byBank);
        return result;
    }

    private LocalDate parseDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException error) {
            throw new ApiException("日期格式应为 YYYY-MM-DD");
        }
    }
}
