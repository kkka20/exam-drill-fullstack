import pymysql
from flask import current_app, g


def get_db():
    if "database" not in g:
        g.database = pymysql.connect(**current_app.config["DB_CONFIG"],
                                     cursorclass=pymysql.cursors.DictCursor)
    return g.database


def query(statement, parameters=(), one=False):
    with get_db().cursor() as cursor:
        cursor.execute(statement, parameters)
        return cursor.fetchone() if one else cursor.fetchall()


def execute(statement, parameters=()):
    with get_db().cursor() as cursor:
        cursor.execute(statement, parameters)
        return cursor.lastrowid


def close_db(error=None):
    connection = g.pop("database", None)
    if connection is not None:
        connection.rollback()
        connection.close()
