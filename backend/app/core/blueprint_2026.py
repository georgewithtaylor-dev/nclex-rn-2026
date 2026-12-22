"""NCSBN 2026年4月1日–2029年3月31日 NCLEX-RN Test Plan 官方常量定义。"""

from typing import TypedDict


class ClientNeedsCategory(TypedDict):
    code: str
    group_en: str
    group_zh: str
    name_en: str
    name_zh: str
    min_pct: float
    max_pct: float
    target_weight: float
    update_note_zh: str


CLIENT_NEEDS_CATEGORIES: list[ClientNeedsCategory] = [
    {
        "code": "MOC",
        "group_en": "Safe and Effective Care Environment",
        "group_zh": "安全有效的护理环境",
        "name_en": "Management of Care",
        "name_zh": "护理管理",
        "min_pct": 0.15,
        "max_pct": 0.21,
        "target_weight": 0.18,
        "update_note_zh": "2026 新增：无偏见治疗与平等就医权（不因文化、种族、性取向、性别认同或性别表达产生差别对待）",
    },
    {
        "code": "SIPC",
        "group_en": "Safe and Effective Care Environment",
        "group_zh": "安全有效的护理环境",
        "name_en": "Safety and Infection Prevention and Control",
        "name_zh": "安全与感染预防控制",
        "min_pct": 0.10,
        "max_pct": 0.16,
        "target_weight": 0.13,
        "update_note_zh": "2026 正式更名：新增 Prevention（预防），突出主动防范感染与安全风险",
    },
    {
        "code": "HPM",
        "group_en": "Health Promotion and Maintenance",
        "group_zh": "健康促进与维护",
        "name_en": "Health Promotion and Maintenance",
        "name_zh": "健康促进与维护",
        "min_pct": 0.06,
        "max_pct": 0.12,
        "target_weight": 0.09,
        "update_note_zh": "涵盖生命周期发育、围产保健、疾病筛查与健康教育",
    },
    {
        "code": "PI_PSY",
        "group_en": "Psychosocial Integrity",
        "group_zh": "心理社会完整性",
        "name_en": "Psychosocial Integrity",
        "name_zh": "心理社会完整性",
        "min_pct": 0.06,
        "max_pct": 0.12,
        "target_weight": 0.09,
        "update_note_zh": "涵盖治疗性沟通、危机干预、物质滥用与精神护理",
    },
    {
        "code": "BCC",
        "group_en": "Physiological Integrity",
        "group_zh": "生理完整性",
        "name_en": "Basic Care and Comfort",
        "name_zh": "基础护理与舒适",
        "min_pct": 0.06,
        "max_pct": 0.12,
        "target_weight": 0.09,
        "update_note_zh": "2026 新增：在个人护理与操作过程中维护患者尊严与隐私",
    },
    {
        "code": "PPT",
        "group_en": "Physiological Integrity",
        "group_zh": "生理完整性",
        "name_en": "Pharmacological and Parenteral Therapies",
        "name_zh": "药理与肠外治疗",
        "min_pct": 0.13,
        "max_pct": 0.19,
        "target_weight": 0.16,
        "update_note_zh": "涵盖给药安全、静脉治疗、输血管理与剂量计算",
    },
    {
        "code": "RRP",
        "group_en": "Physiological Integrity",
        "group_zh": "生理完整性",
        "name_en": "Reduction of Risk Potential",
        "name_zh": "风险因素降低",
        "min_pct": 0.09,
        "max_pct": 0.15,
        "target_weight": 0.12,
        "update_note_zh": "涵盖检验检查值判读、围术期风险监测与并发症早期识别",
    },
    {
        "code": "PA",
        "group_en": "Physiological Integrity",
        "group_zh": "生理完整性",
        "name_en": "Physiological Adaptation",
        "name_zh": "生理适应",
        "min_pct": 0.11,
        "max_pct": 0.17,
        "target_weight": 0.14,
        "update_note_zh": "涵盖危急重症、血流动力学变化、水电解质酸碱失衡与急救",
    },
]

