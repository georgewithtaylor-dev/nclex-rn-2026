# AGENTS.md — NCLEX-RN 2026 题库系统协作规范

本文件为本项目的协作与开发准则，所有参与开发的 AI 助手与人员都应遵循。

## 1. 项目定位
- 建设一套面向**老师**与**学员**双角色的 **NCLEX-RN（2026 年 4 月版 Test Plan）**高仿真题库与 CAT 自适应模考系统。
- 融合 **UWorld**（逐项深度解析与核心目标）、**Kaplan**（临床决策树解题步骤）、**Archer Review**（高频考点与准备度评估）三大风格。
- **版权红线**：严禁搬运、爬取或直接复刻 UWorld / Kaplan / Archer 等商业题库原题，所有内置与扩充题目必须为严格对齐官方考纲的**原创题**。

## 2. 技术栈与目录结构
```
RN考试题库_Anti/
├── AGENTS.md                 # 本规范文档
├── MEMORY.md                 # 跨会话项目进度与记忆
├── 项目规划与大纲设计.md       # 2026大纲、题型评分与CAT设计说明
├── README.md                 # 面向使用者的中文启动与操作指南
├── backend/                  # Python 3.13 + uv + FastAPI + SQLAlchemy 2 + SQLite
│   ├── pyproject.toml
│   ├── app/
│   │   ├── core/             # 配置、密码与JWT安全、2026大纲常量
│   │   ├── db/               # SQLite连接与建表
│   │   ├── models/           # 数据库表模型
│   │   ├── schemas/          # 接口数据校验模型
│   │   ├── engines/          # NGN评分引擎、IRT/CAT自适应引擎
│   │   ├── services/         # 考试流程与考评统计业务
│   │   ├── api/              # REST接口路由
│   │   ├── seed_demo.py      # 初始体验账号与18道原创示范题
│   │   └── main.py           # FastAPI入口
│   └── tests/                # pytest自动化测试
└── frontend/                 # React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts
    ├── package.json
    └── src/
        ├── api/              # 后端请求封装
        ├── context/          # 登录状态管理
        ├── types/            # TypeScript类型定义
        ├── components/       # 公共布局等组件
        └── pages/            # 登录、学员中心、考场、考评报告、老师后台
```

## 3. 常用命令
- **后端安装依赖**：`cd backend && uv sync`
- **后端测试**：`cd backend && uv run pytest -v`
- **后端启动**：`cd backend && uv run uvicorn app.main:app --reload --port 8000`
- **前端安装依赖**：`cd frontend && npm install`
- **前端类型检查与构建**：`cd frontend && npx tsc --noEmit && npm run build`
- **前端开发启动**：`cd frontend && npm run dev`

## 4. 题目 JSON 规范（对齐 2026 年 4 月 Test Plan）
- **考试语言**：`stem_en`、`ehr_tabs_json`、`content_json` 必须 **100% 英文**以模拟真考。
- **双语三合一解析**（`rationale_json`）：必须同时包含 `en` 与 `zh` 两套对象，每套均包含：
  - `summary`：总体讲解（UWorld 风格）
  - `option_rationales`：逐项对错解析（对象，键为选项/槽位 ID，值为说明）
  - `kaplan_decision_tree`：解题步骤数组（Kaplan 决策树）
  - `archer_high_yield`：一句话高频考点速记（Archer 风格）
- **有效 Client Needs 子类代码**：`MOC`、`SIPC`、`HPM`、`PI_PSY`、`BCC`、`PPT`、`RRP`、`PA`。
- **有效 CJMM 6 步代码**：`recognize_cues`、`analyze_cues`、`prioritize_hypotheses`、`generate_solutions`、`take_actions`、`evaluate_outcomes`。
- **有效题型（11 种）**：`single_choice`、`sata`、`ordered_response`、`calculation`、`matrix_multiple_choice`、`matrix_multiple_response`、`cloze_dropdown`、`rationale_cloze`、`highlight_text`、`bowtie`、`trend`。
- **有效评分规则（4 种）**：`dichotomous`、`plus_minus`、`zero_one_partial`、`rationale_dyad_triad`。
- **防作弊原则**：未作答前，任何面向学员的考试接口都严禁返回 `answer_key_json` 或 `rationale_json`。
- **编码规范**：所有文本读写必须显式使用 `utf-8`。

## 5. 文档与 Git 约定
- 文档尽量精简，仅保留根目录 4 份中文文档，避免工作区臃肿。
- 每次阶段性完成并通过测试后执行 `git commit`，提交信息使用中文前缀约定（如 `feat:`、`fix:`、`docs:`、`test:`）。
- 禁止提交 `.db` 本地数据库、`node_modules/`、`.venv/`、`.env` 等运行与依赖产物。
