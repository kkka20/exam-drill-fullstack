# ============================================================
# 数据库连接配置模板
# 使用方法：复制本文件为 db_config.py，然后把 password 改成你自己的 MySQL 密码
#   cp db_config.example.py db_config.py
# ============================================================

DB_CONFIG = {
    'host': '127.0.0.1',
    'port': 3306,
    'user': 'root',
    'password': '你的MySQL密码',   # TODO: 改成你自己的 MySQL root 密码
    'charset': 'utf8mb4',
}
