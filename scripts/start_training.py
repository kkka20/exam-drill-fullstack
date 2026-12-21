import argparse
import os
import socket
import sys
import threading
import webbrowser
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / "backend"))


def choose_server(application, preferred):
    from werkzeug.serving import make_server

    for port in dict.fromkeys([preferred, 5050, 5001, 8000]):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                print(f"端口 {port} 已占用，尝试其他端口；不会关闭原有程序。", flush=True)
                continue
        try:
            return make_server("127.0.0.1", port, application, threaded=True)
        except (OSError, SystemExit):
            print(f"无法使用端口 {port}，继续尝试。", flush=True)
    raise RuntimeError("可用端口均被占用，请关闭先前启动的本项目窗口后重试。")


def open_page(address):
    try:
        if not webbrowser.open(address):
            print(f"浏览器未能自动打开，请手动访问：{address}", flush=True)
    except Exception:
        print(f"浏览器未能自动打开，请手动访问：{address}", flush=True)


def main():
    parser = argparse.ArgumentParser(description="启动数据库实训版并打开浏览器")
    parser.add_argument("--no-browser", action="store_true", help="只启动服务，不自动打开浏览器")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "5000")))
    arguments = parser.parse_args()
    if not 1024 <= arguments.port <= 65535:
        parser.error("端口需在 1024—65535 之间")
    try:
        from app import create_app
        from setup_training import initialize
    except ImportError:
        print("缺少依赖，请执行：python -m pip install -r backend/requirements.txt", flush=True)
        return 1
    server = None
    try:
        print("正在检查数据库，首次运行可能需要几秒钟……", flush=True)
        database = initialize()
        server = choose_server(create_app(), arguments.port)
        address = f"http://127.0.0.1:{server.server_port}/login"
        print(f"\n启动成功！数据库：{database}", flush=True)
        print(f"网页地址：{address}", flush=True)
        print("演示管理员：admin / admin12345；学生：test / 123456", flush=True)
        print("请保持本窗口打开。关闭窗口或按 Ctrl+C 将停止本次服务。", flush=True)
        print("终端停留在这里是正常现象，请切换到浏览器使用。\n", flush=True)
        if not arguments.no_browser:
            opener = threading.Timer(0.5, open_page, args=(address,))
            opener.daemon = True
            opener.start()
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。", flush=True)
    except Exception as error:
        print(f"启动失败：{type(error).__name__}。请检查 MySQL 服务和 backend/db_config.py。", flush=True)
        print("原有数据不会被清空，详细步骤见 docs/运行说明.md。", flush=True)
        return 1
    finally:
        if server is not None:
            server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
