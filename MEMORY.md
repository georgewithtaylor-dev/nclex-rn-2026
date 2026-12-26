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

## 4. 题库精确分布（360 题，含 24 道心电图/胎心/临床图片题）
- `MOC` 64 (17.8%) | `SIPC` 48 (13.3%) | `HPM` 32 (8.9%) | `PI_PSY` 32 (8.9%) | `BCC` 32 (8.9%) | `PPT` 58 (16.1%) | `RRP` 44 (12.2%) | `PA` 50 (13.9%)
- 2026 核心新标签：`infection_prevention` 49、`unbiased_care` 29、`dignity_privacy` 48、`clinical_trend` 60、`multi_client_prioritization` 30
- 临床图片：21 张原创 SVG 存于 `frontend/public/clinical-media/`（12 ECG + 4 FHR/TOCO + 5 护理与解剖图），24 道视觉题目全覆盖（`Q-IMG-001`–`Q-IMG-024`）

## 5. 验证记录、在线地址与默认配置
- **品牌名称**：`启悦国际NCLEX-RN 考试模拟题库与CAT考评系统`（EN：`Qiyue International NCLEX-RN Exam QBank & CAT Assessment System`）
- **界面优化（2026-12-26）**：学员端默认全英文并支持顶栏一键切换 `中文 / EN`；清理全部解释性文字与商业品牌字样；`日常练习专区` + `按考试大纲test plan子类筛选`；新增 `EhrContentRenderer` 自动将电子病历管道符趋势/体征渲染为可横向滚动 HTML `<table>`（含 10 列 `CASE-CHF-04`）；新增 **630 词条**护理医学词库 + MyMemory 在线兜底 + `dictionaryapi.dev` 音标 + `speechSynthesis` 发音 + `DictionaryModal` + 默认开启的 `SelectionTranslator` 划词翻译浮窗。
- **解析与排版升级（2026-12-26）**：全仓彻底清除第三方题库品牌字眼（`rationale_json` 字段统一升级为 `clinical_decision_steps` 与 `educational_objective`，`source_style` 统一为 `qiyue_original`，老本地库与浏览器缓存自动无损迁移）；新增 `NursingTimeText` 对全部护理记录、表格时间列、题干及高亮标题中的 24 小时制护理时间精准加粗（零误标年份/单位）；重构 `RationalePanel`（去左边彩色竖条 AI 风格，顶部新增“错在哪 / 正确答案为什么选”直击对比 + 全选项逐项对错分析 + 可视化临床推理思维导图 + 知识点总结）。
- **题库扩充、收藏本、错题研读与私有化双仓（2026-12-26）**：
  - 题库从 180 题扩充至 **360 道**原创精品题（含 21 张原创心电图/胎心/护理 SVG + 24 道图片题，并升级 `scripts/build_static_bundle.py` 与 `staticBackend.ts` 为 `manifest.json` 内存分片加载架构，轻量化 `localStorage` 支持 6000+ 题平滑扩展）；
  - 练习题量新增 `冲刺 1 档 · 85 题`、`冲刺 2 档 · 120 题`、`终极挑战 · 150 题`；
  - 新增 `BookmarkRecord` 与 `/api/bookmarks`、`GET /api/analytics/mistakes/{id}`、`PATCH /api/analytics/mistakes/{id}/mastered`，重做首页错题本/收藏本摘要卡并新增 `/mistakes`、`/bookmarks` 独立单题研读页；考场与报告支持收藏与图片点击放大；
  - 修复 0 题直接点 `End Exam` 误判 PASS 问题（自动放弃空考试并返回首页，后端 0 计分题兜底判 fail）；
  - 重排学员首页为 `7:5` + `3 列` 均衡网格，消除大块空白；
  - **仓库与后续上云计划**：已还原为单仓库公开模式 `https://github.com/georgewithtaylor-dev/nclex-rn-2026`（`master` 源码 + `gh-pages` 静态发布）；待题库与页面基本定案后，计划部署完整前后端至**阿里云或腾讯云**（题库锁定在服务器数据库中，按账号单题下发防整库扒题）。
