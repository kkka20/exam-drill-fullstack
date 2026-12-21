CREATE TABLE IF NOT EXISTS users (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '用户编号',
    username VARCHAR(50) NOT NULL UNIQUE COMMENT '登录名',
    password_hash VARCHAR(255) NOT NULL COMMENT '密码哈希',
    role VARCHAR(20) NOT NULL DEFAULT 'student' COMMENT 'admin或student',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '注册时间',
    CONSTRAINT chk_user_role CHECK (role IN ('admin', 'student'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_banks (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '题库编号',
    name VARCHAR(100) NOT NULL COMMENT '题库名称',
    description TEXT NOT NULL COMMENT '题库说明',
    status VARCHAR(20) NOT NULL DEFAULT 'published' COMMENT 'published或draft',
    visibility VARCHAR(20) NOT NULL DEFAULT 'shared' COMMENT 'shared共享或private私有',
    created_by BIGINT NOT NULL COMMENT '创建用户，私有题库所有者',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX ix_bank_visibility_owner (visibility, created_by),
    CONSTRAINT fk_bank_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT chk_bank_status CHECK (status IN ('published', 'draft')),
    CONSTRAINT chk_bank_visibility CHECK (visibility IN ('shared', 'private'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS questions (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '题目编号',
    bank_id BIGINT NOT NULL COMMENT '所属题库',
    type VARCHAR(20) NOT NULL COMMENT '题型',
    question TEXT NOT NULL COMMENT '题干',
    answer JSON NULL COMMENT '非选择题的答案',
    analysis TEXT NOT NULL COMMENT '解析',
    status VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active或disabled',
    version INT NOT NULL DEFAULT 1 COMMENT '内容版本，防止提交旧题',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    INDEX ix_question_bank_type (bank_id, type, status),
    CONSTRAINT fk_question_bank FOREIGN KEY (bank_id) REFERENCES question_banks(id) ON DELETE RESTRICT,
    CONSTRAINT chk_question_type CHECK (type IN ('single','multiple','judge','blank','short','essay')),
    CONSTRAINT chk_question_status CHECK (status IN ('active','disabled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_options (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '选项编号',
    question_id BIGINT NOT NULL COMMENT '所属题目',
    option_label CHAR(1) NOT NULL COMMENT 'A至H',
    content TEXT NOT NULL COMMENT '选项内容',
    is_correct TINYINT NOT NULL DEFAULT 0 COMMENT '是否为正确选项',
    UNIQUE KEY uk_question_label (question_id, option_label),
    CONSTRAINT fk_option_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    CONSTRAINT chk_option_correct CHECK (is_correct IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS answer_records (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '作答编号',
    user_id BIGINT NOT NULL COMMENT '作答用户',
    question_id BIGINT NOT NULL COMMENT '作答题目',
    request_id VARCHAR(36) NOT NULL COMMENT '提交幂等编号',
    submitted_answer JSON NOT NULL COMMENT '本次提交答案',
    is_correct TINYINT NULL COMMENT '1正确0错误NULL主观题未判',
    question_snapshot JSON NOT NULL COMMENT '提交时题目快照，保留历史语义',
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '提交时间',
    UNIQUE KEY uk_user_request (user_id, request_id),
    INDEX ix_record_user_time (user_id, submitted_at),
    CONSTRAINT fk_record_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
    CONSTRAINT fk_record_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE RESTRICT,
    CONSTRAINT chk_record_correct CHECK (is_correct IS NULL OR is_correct IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_question_states (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY COMMENT '学习状态编号',
    user_id BIGINT NOT NULL COMMENT '学习用户',
    question_id BIGINT NOT NULL COMMENT '关联题目',
    is_wrong TINYINT NOT NULL DEFAULT 0 COMMENT '是否在错题本',
    is_bookmarked TINYINT NOT NULL DEFAULT 0 COMMENT '是否标记',
    is_mastered TINYINT NOT NULL DEFAULT 0 COMMENT '是否掌握',
    draft JSON NULL COMMENT '未提交答案草稿',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    UNIQUE KEY uk_user_question (user_id, question_id),
    CONSTRAINT fk_state_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_state_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    CONSTRAINT chk_state_flags CHECK (is_wrong IN (0,1) AND is_bookmarked IN (0,1) AND is_mastered IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
