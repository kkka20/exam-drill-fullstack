import sys

import pymysql
from werkzeug.security import generate_password_hash

from settings import database_config


def main():
    if len(sys.argv) != 3:
        raise SystemExit("用法：python backend/init_admin.py 用户名 密码（会重置同名账号）")
    username, password = sys.argv[1:]
    if not 3 <= len(username) <= 50 or not 6 <= len(password) <= 128:
        raise SystemExit("用户名需 3—50 位，密码需 6—128 位")
    connection = pymysql.connect(**database_config())
    try:
        with connection.cursor() as cursor:
            cursor.execute("INSERT INTO users (username,password_hash,role) VALUES (%s,%s,'admin') "
                           "ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role='admin'",
                           (username, generate_password_hash(password)))
        connection.commit()
    finally:
        connection.close()
    print("管理员已保存。请勿使用演示密码公开部署。")


if __name__ == "__main__":
    main()
