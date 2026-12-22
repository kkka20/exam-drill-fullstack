SET @student_id = (SELECT id FROM users WHERE username='test');
SET @bank_id = (SELECT id FROM question_banks ORDER BY id LIMIT 1);
SET @question_type = 'single';
SET @keyword = '%数据库%';

-- 连接查询一：题目管理列表，来源于 GET /api/questions。
SELECT q.id, q.question, q.type, b.name AS bank_name
FROM questions q
JOIN question_banks b ON b.id = q.bank_id
WHERE q.bank_id = @bank_id AND q.type = @question_type
ORDER BY q.id;

-- 连接查询二：作答历史，来源于 GET /api/records。
SELECT r.id, u.username, b.name AS bank_name, r.question_snapshot,
       r.submitted_answer, r.is_correct, r.submitted_at
FROM answer_records r
JOIN users u ON u.id = r.user_id
JOIN questions q ON q.id = r.question_id
JOIN question_banks b ON b.id = q.bank_id
WHERE r.user_id = @student_id
ORDER BY r.id DESC;

-- 条件查询一：题库、题型、关键词组合筛选。
SELECT q.id, q.question
FROM questions q
WHERE q.bank_id = @bank_id
  AND q.type = @question_type
  AND q.question LIKE @keyword;

-- 条件查询二：本人、结果、日期范围组合筛选。
SELECT r.id, r.question_id, r.submitted_at
FROM answer_records r
WHERE r.user_id = @student_id
  AND r.is_correct = 0
  AND r.submitted_at >= '2026-01-01'
  AND r.submitted_at < '2027-01-01';

-- 聚合统计：主观题的 is_correct 为 NULL，不计入 COUNT(is_correct)。
SELECT b.id, b.name,
       COUNT(*) AS attempts,
       COUNT(DISTINCT r.question_id) AS practiced_questions,
       COUNT(r.is_correct) AS graded_attempts,
       COALESCE(SUM(r.is_correct = 1), 0) AS correct_attempts,
       ROUND(100.0 * SUM(r.is_correct = 1) / NULLIF(COUNT(r.is_correct), 0), 1) AS accuracy
FROM answer_records r
JOIN questions q ON q.id = r.question_id
JOIN question_banks b ON b.id = q.bank_id
WHERE r.user_id = @student_id
GROUP BY b.id, b.name
ORDER BY attempts DESC;

-- 左连接：本人错题；无本人状态的题目不会误关联其他学生。
SELECT q.id, q.question, s.is_wrong, s.is_bookmarked
FROM questions q
JOIN question_banks b ON b.id = q.bank_id
LEFT JOIN user_question_states s
  ON s.question_id = q.id AND s.user_id = @student_id
WHERE b.status = 'published' AND q.status = 'active'
  AND s.is_wrong = 1 AND s.is_mastered = 0;
