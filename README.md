# 刷题宝典 · 数据库实训版

按《数据库实训》课程要求改造的 **Java 17 + Spring Boot 3 + Vue 3 + MySQL 8** Web 应用。界面、Word/文本题目解析能力沿用原刷题项目，业务数据全部落到 MySQL：管理员维护共享题库，学生导入私有题库并独立练习，作答、错题、草稿与统计均可追溯。

## 技术栈

| 层次 | 选型 |
| --- | --- |
| 后端 | Java 17、Spring Boot 3.3.5、Spring JDBC（JdbcTemplate）、Maven 3.9 |
| 数据库 | MySQL 8.0，六张表、七条外键，InnoDB / utf8mb4 |
| 前端 | Vue 3（`<script setup>`）、Vue Router 4、Vite 5、Node 24（按教师要求） |
| 认证 | HttpSession + BCrypt 密码哈希 + CSRF 令牌 |

## 快速开始

1. 启动 MySQL 8.0，创建并初始化实训库：

   ```bash
   mysql -h127.0.0.1 -P3307 -uroot -p -e "CREATE DATABASE IF NOT EXISTS exam_drill_training DEFAULT CHARSET utf8mb4"
   mysql -h127.0.0.1 -P3307 -uroot -p exam_drill_training -e "SOURCE database/schema.sql;"
   mysql -h127.0.0.1 -P3307 -uroot -p exam_drill_training -e "SOURCE database/test_data.sql;"
   ```

2. 构建（前端产物会打进 jar；仓库已带构建好的 jar 时可跳过）：

   ```bash
   cd frontend && npm ci && npm run build && cd ..
   cd backend && mvn -DskipTests package && cd ..
   ```

3. 启动并访问 `http://127.0.0.1:8080/login`：

   ```bash
   java -jar backend/target/exam-drill-training-1.0.0.jar
   ```

连接信息默认 `jdbc:mysql://127.0.0.1:3307/exam_drill_training`（本机演示用 3307 端口的 MySQL 容器）；如果你的 MySQL 在 3306，启动前设置 `DB_URL='jdbc:mysql://127.0.0.1:3306/exam_drill_training?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true'`，或用 `DB_USER`、`DB_PASSWORD` 覆盖账号密码（详见 [运行说明](docs/运行说明.md)）。

管理员：`admin / admin12345`；学生：`test / 123456`；第二学生：`student2 / 123456`。仅用于本机演示。

## 已实现

六张关联表、七条外键；管理员/学生双角色；题库与题目 CRUD、发布草稿、批量导入预览与事务去重；六类题型练习；判断题选后自动判分；数据库草稿、错题、标记、历史与统计；服务端校验、身份隔离、提交幂等、题目版本与历史快照。

学生首页点击 **导入私有题库**，填写名称、读取文件或粘贴文本、预览后确认入库；也可追加到自己的已有私有题库。私有题库仅创建账号在应用内可见，其他学生和管理员都不能通过页面或接口读取。共享题库仍由管理员维护。

## 工作目录

```text
exam-drill-fullstack/
├── backend/          Spring Boot 工程（API、鉴权、服务、页面路由）
│   └── src/main/java/com/example/examdrill
├── frontend/         Vue 3 + Vite 工程（六个页面）
│   └── public/       解析器、Word 读取、导入指引与 vendor 脚本
├── database/         建表、测试数据、验收查询 SQL
├── docs/             报告、ER 图、数据字典、截图与验收说明
├── scripts/          报告生成与提交包工具
└── dist/             自动生成的提交包，不加入 Git
```

[本轮项目检查与整理记录](docs/项目检查与整理.md)

[练习流程优化与复核记录](docs/本轮优化与验收.md)

## 资料导航

- [运行、换电脑与数据库初始化](docs/运行说明.md)
- [需求与教师要求对照](docs/需求说明与验收对照.md)
- [数据库设计与数据字典](docs/数据库设计.md)
- [Word 实训报告](docs/实训报告.docx)、[文本报告](docs/实训报告.md)
- [演示与答辩](docs/演示与答辩.md)、[测试与验证](docs/测试与验证.md)

## 开发

后端热重启：

```bash
cd backend && mvn spring-boot:run
```

前端开发服务器（5173，`/api` 代理到 8080）：

```bash
cd frontend && npm run dev
```

修改前端后执行 `npm run build`，重新 `mvn package` 才会更新 jar 内静态资源。数据库连接只通过环境变量或 `backend/src/main/resources/application.yml` 配置，不要把本机密码提交到仓库。

提交前执行 `python -B scripts/package_submission.py`，输出 `dist/刷题宝典_数据库实训提交包.zip`，排除 `node_modules`、`target`、Git 历史与缓存。

报告请本人填写学号、姓名、班级并复核分页，向老师确认同班选题不重复。当前为本机课程演示项目，不应直接公开部署。第三方许可证保留于 `frontend/public/vendor/` 中。
