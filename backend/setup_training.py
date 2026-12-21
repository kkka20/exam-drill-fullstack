import re
from pathlib import Path

import pymysql
from werkzeug.security import generate_password_hash

from settings import database_config


BASE = Path(__file__).resolve().parent


def split_sql(source):
    statements, buffer = [], []
    quote = None
    position = 0
    while position < len(source):
        character = source[position]
        if quote:
            buffer.append(character)
            if character == "\\" and position + 1 < len(source):
                position += 1
                buffer.append(source[position])
            elif character == quote:
                if position + 1 < len(source) and source[position + 1] == quote:
                    position += 1
                    buffer.append(source[position])
                else:
                    quote = None
        elif source.startswith("--", position):
            while position < len(source) and source[position] != "\n":
                position += 1
            buffer.append("\n")
            continue
        elif source.startswith("/*", position):
            end = source.find("*/", position + 2)
            if end < 0:
                raise ValueError("SQL 块注释没有结束")
            position = end + 2
            continue
        elif character in ("'", '"', '`'):
            quote = character
            buffer.append(character)
        elif character == ";":
            if "".join(buffer).strip():
                statements.append("".join(buffer).strip())
            buffer = []
        else:
            buffer.append(character)
        position += 1
    if quote:
        raise ValueError("SQL 引号没有结束")
    if "".join(buffer).strip():
        statements.append("".join(buffer).strip())
    return statements


def upgrade_bank_visibility(connection):
    with connection.cursor() as cursor:
        cursor.execute("SHOW COLUMNS FROM question_banks LIKE 'visibility'")
        if not cursor.fetchone():
            cursor.execute("ALTER TABLE question_banks "
                           "ADD COLUMN visibility VARCHAR(20) NOT NULL DEFAULT 'shared' "
                           "COMMENT 'shared共享或private私有' AFTER status, "
                           "MODIFY COLUMN created_by BIGINT NOT NULL COMMENT '创建用户，私有题库所有者', "
                           "ADD INDEX ix_bank_visibility_owner (visibility, created_by), "
                           "ADD CONSTRAINT chk_bank_visibility CHECK (visibility IN ('shared','private'))")


def initialize(config=None, seed=True):
    config = dict(config or database_config())
    name = config.pop("database")
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,63}", name):
        raise ValueError("数据库名只能使用字母、数字、下划线且必须以字母开头")
    if name == "exam_drill":
        raise ValueError("为保护旧数据，不允许在原 exam_drill 库初始化实训结构")
    connection = pymysql.connect(**config)
    try:
        with connection.cursor() as cursor:
            cursor.execute(f"CREATE DATABASE IF NOT EXISTS `{name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
            connection.select_db(name)
            cursor.execute("SHOW TABLES")
            tables = {row[0] for row in cursor.fetchall()}
            if "users" in tables:
                cursor.execute("SHOW COLUMNS FROM users")
                if "password_hash" not in {row[0] for row in cursor.fetchall()}:
                    raise ValueError("目标库已有其他结构，请指定新的 DB_DATABASE；不会覆盖现有表")
            for statement in split_sql((BASE / "schema.sql").read_text(encoding="utf-8")):
                cursor.execute(statement)
            upgrade_bank_visibility(connection)
            if seed:
                for username, password, role in (("admin", "admin12345", "admin"),
                                                  ("test", "123456", "student"),
                                                  ("student2", "123456", "student")):
                    cursor.execute("SELECT id FROM users WHERE username=%s", (username,))
                    if not cursor.fetchone():
                        cursor.execute("INSERT INTO users (username,password_hash,role) VALUES (%s,%s,%s)",
                                       (username, generate_password_hash(password), role))
                for statement in split_sql((BASE / "test_data.sql").read_text(encoding="utf-8")):
                    cursor.execute(statement)
            connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
    return name


if __name__ == "__main__":
    database = initialize()
    print(f"初始化完成：{database}；已有数据、账号密码均不覆盖。")
    print("首次创建的演示账号：admin / admin12345；test / 123456；student2 / 123456")
    print("启动：python backend/app.py")
