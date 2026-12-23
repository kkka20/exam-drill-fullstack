import argparse
import os
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parent.parent
EXCLUDED_DIRECTORIES = {".git", ".runtime", ".render", "__pycache__", ".screenshots",
                        ".venv", "venv", "node_modules", "dist", "target", ".pytest_cache", ".workbuddy",
                        ".agents", ".aws", ".codex", ".trae-html-share-packages"}
EXCLUDED_FILES = {"db_config.py", ".env", ".DS_Store", "Thumbs.db"}


def submission_files():
    for directory, names, files in os.walk(ROOT):
        names[:] = sorted(name for name in names if name not in EXCLUDED_DIRECTORIES
                          and not (Path(directory) / name).is_symlink())
        for name in sorted(files):
            path = Path(directory) / name
            if path.is_symlink() or name in EXCLUDED_FILES or name.startswith(".env."):
                continue
            if path.suffix.lower() in {".pyc", ".pyo", ".log", ".key", ".pem", ".sqlbak", ".zip"}:
                continue
            yield path, path.relative_to(ROOT)


def package(output=None):
    destination = Path(output).resolve() if output else ROOT / "dist" / "刷题宝典_数据库实训提交包.zip"
    if destination.exists():
        raise FileExistsError(f"文件已存在，不覆盖：{destination}；请用 --output 指定新文件名")
    destination.parent.mkdir(parents=True, exist_ok=True)
    count = 0
    with ZipFile(destination, "x", compression=ZIP_DEFLATED) as archive:
        for source, relative in submission_files():
            if source.resolve() == destination:
                continue
            archive.write(source, "exam-drill/" + relative.as_posix())
            count += 1
    print(f"打包完成：{destination}")
    print(f"共 {count} 个文件；已排除本机配置目录、Git 历史、依赖与构建缓存；提交前请复核源码中的演示配置。")
    return destination


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="生成排除本机配置与缓存的课程提交包")
    parser.add_argument("--output", help="指定新的 ZIP 输出文件名，已有文件不会覆盖")
    arguments = parser.parse_args()
    package(arguments.output)