CLIENT_NEEDS_MAP: dict[str, ClientNeedsCategory] = {c["code"]: c for c in CLIENT_NEEDS_CATEGORIES}
VALID_CLIENT_NEEDS_CODES = set(CLIENT_NEEDS_MAP.keys())
TARGET_WEIGHTS: dict[str, float] = {c["code"]: c["target_weight"] for c in CLIENT_NEEDS_CATEGORIES}

UPDATES_2026 = [
    {"code": "unbiased_care", "name_en": "Unbiased Care & Equal Access", "name_zh": "无偏见护理与平等就医权"},
    {"code": "infection_prevention", "name_en": "Proactive Infection Prevention", "name_zh": "主动感染预防控制"},
    {"code": "dignity_privacy", "name_en": "Client Dignity & Privacy", "name_zh": "维护患者尊严与隐私"},
    {"code": "multi_client_prioritization", "name_en": "Multi-Client Prioritization", "name_zh": "多患者优先级排序"},
    {"code": "clinical_trend", "name_en": "Clinical Trend Recognition", "name_zh": "临床趋势变化识别"},
]

CJMM_STEPS = [
    {"code": "recognize_cues", "step": 1, "name_en": "Recognize Cues", "name_zh": "识别线索"},
    {"code": "analyze_cues", "step": 2, "name_en": "Analyze Cues", "name_zh": "分析线索"},
    {"code": "prioritize_hypotheses", "step": 3, "name_en": "Prioritize Hypotheses", "name_zh": "排定假设优先级"},
    {"code": "generate_solutions", "step": 4, "name_en": "Generate Solutions", "name_zh": "制定方案"},
    {"code": "take_actions", "step": 5, "name_en": "Take Actions", "name_zh": "采取行动"},
    {"code": "evaluate_outcomes", "step": 6, "name_en": "Evaluate Outcomes", "name_zh": "评估结果"},
]
CJMM_MAP = {s["code"]: s for s in CJMM_STEPS}
VALID_CJMM_CODES = set(CJMM_MAP.keys())

ITEM_TYPES = [
    {"code": "single_choice", "name_en": "Multiple Choice", "name_zh": "单选题"},
    {"code": "sata", "name_en": "Select All That Apply (SATA)", "name_zh": "多选题（SATA）"},
    {"code": "ordered_response", "name_en": "Ordered Response", "name_zh": "排序题"},
    {"code": "calculation", "name_en": "Fill-in-the-Blank Calculation", "name_zh": "剂量计算填空题"},
    {"code": "matrix_multiple_choice", "name_en": "Matrix Multiple Choice", "name_zh": "矩阵单选"},
    {"code": "matrix_multiple_response", "name_en": "Matrix Multiple Response", "name_zh": "矩阵多选"},
    {"code": "cloze_dropdown", "name_en": "Drop-Down Cloze", "name_zh": "下拉填空"},
    {"code": "rationale_cloze", "name_en": "Drop-Down Rationale (Dyad/Triad)", "name_zh": "关联下拉填空（Dyad/Triad）"},
    {"code": "highlight_text", "name_en": "Highlight Text", "name_zh": "病历高亮标异常"},
    {"code": "bowtie", "name_en": "Bow-Tie", "name_zh": "领结题（Bow-Tie）"},
    {"code": "trend", "name_en": "Trend Item", "name_zh": "趋势题（Trend）"},
]
ITEM_TYPE_MAP = {t["code"]: t for t in ITEM_TYPES}
VALID_ITEM_TYPES = set(ITEM_TYPE_MAP.keys())

SCORING_RULES = [
    {"code": "dichotomous", "name_en": "0/1 Dichotomous", "name_zh": "0/1 记分制"},
    {"code": "plus_minus", "name_en": "Plus/Minus (+/-)", "name_zh": "+/- 加减分制（最低 0 分）"},
    {"code": "zero_one_partial", "name_en": "0/1 Partial Credit", "name_zh": "0/1 部分给分制（不倒扣）"},
    {"code": "rationale_dyad_triad", "name_en": "Rationale (Dyad/Triad)", "name_zh": "关联给分制（Dyad/Triad）"},
]
VALID_SCORING_RULES = {r["code"] for r in SCORING_RULES}
