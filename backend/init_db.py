from setup_training import initialize, split_sql


if __name__ == "__main__":
    name = initialize()
    print(f"实训数据库 {name} 初始化完成，原 exam_drill 库保持不变。")
    print("演示账号：admin / admin12345；test / 123456")