- **公开网页体验版**：`https://georgewithtaylor-dev.github.io/nclex-rn-2026/`（`VITE_STATIC_MODE=true` + `VITE_BASE_PATH=/nclex-rn-2026/` 分片内存引擎 + `HashRouter`，个人记录存于浏览器 `localStorage`；含 `Dockerfile` 与 `render.yaml` 供日后上云共享数据库）
- **双池隔离、单词本、八维图与最新 NGN 考评升级（2026-12-26）**：
  - 新增**单词本**（`VocabularyRecord` + `/api/vocabulary` + `/vocabulary` 背词自测页），划词浮窗与词典弹窗均支持一键收藏/取消收藏，首页与错题本/收藏本三本并列；
  - 题库物理拆分为互不重叠的两池（`bank_pool`: `practice` 180 题含 2 组病例 + `cat` 180 题含 3 组病例，每池各 12 张图片题且完全符合 2026 Test Plan 比例与三档难度），静态打包改为按 `(bank_pool, client_needs)` 分片（`p-*.json` / `c-*.json`，架构支持扩充至练习 3000 + CAT 3000）；
  - 移除首页**准备度评估（Readiness）**模块与冗余**待攻克错题** KPI；顶部 3 项指标升级为**已刷题数**（占练习池比例）、**正确率**（全对数占已做练习题比例）、**考试通过率均值**（CAT 贝叶斯后验通过概率均值）；
  - 日常练习（`tutor`）严格不再给出 `PASS`/`FAIL` 结论，只记录每题对错；仅 CAT 模考按最新 NGN 规则（PCM+EAP 后验概率 `P(θ≥0)`、非百分比）输出 `PASS`/`FAIL` + 四档通过可能性（`Low` / `Borderline` / `High` / `Very High`）+ CPR 三档诊断；
  - 首页“8 大类掌握度体检”升级为 Recharts **八角形八维雷达图**，悬停显示中英文全称、官方占比、得分率与 CPR 评级。
- **零解释性文案、全端适配与老师无代码编题升级（2026-12-26）**：
  - **永久规则**：全站（教师端+学员端）彻底移除所有解释性文字、多余角标计数、悬停提示与装饰性标签条；
  - 全局在 `Layout` 内启用词典弹窗（支持事件唤起，层级置顶于所有弹窗之上）与划词翻译浮窗（支持手机/平板触摸划词），教师端与学员端全覆盖；
  - 完成电脑/平板/手机响应式适配（移动端横向可滑导航栏、考场 EHR 页签横滑与置底操作栏、雷达图防裁切、表格横滚）；
  - 教师端题目预览弹窗置顶固定「词典 / 中英文切换 / 关闭」栏；学员记录点击「查看完整报告」改为原界面悬浮窗（`ExamReportView` 复用组件）并置顶「词典 / 中英文切换 / PDF / 关闭」栏，不跳转页面；
  - 彻底重写 `QuestionEditorModal` 与 `questionEditorUtils.ts`，实现 **0 JSON 代码**全可视化编题（覆盖全部 11 种 NCLEX/NGN 题型、电子病历页签、21 张临床 SVG 下拉预览及双语解析表单）。
- **后端全量测试**：`uv run --directory backend pytest -v` → **25 passed**
- 前端静态引擎校验：`verify_static_engine.mjs` → **180/180 满分与 0 分回环通过**，强 85 pass / 弱 85 fail / 临界 150 max_items_reached
- 前端类型检查与构建：`npx --prefix frontend tsc --noEmit -p frontend/tsconfig.json && npm --prefix frontend run build` → 0 错误
- 数据库无损升级与单进程托管验证：旧 18 题本地库自动升级至 **180 题 / 5 组病例**；`/` 返回 200，未知 `/api/*` 返回 404
- 默认体验账号：老师 `teacher / teacher123`（王老师）；学员 `student / student123`（林同学）
- 一键启动：`一键启动.bat`（日志写入已忽略的 `backend/data/*.log`）
