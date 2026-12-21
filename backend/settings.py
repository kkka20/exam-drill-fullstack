import os
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent


def database_config():
    try:
        from db_config import DB_CONFIG
        config = dict(DB_CONFIG)
    except ImportError:
        config = {"host": "127.0.0.1", "port": 3306, "user": "root", "password": ""}
    for field in ("host", "port", "user", "password"):
        if "DB_" + field.upper() in os.environ:
            config[field] = os.environ["DB_" + field.upper()]
    config.update(database=os.environ.get("DB_DATABASE", "exam_drill_training"),
                  charset="utf8mb4", connect_timeout=5, autocommit=False)
    config["port"] = int(config["port"])
    return config


def session_secret():
    import secrets
    if os.environ.get("SECRET_KEY"):
        return os.environ["SECRET_KEY"]
    directory = ROOT / ".runtime"
    directory.mkdir(exist_ok=True)
    target = directory / "session.key"
    try:
        with target.open("x", encoding="utf-8") as stream:
            stream.write(secrets.token_hex(32))
    except FileExistsError:
        pass
    return target.read_text(encoding="utf-8").strip()
