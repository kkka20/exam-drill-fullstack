# 刷题宝典 · 数据库实训版

在原 Exam Drill 基础上扩展的 **Flask + MySQL** Web 应用，保留原界面、Word 与文本解析能力，实现管理员维护共享题库、学生导入私有题库和独立练习。

## 快速开始

1. 启动本机 MySQL。
2. 双击 **`启动数据库实训版.cmd`**。
3. 浏览器访问 `http://127.0.0.1:5000/login`。

管理员：`admin / admin12345`；学生：`test / 123456`；第二学生：`student2 / 123456`。这些账号仅用于本机演示。

默认使用独立 `exam_drill_training` 数据库，不修改原 `exam_drill`，重复初始化不清空数据。换电脑运行请按 [运行说明](docs/运行说明.md) 安装依赖并配置 MySQL。

## 已实现

六张关联表、七条外键；管理员/学生权限；题库与题目 CRUD、发布草稿、导入预览和事务去重；六类题型练习；判断题选后自动判分；数据库草稿、错题、标记、历史与统计；服务端校验、身份隔离、提交幂等、题目版本和历史快照。

学生首页点击 **导入私有题库**，填写名称、读取文件或粘贴文本、预览后确认入库；也可追加到自己的已有私有题库。私有题库仅创建账号在应用内可见，其他学生和管理员都不能通过页面或接口读取，私有题的作答记录和统计也不会进入管理员的全体统计。共享题库仍由管理员维护。

升级后先重新启动后端；启动器会为已有题库表补充 `visibility` 字段，旧题库仍为共享，不会清空数据或重置密码。手动启动前执行 `python -B backend/setup_training.py`。说明见 [学生私有题库](docs/学生私有题库.md)。

## 工作目录

```text
exam-drill/
├── 启动数据库实训版.cmd        主入口：课程验收使用这个
├── README.md / 使用说明.md     项目介绍与入口指引
├── backend/                   Flask、建表、测试数据、查询示例
├── 期末考试刷题系统_源代码/     Web 网页与原离线源码，共享解析器
│   ├── web.html / web.js       数据库 Web 版
│   └── index.html / app.js     原离线版，不依赖后端登录
├── docs/                      报告、ER 图、数据字典、截图与验收说明
├── scripts/                   报告生成与提交包生成工具
├── dist/                      自动生成的干净提交包，不加入 Git
├── .runtime/                  本机会话密钥与整理前缓存归档，不提交
├── 期末考试刷题系统.html       原离线版，保留原位置
├── desktop/ / screenshots/    原离线版快捷方式工具与截图
└── 安装桌面图标*              原离线版入口，不用于数据库验收
```

[本轮项目检查与整理记录](docs/项目检查与整理.md)

## 资料导航

- [运行、换电脑与旧题库迁移](docs/运行说明.md)
- [需求与教师要求对照](docs/需求说明与验收对照.md)
- [数据库设计与数据字典](docs/数据库设计.md)
- [Word 实训报告](docs/实训报告.docx)、[文本报告](docs/实训报告.md)
- [演示与答辩](docs/演示与答辩.md)、[测试与验证](docs/测试与验证.md)
- [原离线版说明](docs/离线版说明.md)、[离线版详细使用说明](docs/离线版使用说明.md)

## 开发与提交

```powershell
python -m pip install -r backend/requirements.txt
python -B backend/setup_training.py
python -B backend/app.py
```

修改 Web 页面后刷新浏览器；修改后端需重启后端。只有修改原离线版时才运行 `node 期末考试刷题系统_源代码/build.mjs`。

`backend/db_config.py` 和 `.runtime/session.key` 仅在本机保留；连接模板为 `backend/db_config.example.py`，数据库名通过 `DB_DATABASE` 环境变量设置。

提交前执行 `python -B scripts/package_submission.py`，输出 `dist/刷题宝典_数据库实训提交包.zip`。排除本机配置、会话密钥、Git 历史及缓存，不导出本机学习数据；已有包不覆盖，可使用 `--output` 指定新文件名。

报告请本人填写学号、姓名、班级并复核分页，向老师确认同班选题不重复。当前为本机课程演示项目，不应直接公开部署。第三方许可证保留于源码 `vendor/` 中。
