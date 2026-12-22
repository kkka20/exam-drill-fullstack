-- 演示账号（密码均为 BCrypt 哈希，可被 Spring Security BCryptPasswordEncoder 校验）
-- admin / admin12345，test / 123456，student2 / 123456
INSERT INTO users (username,password_hash,role)
SELECT 'admin','$2a$10$Ao/7rPCxIyBdwc/XBhiVzOoBbxbMQl0MGSesfAKs8c1SGJ/etTeZi','admin'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username='admin');
INSERT INTO users (username,password_hash,role)
SELECT 'test','$2a$10$lPndJuESWsz9joQUd59bjuXVhk6DSvJ7Nr6dvx7h1NuFDo1QJuyqK','student'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username='test');
INSERT INTO users (username,password_hash,role)
SELECT 'student2','$2a$10$lPndJuESWsz9joQUd59bjuXVhk6DSvJ7Nr6dvx7h1NuFDo1QJuyqK','student'
WHERE NOT EXISTS (SELECT 1 FROM users WHERE username='student2');

SET @admin_id = (SELECT id FROM users WHERE username='admin');

INSERT INTO question_banks (name,description,status,created_by)
SELECT '数据库原理与 SQL','数据库实训演示题库，包含多种题型','published',@admin_id
WHERE NOT EXISTS (SELECT 1 FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id);

INSERT INTO question_banks (name,description,status,created_by)
SELECT 'Web 开发基础','数据库实训演示题库，包含多种题型','published',@admin_id
WHERE NOT EXISTS (SELECT 1 FROM question_banks WHERE name='Web 开发基础' AND created_by=@admin_id);

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'single','关系模型主要使用什么结构表示数据？',NULL,'关系模型以二维表表示实体及其联系。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='关系模型主要使用什么结构表示数据？');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='关系模型主要使用什么结构表示数据？' ORDER BY id LIMIT 1);
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'A','树',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='A');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'B','二维表',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='B');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'C','图',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='C');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'D','链表',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='D');

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'multiple','下列哪些属于数据库完整性约束？',NULL,'主键、外键、唯一约束均用于维护数据完整性。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='下列哪些属于数据库完整性约束？');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='下列哪些属于数据库完整性约束？' ORDER BY id LIMIT 1);
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'A','主键约束',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='A');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'B','外键约束',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='B');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'C','唯一约束',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='C');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'D','页面颜色',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='D');

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'judge','外键可以表达两个数据表之间的引用关系。','"正确"','外键引用父表的候选键，用来维护参照完整性。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='外键可以表达两个数据表之间的引用关系。');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='外键可以表达两个数据表之间的引用关系。' ORDER BY id LIMIT 1);

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'blank','查询使用 ___ 关键字，条件筛选使用 ___ 关键字。','["SELECT","WHERE"]','SELECT 指定查询，WHERE 指定行筛选条件。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='查询使用 ___ 关键字，条件筛选使用 ___ 关键字。');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='查询使用 ___ 关键字，条件筛选使用 ___ 关键字。' ORDER BY id LIMIT 1);

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'short','为什么要把用户、题目和作答记录分成不同的数据表？','"不同实体分别存储，可以减少重复信息，通过外键建立联系，并支持一个用户多次回答不同题目。"','可以从实体识别、冗余、主外键和一对多关系说明。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='为什么要把用户、题目和作答记录分成不同的数据表？');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='为什么要把用户、题目和作答记录分成不同的数据表？' ORDER BY id LIMIT 1);

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'essay','请设计一个学生选课业务的基本实体与关系。','"至少包括学生、课程、选课记录。学生与课程通过选课记录形成多对多联系；选课记录引用学生和课程主键，并可保存成绩。"','重点说明中间表、复合唯一约束和外键。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='请设计一个学生选课业务的基本实体与关系。');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='请设计一个学生选课业务的基本实体与关系。' ORDER BY id LIMIT 1);

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'single','下列哪条语句能够统计记录数量？',NULL,'COUNT(*) 是统计行数的聚合函数。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='下列哪条语句能够统计记录数量？');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='下列哪条语句能够统计记录数量？' ORDER BY id LIMIT 1);
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'A','COUNT(*)',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='A');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'B','ORDER BY',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='B');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'C','UPDATE',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='C');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'D','LIMIT',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='D');

SET @bank_id = (SELECT id FROM question_banks WHERE name='数据库原理与 SQL' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'judge','执行 UPDATE 或 DELETE 时，可以不加任何条件而无需确认影响范围。','"错误"','修改、删除前应明确 WHERE 条件，检查影响范围。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='执行 UPDATE 或 DELETE 时，可以不加任何条件而无需确认影响范围。');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='执行 UPDATE 或 DELETE 时，可以不加任何条件而无需确认影响范围。' ORDER BY id LIMIT 1);

SET @bank_id = (SELECT id FROM question_banks WHERE name='Web 开发基础' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'single','浏览器向后端读取列表数据通常使用哪种 HTTP 方法？',NULL,'GET 用于获取资源。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='浏览器向后端读取列表数据通常使用哪种 HTTP 方法？');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='浏览器向后端读取列表数据通常使用哪种 HTTP 方法？' ORDER BY id LIMIT 1);
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'A','GET',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='A');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'B','DELETE',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='B');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'C','PATCH',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='C');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'D','CONNECT',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='D');

SET @bank_id = (SELECT id FROM question_banks WHERE name='Web 开发基础' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'multiple','下列哪些校验应该在后端再次执行？',NULL,'客户端可以被绕过，后端必须独立校验输入和权限。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='下列哪些校验应该在后端再次执行？');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='下列哪些校验应该在后端再次执行？' ORDER BY id LIMIT 1);
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'A','必填校验',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='A');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'B','角色权限',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='B');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'C','资源归属',1
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='C');
INSERT INTO question_options (question_id,option_label,content,is_correct)
SELECT @question_id,'D','只在前端校验即可',0
WHERE NOT EXISTS (SELECT 1 FROM question_options WHERE question_id=@question_id AND option_label='D');

SET @bank_id = (SELECT id FROM question_banks WHERE name='Web 开发基础' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'judge','不同学生的作答记录应使用后端登录身份进行隔离。','"正确"','不能相信前端传入的 user_id。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='不同学生的作答记录应使用后端登录身份进行隔离。');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='不同学生的作答记录应使用后端登录身份进行隔离。' ORDER BY id LIMIT 1);

SET @bank_id = (SELECT id FROM question_banks WHERE name='Web 开发基础' AND created_by=@admin_id ORDER BY id LIMIT 1);
INSERT INTO questions (bank_id,type,question,answer,analysis)
SELECT @bank_id,'blank','网页结构通常使用 ___，页面样式通常使用 ___。','["HTML","CSS"]','HTML 描述结构，CSS 描述样式。'
WHERE NOT EXISTS (SELECT 1 FROM questions WHERE bank_id=@bank_id AND question='网页结构通常使用 ___，页面样式通常使用 ___。');
SET @question_id = (SELECT id FROM questions WHERE bank_id=@bank_id AND question='网页结构通常使用 ___，页面样式通常使用 ___。' ORDER BY id LIMIT 1);
