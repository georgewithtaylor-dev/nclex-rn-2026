# MEMORY.md — 项目进度与跨会话记忆

## 1. 已确认的用户需求（2026-12-22）
1. **使用对象**：老师与学员双角色都要使用（老师管题库/Excel与JSON导入导出/审核/编题/管学员/看全班报表与班级对比；学员刷题/智能补弱/准备度评估/CAT模考/打印PDF成绩单/错题本）。
2. **题库来源**：用户无现成题库，全部由本项目按 2026 年 4 月 Test Plan 原创编写（含逐项深度解析、临床推理思维导图与知识点总结），并内置 Excel 与 JSON 双轨导入导出流水线。
3. **语言模式**：考试过程 100% 英文模拟真考；解析默认英文，提供一键切换中文翻译开关。
4. **启动体验**：Windows 双击 `一键启动.bat` 一键启动前后端并自动打开浏览器，支持按回车安全关闭。

## 2. 技术选型
- **后端**：Python 3.12/3.13 + `uv` + FastAPI + SQLAlchemy 2.0 + SQLite + Pydantic v2 + PyJWT + `pbkdf2_hmac` + `openpyxl` + `python-multipart` + `pytest`
- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + `react-router-dom` + `lucide-react` + `recharts`
- **部署**：支持开发双端口模式（`一键启动.bat`）与生产单进程模式（后端自动托管 `frontend/dist`）

## 3. 四阶段路线图与状态（全部已完成并交付）
- [已完成] **阶段一：架构与核心骨架**（Git/文档、SQLite 模型、NGN 四大评分引擎、PCM+EAP CAT 自适应引擎、REST API、前后端双角色闭环、Windows 一键启动脚本）
- [已完成] **阶段二：题库扩充与质检**（模块化 JSON 题库 **180 题**：5 组 6 题 NGN 连贯病例 30 题 + 150 道独立高频题，全部落入 2026 官方占比区间并覆盖 11 题型/4 评分规则/6 步 CJMM/5 项 2026 新标签；支持按 `code` 幂等增量升级旧库）
- [已完成] **阶段三：考场体验精修与 Excel 维护**（悬浮计算器、划词荧光笔高亮、选项右键删除线排除、Pause 暂停隐私遮罩、空答案防误触弹窗、超时自动交卷、Excel `.xlsx` 模板/导入/导出、可视化新增/编辑题目、单批次重复 `code` 防护、已作答题目 409 防误删保护）
- [已完成] **阶段四：考评分析增强与部署**（智能补弱专练、专科与 CJMM 筛选、带 95% 置信区间能力波动图、可打印/导出 PDF 成绩单、老师 Recharts 柱状图与班级横向对比、查看学员历史考评报告与账号停用/改密、单进程 `frontend/dist` 托管与局域网部署说明）

## 4. 题库精确分布（180 题）
- `MOC` 32 (17.8%) | `SIPC` 24 (13.3%) | `HPM` 16 (8.9%) | `PI_PSY` 16 (8.9%) | `BCC` 16 (8.9%) | `PPT` 29 (16.1%) | `RRP` 22 (12.2%) | `PA` 25 (13.9%)
- 2026 新标签：`infection_prevention` 19、`unbiased_care` 10、`dignity_privacy` 16、`clinical_trend` 21、`multi_client_prioritization` 5

## 5. 验证记录、在线地址与默认配置
- **品牌名称**：`启悦国际NCLEX-RN 考试模拟题库与CAT考评系统`（EN：`Qiyue International NCLEX-RN Exam QBank & CAT Assessment System`）
- **界面优化（2026-12-26）**：学员端默认全英文并支持顶栏一键切换 `中文 / EN`；清理全部解释性文字与商业品牌字样；`日常练习专区` + `按考试大纲test plan子类筛选`；新增 `EhrContentRenderer` 自动将电子病历管道符趋势/体征渲染为可横向滚动 HTML `<table>`（含 10 列 `CASE-CHF-04`）；新增 **630 词条**护理医学词库 + MyMemory 在线兜底 + `dictionaryapi.dev` 音标 + `speechSynthesis` 发音 + `DictionaryModal` + 默认开启的 `SelectionTranslator` 划词翻译浮窗。
- **解析与排版升级（2026-12-26）**：全仓彻底清除第三方题库品牌字眼（`rationale_json` 字段统一升级为 `clinical_decision_steps` 与 `educational_objective`，`source_style` 统一为 `qiyue_original`，老本地库与浏览器缓存自动无损迁移）；新增 `NursingTimeText` 对全部护理记录、表格时间列、题干及高亮标题中的 24 小时制护理时间精准加粗（零误标年份/单位）；重构 `RationalePanel`（全选项逐项对错分析 + 真实选项/病历文本 + 学员选择对比 + 可视化临床推理思维导图 + 知识点总结）。
- **GitHub 仓库**：`https://github.com/georgewithtaylor-dev/nclex-rn-2026`（公开仓库，`master` 分支源码，`gh-pages` 分支静态发布）
- **公开网页体验版**：`https://georgewithtaylor-dev.github.io/nclex-rn-2026/`（`VITE_STATIC_MODE=true` 浏览器端内置引擎 + `HashRouter`，含 180 题/5 病例/CAT/双语解析/JSON 导入导出，数据存于浏览器 `localStorage`；含 `Dockerfile` 与 `render.yaml` 供日后上云共享数据库）
- 后端全量测试：`uv run --directory backend pytest -v` → **23 passed**（含 180 题全量评分回环与强/弱/临界全长 CAT 仿真）
- 前端静态引擎校验：`verify_static_engine.mjs` → **180/180 满分与 0 分回环通过**，强 85 pass / 弱 85 fail / 临界 150 max_items_reached
- 前端类型检查与构建：`npx --prefix frontend tsc --noEmit -p frontend/tsconfig.json && npm --prefix frontend run build` → 0 错误
- 数据库无损升级与单进程托管验证：旧 18 题本地库自动升级至 **180 题 / 5 组病例**；`/` 返回 200，未知 `/api/*` 返回 404
- 默认体验账号：老师 `teacher / teacher123`（王老师）；学员 `student / student123`（林同学）
- 一键启动：`一键启动.bat`（日志写入已忽略的 `backend/data/*.log`）
