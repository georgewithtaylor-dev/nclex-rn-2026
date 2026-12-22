# MEMORY.md — 项目进度与跨会话记忆

## 1. 已确认的用户需求（2026-12-22）
1. **使用对象**：老师与学员双角色都要使用（老师管题库/导入导出/审核/管学员/看全班报表；学员刷题/模考/看考评分析/错题本）。
2. **题库来源**：用户目前手里无现成题库，由本项目原创编写（吸收 UWorld / Kaplan / Archer 风格，对齐 2026 年 4 月 Test Plan），并提供 JSON 批量导入导出流水线。
3. **语言模式**：考试过程 100% 英文模拟真考；解析默认英文，提供一键切换中文翻译开关。
4. **题库节奏**：阶段一先用 18 道高质量结构示范题跑通全部核心引擎与双角色闭环；阶段二扩充至 150–200 道精品原创题库。

## 2. 技术选型
- **后端**：Python 3.13 + `uv` + FastAPI + SQLAlchemy 2.0 + SQLite + Pydantic v2 + PyJWT + `pbkdf2_hmac` 密码哈希 + `pytest`
- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + `react-router-dom` + `lucide-react` + `recharts`
- **版本管理**：Git（本地仓库）

## 3. 四阶段路线图与状态
- [已完成] **阶段一：架构与核心骨架**（Git/4 份中文文档、SQLite 数据库模型、NGN 四大评分引擎、PCM+EAP CAT 自适应引擎、REST API、18 道原创示范题含 6 题脓毒症连贯病例、React 19 前后端双角色闭环、18 项 pytest 自动化测试全部通过）
- [待开始] **阶段二：题库扩充与质检**（按 2026 大纲比例扩充至 150–200 道原创精品题与多组 6 题 NGN 连贯病例，覆盖高频专科）
- [待开始] **阶段三：考场体验精修**（荧光笔高亮工具、右键删除线排除选项、内置计算器、5 小时倒计时暂停/恢复、Excel 导入等）
- [待开始] **阶段四：考评分析增强与部署**（班级薄弱点对比、导出 PDF/打印成绩单、定向补弱组卷优化、多端部署指南）

## 4. 关键默认配置与验证记录
- 后端自动化测试：`uv run --directory backend pytest -v` → **18 passed**
- 前端类型检查与构建：`tsc --noEmit` 0 错误，`vite build` 成功产出 `frontend/dist/`
- 冒烟测试：`/api/health`、`/api/blueprint`、`/api/auth/login` 均返回 200
- 本地数据库文件：`backend/data/nclex.db`（启动自动建表并导入体验账号与 18 道示范题）
- 体验账号：
  - 老师：`teacher` / `teacher123`（王老师）
  - 学员：`student` / `student123`（林同学，班级：2026春季冲刺班）
- 后端端口：`8000`；前端端口：`5173`（Vite 代理 `/api` 至 `http://127.0.0.1:8000`）
- 一键启动：`一键启动.bat`（调用 `scripts/start_app.ps1`，支持 `-SelfTest` 自动启停自检；运行日志写入已忽略的 `backend/data/*.log`）
