# NCLEX-RN（2026 年 4 月大纲）模拟题库与 CAT 考评系统

这是一个面向**老师**与**学员**双角色的网页版备考系统，融合 **UWorld（逐项详解）**、**Kaplan（决策树解题步骤）** 与 **Archer Review（高频速记与准备度评估）** 三大优势，严格对齐 **NCSBN 2026 年 4 月版考试大纲**。

## 怎么启动体验（Windows 电脑）

需要同时打开两个命令行窗口（一个管后台数据与算法，一个管网页界面）：

### 1. 启动后台服务（第 1 个窗口）
```powershell
cd "d:\AI Work\Antigravity Workspace\RN考试题库_Anti\backend"
uv run uvicorn app.main:app --reload --port 8000
```
首次运行会自动创建本地数据库（`backend/data/nclex.db`），并写入体验账号与 **18 道原创高质量示范题**（含 1 组 6 题 NGN 连贯病例）。

### 2. 启动网页界面（第 2 个窗口）
```powershell
cd "d:\AI Work\Antigravity Workspace\RN考试题库_Anti\frontend"
npm run dev
```
打开浏览器访问：**http://localhost:5173**

## 默认体验账号
| 角色 | 用户名 | 密码 | 说明 |
| :--- | :--- | :--- | :--- |
| 老师 | `teacher` | `teacher123` | 王老师：题库管理、状态审核、JSON 导入导出、学员管理、全班考评总览 |
| 学员 | `student` | `student123` | 林同学：日常刷题、准备度评估、CAT 自适应模考、CPR 考评报告、错题本 |

## 主要功能
- **100% 英文真考界面**：考场采用医疗机考蓝白配色，左侧多标签电子病历，右侧支持 11 种题型（单选、多选 SATA、排序、计算、矩阵、下拉填空、关联填空 Dyad/Triad、高亮标异常、领结 Bow-Tie、趋势题）。
- **解析一键切中文**：做完题（教学模式）或交卷复盘时，可随时点击开关在 **English Rationale / 中文解析** 间切换，查看三合一解析。
- **官方同款 NGN 评分**：自动按加减分制（+/-，最低 0 分）、0/1 部分给分制、关联给分制（Dyad/Triad）精准算分。
- **CPR 考评分析报告**：考完立即生成能力波动曲线图（对照及格线）、2026 大纲 8 子类体检表、CJMM 6 步诊断和错题收录。
