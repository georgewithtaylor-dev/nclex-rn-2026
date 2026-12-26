# AGENTS.md — NCLEX-RN 2026 题库系统协作规范

本文件为本项目的协作与开发准则，所有参与开发的 AI 助手与人员都应遵循。

## 1. 项目定位
- 面向**老师**与**学员**双角色的 **NCLEX-RN（2026 年 4 月版 Test Plan）**高仿真题库与 CAT 自适应模考系统。
- 提供逐项深度解析、临床推理思维导图与知识点总结。
- **版权红线**：严禁搬运、爬取或复刻任何商业题库原题，所有内置与扩充题目必须为严格对齐官方考纲的**原创题**。

## 2. 技术栈与目录结构
```
RN考试题库_Anti/
├── AGENTS.md                 # 本规范文档
├── MEMORY.md                 # 跨会话项目进度与记忆
├── 项目规划与大纲设计.md       # 2026大纲、题型评分与CAT设计说明
├── README.md                 # 面向使用者的中文启动与操作指南
├── 一键启动.bat               # Windows 双击一键启动入口
├── scripts/start_app.ps1     # 启停控制脚本（UTF-8 BOM）
├── backend/                  # Python + uv + FastAPI + SQLAlchemy 2 + SQLite + openpyxl
│   ├── pyproject.toml
│   ├── app/
│   │   ├── core/             # 配置、密码与JWT安全、2026大纲常量
│   │   ├── db/               # SQLite连接与建表
│   │   ├── models/           # 数据库表模型
│   │   ├── schemas/          # 接口数据校验模型
│   │   ├── engines/          # NGN评分引擎、IRT/CAT自适应引擎
│   │   ├── services/         # 考试流程、考评统计、Excel导入导出
│   │   ├── question_bank/    # 360题双池隔离JSON题库（practice 180 + cat 180，含5组病例+24图片题）
│   │   ├── api/              # REST接口路由（含bookmarks/vocabulary/mistakes详情）
│   │   ├── seed_demo.py      # 幂等增量播种体验账号与360双池题库
│   │   └── main.py           # FastAPI入口（含可选单进程frontend/dist托管）
│   └── tests/                # pytest自动化测试（含双池360题质检、单词本与CAT仿真）
└── frontend/                 # React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts
    ├── package.json
    ├── public/clinical-media/ # 21张原创心电图/胎心/护理SVG矢量图
    └── src/
        ├── api/              # 请求、上传、下载封装
        ├── context/          # 登录与中英文状态管理
        ├── types/            # TypeScript类型定义
        ├── static/           # 6000题双池分片内存静态引擎（仅用户态存localStorage）
        ├── components/       # 布局、八维雷达图、题型/图片渲染、词典划词收藏、解析与编辑器
        └── pages/            # 登录、学员中心、错题本、收藏本、单词本、考场、考评报告、老师后台
```

## 3. 常用命令
- **后端安装依赖**：`uv sync --directory backend`
- **后端全量测试**：`uv run --directory backend pytest -v`
- **后端开发启动**：`uv run --directory backend uvicorn app.main:app --reload --port 8000`
- **前端类型检查与构建**：`npx --prefix frontend tsc --noEmit -p frontend/tsconfig.json && npm --prefix frontend run build`
- **一键启停自检**：`cmd.exe /c "一键启动.bat -SelfTest"`

## 4. 题目 JSON / Excel 规范
- `stem_en`、`progressive_ehr_json`、`ehr_tabs_json`、`content_json` 必须 **100% 英文**，严禁混入中文。
- `rationale_json` 必须同时包含 `en` 与 `zh` 两套对象，每套均含 `summary`、`option_rationales`（dict）、`clinical_decision_steps`（array）、`educational_objective`（string）。
- **有效 Client Needs 子类代码**：`MOC`、`SIPC`、`HPM`、`PI_PSY`、`BCC`、`PPT`、`RRP`、`PA`。
- **有效 CJMM 6 步代码**：`recognize_cues`、`analyze_cues`、`prioritize_hypotheses`、`generate_solutions`、`take_actions`、`evaluate_outcomes`。
- **有效题型（11 种）**：`single_choice`、`sata`、`ordered_response`、`calculation`、`matrix_multiple_choice`、`matrix_multiple_response`、`cloze_dropdown`、`rationale_cloze`、`highlight_text`、`bowtie`、`trend`。
- **有效评分规则（4 种）**：`dichotomous`、`plus_minus`、`zero_one_partial`、`rationale_dyad_triad`。
- **安全与防作弊**：未作答前禁止返回 `answer_key_json` 或 `rationale_json`；已被作答的题目禁止硬删除（返回 409，建议下架为草稿）；批量导入需同时校验库内与同批次重复 `code`。
- **界面铁律（永久生效）**：教师端与学员端**所有界面禁止显示任何解释性文字**（含提示语、括号说明、多余角标如 `练习题库 180 题`/`36 题`/`悬停查看详情`、不可点击的装饰标签条等）；界面必须同时适配电脑、平板与手机浏览器；教师端与学员端均全局启用词典与划词翻译；教师端题目预览、学员报告悬浮窗及编辑弹窗的关闭/中英文切换按钮必须置顶固定不随内容滚动；老师编题界面严禁要求修改 JSON 代码。
- **编码规范**：所有文本读写显式使用 `utf-8`（供 Windows PowerShell 5.1 调用的 `.ps1` 使用 UTF-8 BOM）。

## 5. 文档与 Git 约定
- 根目录仅保留 4 份简洁中文管理文档。
- 按阶段提交 Git commit，前缀使用中文约定（`feat:`、`fix:`、`docs:`、`test:`）。
- 公开体验站点采用单仓库模式：`nclex-rn-2026`（`master` 源码 + `gh-pages` 静态发布至 `/nclex-rn-2026/`）；后续正式上线将部署完整前后端至云服务器以保护题库。
- 禁止提交 `.db` 本地数据库、`.jwt_secret`、`node_modules/`、`.venv/`、`dist/`、`frontend/public/data/`、`*.log`。
