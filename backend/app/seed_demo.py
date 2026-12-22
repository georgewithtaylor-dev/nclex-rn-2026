"""初始化默认体验账号与 18 道原创高质量 NCLEX-RN（2026 年 4 月大纲）结构示范题。

包含：
- 2 个体验账号：teacher / teacher123（王老师），student / student123（林同学）
- 1 组 6 题连贯 NGN 病例研究（尿源性脓毒症 → 脓毒性休克，覆盖 CJMM 1–6 步）
- 12 道独立高频原创题（覆盖 8 大 2026 子类、全部 2026 新增考点、全部 11 种题型与 4 种评分规则）
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.models import CaseStudy, Question, User


def _make_sepsis_case_data() -> dict:
    return {
        "code": "CASE-SEPSIS-01",
        "title": "Urosepsis Progressing to Septic Shock (Adult Med-Surg)",
        "client_needs_code": "PA",
        "specialty": "Med-Surg / Critical Care",
        "scenario_summary": "A 68-year-old male admitted from a long-term care facility with acute confusion, fever, and worsening hypotension.",
        "progressive_ehr_json": {
            "tabs": [
                {
                    "tab_name": "Nurses' Notes",
                    "entries": [
                        {
                            "step": 1,
                            "content": (
                                "0800: 68-year-old male transferred from a long-term care facility for acute lethargy and confusion "
                                "(baseline: alert and oriented × 3). History includes benign prostatic hyperplasia, indwelling urinary catheter "
                                "for 2 weeks, type 2 diabetes mellitus, and hypertension. Skin is flushed, warm, and diaphoretic. "
                                "Urine in catheter bag is dark amber, cloudy, and foul-smelling; output over past 3 hours is 50 mL. "
                                "Client is tachypneic and mildly agitated."
                            ),
                        },
                        {
                            "step": 4,
                            "content": (
                                "0845: Provider notified of suspected urosepsis with evolving septic shock. "
                                "Two large-bore (18G) peripheral IV lines placed. Blood cultures (×2 sets) and fresh catheter urine culture "
                                "obtained. Client reports chills; extremities are becoming slightly mottled."
                            ),
                        },
                        {
                            "step": 6,
                            "content": (
                                "1030: Reassessment after 30 mL/kg isotonic crystalloid bolus, broad-spectrum IV antibiotics, "
                                "and low-dose norepinephrine infusion titration. Client is opening eyes to voice and answering simple questions. "
                                "Skin is warmer and capillary refill is 2 seconds. Urine output over the past hour is 45 mL (clearer yellow)."
                            ),
                        },
                    ],
                },
                {
                    "tab_name": "Vital Signs",
                    "entries": [
                        {
                            "step": 1,
                            "content": (
                                "0800: T 39.2 °C (102.6 °F) | HR 124 beats/min (sinus tachycardia) | RR 28 breaths/min | "
                                "BP 84/48 mm Hg (MAP 60 mm Hg) | SpO2 91% on room air"
                            ),
                        },
                        {
                            "step": 6,
                            "content": (
                                "1030: T 38.0 °C (100.4 °F) | HR 96 beats/min | RR 20 breaths/min | "
                                "BP 108/64 mm Hg (MAP 79 mm Hg) | SpO2 96% on 2 L/min nasal cannula"
                            ),
                        },
                    ],
                },
                {
                    "tab_name": "Laboratory Results",
                    "entries": [
                        {
                            "step": 2,
                            "content": (
                                "0820 Baseline Labs:\n"
                                "- WBC: 19.4 × 10³/µL (Ref: 4.5–11.0)\n"
                                "- Serum Lactate: 4.6 mmol/L (Ref: 0.5–2.0)\n"
                                "- Serum Creatinine: 2.3 mg/dL (Baseline: 1.0; Ref: 0.7–1.3)\n"
                                "- Platelets: 112 × 10³/µL (Ref: 150–400)\n"
                                "- Blood Glucose: 218 mg/dL (Ref: 70–100 fasting)\n"
                                "- Urinalysis: +3 leukocyte esterase, positive nitrites, >50 WBC/hpf"
                            ),
                        },
                        {
                            "step": 6,
                            "content": (
                                "1030 Repeat Labs:\n"
                                "- Serum Lactate: 2.1 mmol/L (Ref: 0.5–2.0)\n"
                                "- Blood Glucose: 162 mg/dL"
                            ),
                        },
                    ],
                },
                {
                    "tab_name": "Orders",
                    "entries": [
                        {
                            "step": 4,
                            "content": (
                                "0840 Stat Orders:\n"
                                "- 0.9% NaCl 30 mL/kg IV bolus over 3 hours (weight 75 kg = 2,250 mL)\n"
                                "- Blood cultures ×2 and sterile urine culture prior to first antibiotic dose (do not delay >45 min)\n"
                                "- Piperacillin-tazobactam 4.5 g IV piggyback\n"
                                "- Vancomycin IV per pharmacy protocol\n"
                                "- Repeat serum lactate in 2–4 hours\n"
                                "- Titrate norepinephrine infusion to keep MAP ≥ 65 mm Hg if hypotensive after fluid resuscitation"
                            ),
                        }
                    ],
                },
            ]
        },
        "status": "published",
    }


def _build_demo_questions() -> list[dict]:
    return [
        # ---------------- 6-Item Unfolding Case Study: Urosepsis ----------------
        {
            "code": "CASE-SEPSIS-Q1",
            "case_study_code": "CASE-SEPSIS-01",
            "case_step": 1,
            "item_type": "highlight_text",
            "scoring_rule": "plus_minus",
            "client_needs_code": "PA",
            "specialty": "Med-Surg / Critical Care",
            "cjmm_step": "recognize_cues",
            "tags_2026_json": ["infection_prevention", "clinical_trend"],
            "difficulty": -0.2,
            "max_score": 4,
            "stem_en": "Review the 0800 Nurses' Notes and Vital Signs. Click to highlight the 4 findings that MOST strongly require immediate follow-up for suspected sepsis.",
            "content_json": {
                "passage_title": "0800 Focused Summary",
                "tokens": [
                    {"id": "t1", "text": "68-year-old male transferred from a long-term care facility with ", "selectable": False},
                    {"id": "t2", "text": "acute lethargy and confusion (baseline: alert and oriented × 3)", "selectable": True},
                    {"id": "t3", "text": ". History includes ", "selectable": False},
                    {"id": "t4", "text": "benign prostatic hyperplasia", "selectable": True},
                    {"id": "t5", "text": " and ", "selectable": False},
                    {"id": "t6", "text": "type 2 diabetes mellitus", "selectable": True},
                    {"id": "t7", "text": ". Assessment reveals ", "selectable": False},
                    {"id": "t8", "text": "T 39.2 °C (102.6 °F) and HR 124 beats/min", "selectable": True},
                    {"id": "t9", "text": ", ", "selectable": False},
                    {"id": "t10", "text": "BP 84/48 mm Hg (MAP 60 mm Hg)", "selectable": True},
                    {"id": "t11", "text": ", and ", "selectable": False},
                    {"id": "t12", "text": "urine output 50 mL over the past 3 hours (dark amber, cloudy)", "selectable": True},
                    {"id": "t13", "text": ". Client had a ", "selectable": False},
                    {"id": "t14", "text": "mildly elevated blood pressure 6 months ago", "selectable": True},
                    {"id": "t15", "text": ".", "selectable": False},
                ],
            },
            "answer_key_json": {"correct_token_ids": ["t2", "t8", "t10", "t12"]},
            "rationale_json": {
                "en": {
                    "summary": "Acute change in mental status, fever with marked tachycardia, hypotension (MAP < 65 mm Hg), and oliguria (< 30 mL/hr) are red-flag cues indicating suspected urosepsis with organ hypoperfusion.",
                    "option_rationales": {
                        "t2": "Correct: Acute confusion is an early neurological sign of sepsis-associated hypoperfusion (qSOFA criterion).",
                        "t4": "Incorrect: BPH is a chronic risk factor for urinary retention, not an acute red-flag finding requiring emergency intervention.",
                        "t6": "Incorrect: Diabetes is a chronic comorbidity that predisposes to infection but is not itself an acute instability cue.",
                        "t8": "Correct: High fever (39.2 °C) with tachycardia (124/min) indicates systemic inflammatory response (SIRS).",
                        "t10": "Correct: BP 84/48 mm Hg (MAP 60 mm Hg) signals shock and inadequate tissue perfusion.",
                        "t12": "Correct: 50 mL in 3 hours (~16.7 mL/hr) is oliguria suggesting acute kidney hypoperfusion from sepsis.",
                        "t14": "Incorrect: Remote history of mild hypertension is non-urgent compared with acute hypotension."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Distinguish acute physiological instability from chronic baseline history.",
                        "Step 2: Apply ABCs / organ perfusion priority (brain, heart/BP, kidneys).",
                        "Step 3: Select the 4 findings showing active hemodynamic collapse or acute organ dysfunction."
                    ],
                    "archer_high_yield": "Sepsis red flags: MAP < 65 mm Hg, urine output < 30 mL/hr, acute confusion, fever + tachycardia."
                },
                "zh": {
                    "summary": "急性意识改变、高热伴显著心动过速、低血压（平均动脉压 MAP < 65 mm Hg）及少尿（< 30 mL/hr）是提示尿源性脓毒症并伴有器官低灌注的四大危急信号。",
                    "option_rationales": {
                        "t2": "正确：急性嗜睡与意识模糊是脓毒症导致脑灌注不足的早期表现（qSOFA 评分指标）。",
                        "t4": "错误：良性前列腺增生（BPH）属于慢性危险因素，不是当前需要立即抢救的急性异常线索。",
                        "t6": "错误：2 型糖尿病是慢性基础病，虽然增加感染风险，但本身不属于急性生命体征失代偿信号。",
                        "t8": "正确：高热 39.2 °C 伴心率 124 次/分反映全身炎症反应综合征（SIRS）。",
                        "t10": "正确：血压 84/48 mm Hg（MAP 60 mm Hg）低于维持器官灌注的 65 mm Hg 警戒线。",
                        "t12": "正确：3 小时仅尿 50 mL（约 16.7 mL/hr）属于明显少尿，提示肾脏灌注不足。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：区分“慢性既往史”与“急性生理失稳”。",
                        "第 2 步：按重要脏器灌注排序（脑→循环血压→肾脏）。",
                        "第 3 步：选出代表活动性休克与器官功能障碍的 4 项关键异常。"
                    ],
                    "archer_high_yield": "脓毒症四大报警信号：MAP < 65 mm Hg、尿量 < 30 mL/hr、急性意识改变、高热伴心动过速。"
                }
            },
            "status": "published",
        },
        {
            "code": "CASE-SEPSIS-Q2",
            "case_study_code": "CASE-SEPSIS-01",
            "case_step": 2,
            "item_type": "matrix_multiple_response",
            "scoring_rule": "plus_minus",
            "client_needs_code": "PA",
            "specialty": "Med-Surg / Critical Care",
            "cjmm_step": "analyze_cues",
            "tags_2026_json": ["infection_prevention"],
            "difficulty": 0.2,
            "max_score": 5,
            "stem_en": "Review the 0820 Laboratory Results. For each clinical finding, select whether it is consistent with Urosepsis, Acute Kidney Injury (AKI), or Septic Shock/Hypoperfusion. A finding may apply to MORE than one column.",
            "content_json": {
                "rows": [
                    {"id": "r1", "label": "Serum lactate 4.6 mmol/L"},
                    {"id": "r2", "label": "Creatinine 2.3 mg/dL (baseline 1.0)"},
                    {"id": "r3", "label": "Urinalysis +3 leukocyte esterase & nitrites"},
                    {"id": "r4", "label": "WBC 19.4 × 10³/µL"}
                ],
                "columns": [
                    {"id": "urosepsis", "label": "Urosepsis"},
                    {"id": "aki", "label": "AKI"},
                    {"id": "shock", "label": "Septic Shock / Hypoperfusion"}
                ]
            },
            "answer_key_json": {
                "correct_cells": [
                    "r1:shock",
                    "r2:aki",
                    "r3:urosepsis",
                    "r4:urosepsis",
                    "r4:shock"
                ]
            },
            "rationale_json": {
                "en": {
                    "summary": "Elevated lactate (> 2 mmol/L) indicates tissue hypoperfusion in septic shock. Doubling of serum creatinine signifies acute kidney injury. Positive leukocyte esterase/nitrites pinpoint urinary tract infection, while marked leukocytosis accompanies both urosepsis and systemic septic shock.",
                    "option_rationales": {
                        "r1": "Lactate 4.6 mmol/L reflects anaerobic metabolism from hypoperfusion (septic shock).",
                        "r2": "Creatinine jumping from 1.0 to 2.3 mg/dL (> 2× baseline) meets KDIGO criteria for AKI.",
                        "r3": "Leukocyte esterase and nitrites specifically localize the infectious source to the urinary tract.",
                        "r4": "WBC 19.4 × 10³/µL reflects systemic bacterial infection (urosepsis and septic shock)."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Match each lab biomarker to its underlying pathophysiology.",
                        "Step 2: Remember lactic acid = hypoperfusion; creatinine = kidney function; UA nitrites = urinary source."
                    ],
                    "archer_high_yield": "Lactate > 2 mmol/L (and especially > 4 mmol/L) despite fluids is the hallmark of septic shock hypoperfusion."
                },
                "zh": {
                    "summary": "乳酸明显升高（4.6 mmol/L）提示组织缺氧与脓毒性休克低灌注；肌酐较基线翻倍提示急性肾损伤（AKI）；尿白细胞酯酶和亚硝酸盐阳性锁定泌尿系感染来源；白细胞显著升高同时见于尿源性脓毒症与脓毒性休克。",
                    "option_rationales": {
                        "r1": "乳酸 4.6 mmol/L 反映无氧代谢，是休克低灌注的核心指标。",
                        "r2": "肌酐从 1.0 升至 2.3 mg/dL（超过基线 2 倍），符合急性肾损伤诊断标准。",
                        "r3": "尿白细胞酯酶与亚硝酸盐阳性专门提示感染源位于泌尿系统。",
                        "r4": "WBC 19.4 提示严重全身细菌感染，同时支持尿源性脓毒症与脓毒性休克。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：把每项化验指标与病理生理机制一一对应。",
                        "第 2 步：牢记“乳酸看灌注、肌酐看肾脏、尿亚硝酸盐看尿路来源”。"
                    ],
                    "archer_high_yield": "乳酸 > 2 mmol/L（尤其 > 4）是脓毒性休克组织低灌注的标志性指标。"
                }
            },
            "status": "published",
        },
        {
            "code": "CASE-SEPSIS-Q3",
            "case_study_code": "CASE-SEPSIS-01",
            "case_step": 3,
            "item_type": "rationale_cloze",
            "scoring_rule": "rationale_dyad_triad",
            "client_needs_code": "PA",
            "specialty": "Med-Surg / Critical Care",
            "cjmm_step": "prioritize_hypotheses",
            "tags_2026_json": [],
            "difficulty": 0.1,
            "max_score": 1,
            "stem_en": "Complete the following statement by selecting from the lists of options (Dyad rationale scoring: both selections must be correct for credit).",
            "content_json": {
                "mode": "dyad",
                "template": "The client is at highest immediate risk for {root} as evidenced by {support_1}.",
                "blanks": [
                    {
                        "id": "root",
                        "options": [
                            {"id": "septic_shock", "text": "septic shock"},
                            {"id": "cardiogenic_shock", "text": "cardiogenic shock"},
                            {"id": "dka", "text": "diabetic ketoacidosis"},
                            {"id": "pe", "text": "pulmonary embolism"}
                        ]
                    },
                    {
                        "id": "support_1",
                        "options": [
                            {"id": "lactate_map", "text": "BP 84/48 mm Hg (MAP 60 mm Hg) and lactate 4.6 mmol/L"},
                            {"id": "glucose_only", "text": "blood glucose of 218 mg/dL"},
                            {"id": "bph_hx", "text": "history of benign prostatic hyperplasia"},
                            {"id": "temp_only", "text": "isolated temperature of 39.2 °C"}
                        ]
                    }
                ]
            },
            "answer_key_json": {
                "mode": "dyad",
                "root_blank_id": "root",
                "root_correct_id": "septic_shock",
                "supporting": [{"blank_id": "support_1", "correct_id": "lactate_map"}],
            },
            "rationale_json": {
                "en": {
                    "summary": "This Dyad links the highest-priority hypothesis (septic shock) directly to objective evidence of end-organ hypoperfusion (MAP 60 mm Hg + lactate 4.6 mmol/L). In NCLEX Dyad scoring, both blanks must be accurate to earn 1 point.",
                    "option_rationales": {
                        "root": "Septic shock is characterized by infection-induced vasodilation, hypotension, and elevated lactate.",
                        "support_1": "MAP < 65 mm Hg plus lactate > 2 mmol/L directly prove cellular hypoperfusion; mild stress hyperglycemia (218 mg/dL) is expected in sepsis and does not indicate DKA alone."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Identify the most life-threatening condition causing hemodynamic collapse.",
                        "Step 2: Pick the quantitative biomarker pair that specifically defines that shock state."
                    ],
                    "archer_high_yield": "Dyad tip: Always confirm that the second blank objectively defines or justifies the first blank."
                },
                "zh": {
                    "summary": "这道二元关联题（Dyad）要求将最高优先级临床假设“脓毒性休克”与其客观低灌注证据（MAP 60 mm Hg + 乳酸 4.6 mmol/L）配对。官方 Dyad 规则必须两空全对才能得 1 分，对一半记 0 分。",
                    "option_rationales": {
                        "root": "脓毒性休克表现为感染引发的血管扩张、低血压与乳酸升高。",
                        "support_1": "MAP < 65 伴乳酸 > 2 直接证实组织细胞低灌注；218 mg/dL 的应激性高血糖在感染中常见，不能单凭它诊断 DKA。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：锁定当前最致命的血流动力学危机。",
                        "第 2 步：选择能够定量定义该休克状态的客观指标组合。"
                    ],
                    "archer_high_yield": "Dyad 解题窍门：两空必须是严密的因果/证据闭环，少对一个都是 0 分。"
                }
            },
            "status": "published",
        },
        {
            "code": "CASE-SEPSIS-Q4",
            "case_study_code": "CASE-SEPSIS-01",
            "case_step": 4,
            "item_type": "matrix_multiple_choice",
            "scoring_rule": "zero_one_partial",
            "client_needs_code": "PPT",
            "specialty": "Med-Surg / Critical Care",
            "cjmm_step": "generate_solutions",
            "tags_2026_json": ["infection_prevention"],
            "difficulty": 0.3,
            "max_score": 4,
            "stem_en": "Review the 0840 Stat Orders. For each potential nursing intervention, specify whether it is Indicated, Nonessential, or Contraindicated for this client.",
            "content_json": {
                "rows": [
                    {"id": "r1", "label": "Obtain blood cultures ×2 before starting IV piperacillin-tazobactam"},
                    {"id": "r2", "label": "Administer 0.9% NaCl 2,250 mL IV rapidly over 3 hours"},
                    {"id": "r3", "label": "Give furosemide 40 mg IV push to improve urine output immediately"},
                    {"id": "r4", "label": "Leave the existing 2-week-old indwelling urinary catheter in place indefinitely"}
                ],
                "columns": [
                    {"id": "indicated", "label": "Indicated"},
                    {"id": "nonessential", "label": "Nonessential"},
                    {"id": "contraindicated", "label": "Contraindicated"}
                ]
            },
            "answer_key_json": {
                "correct_map": {
                    "r1": "indicated",
                    "r2": "indicated",
                    "r3": "contraindicated",
                    "r4": "contraindicated"
                }
            },
            "rationale_json": {
                "en": {
                    "summary": "Core Surviving Sepsis 1-hour bundle care includes cultures prior to antibiotics (without delaying therapy >45 min) and 30 mL/kg crystalloid resuscitation. Loop diuretics worsen hypotension, and keeping an infected 2-week-old catheter perpetuates the source of infection.",
                    "option_rationales": {
                        "r1": "Indicated: Collecting blood cultures before antibiotics ensures accurate organism identification.",
                        "r2": "Indicated: 30 mL/kg × 75 kg = 2,250 mL isotonic crystalloid restores intravascular volume.",
                        "r3": "Contraindicated: Furosemide depletes intravascular volume and causes fatal hypotension in septic shock.",
                        "r4": "Contraindicated: Source control requires removing/replacing an indwelling catheter suspected of causing urosepsis."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Recall Sepsis Hour-1 Bundle: lactate, cultures, broad-spectrum antibiotics, 30 mL/kg fluid, vasopressors.",
                        "Step 2: Eliminate actions that worsen hypotension (diuretics) or leave the infectious source uncontrolled."
                    ],
                    "archer_high_yield": "Cultures FIRST, antibiotics RIGHT AFTER, 30 mL/kg crystalloid! Never give diuretics to a hypotensive septic patient."
                },
                "zh": {
                    "summary": "脓毒症集束化治疗核心为“先留血培养再尽快用广谱抗生素、快速输注 30 mL/kg 等渗晶体液”。此时用利尿剂会加重休克，继续留置已感染 2 周的导尿管会持续放大感染源。",
                    "option_rationales": {
                        "r1": "需要执行（Indicated）：在首剂抗生素前采集双套血培养有助于准确锁定致病菌。",
                        "r2": "需要执行（Indicated）：30 mL/kg × 75 kg = 2,250 mL 生理盐水是标准液体复苏量。",
                        "r3": "禁忌（Contraindicated）：呋塞米会进一步减少循环血量，诱发致命性低血压。",
                        "r4": "禁忌（Contraindicated）：感染源控制要求更换或拔除疑似引起尿源性脓毒症的旧导尿管。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：紧扣脓毒症 1 小时集束治疗（测乳酸、留培养、上抗生素、补 30 mL/kg 液体、必要时升压药）。",
                        "第 2 步：立即排除加重低血压（利尿）或放任感染源不管的错误措施。"
                    ],
                    "archer_high_yield": "口诀：先培养、快给药、30 mL/kg 扩容！低血压脓毒症严禁用利尿剂。"
                }
            },
            "status": "published",
        },
        {
            "code": "CASE-SEPSIS-Q5",
            "case_study_code": "CASE-SEPSIS-01",
            "case_step": 5,
            "item_type": "cloze_dropdown",
            "scoring_rule": "zero_one_partial",
            "client_needs_code": "PPT",
            "specialty": "Med-Surg / Critical Care",
            "cjmm_step": "take_actions",
            "tags_2026_json": [],
            "difficulty": 0.4,
            "max_score": 2,
            "stem_en": "After the 2,250 mL fluid bolus finishes, the client's BP remains 86/50 mm Hg (MAP 62 mm Hg). Complete the nursing action plan using the drop-down menus.",
            "content_json": {
                "template": "The nurse should anticipate initiating {vasopressor} preferably via a {line_type} to maintain a MAP ≥ 65 mm Hg.",
                "blanks": [
                    {
                        "id": "vasopressor",
                        "options": [
                            {"id": "norepi", "text": "norepinephrine"},
                            {"id": "metoprolol", "text": "IV metoprolol"},
                            {"id": "nitro", "text": "IV nitroglycerin"},
                            {"id": "dextrose", "text": "5% dextrose in water (D5W)"}
                        ]
                    },
                    {
                        "id": "line_type",
                        "options": [
                            {"id": "central", "text": "central venous catheter"},
                            {"id": "subq", "text": "subcutaneous site"},
                            {"id": "small_iv", "text": "24-gauge peripheral hand vein"},
                            {"id": "ng_tube", "text": "nasogastric tube"}
                        ]
                    }
                ]
            },
            "answer_key_json": {"correct_map": {"vasopressor": "norepi", "line_type": "central"}},
            "rationale_json": {
                "en": {
                    "summary": "Norepinephrine is the first-line vasopressor for fluid-refractory septic shock. Because extravasation causes severe tissue necrosis, it is safest administered via a central venous catheter (temporary large-bore proximal peripheral line only while central access is placed).",
                    "option_rationales": {
                        "vasopressor": "Norepinephrine increases systemic vascular resistance via alpha-1 stimulation; beta-blockers and nitroglycerin worsen shock.",
                        "line_type": "Central venous access prevents extravasation necrosis and ensures reliable continuous titration."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Persistent MAP < 65 after 30 mL/kg fluids = fluid-refractory septic shock → start first-line vasopressor.",
                        "Step 2: Consider safety of high-alert vasoactive infusions → central venous catheter."
                    ],
                    "archer_high_yield": "First-line vasopressor in septic shock = Norepinephrine (Levophed). Target MAP ≥ 65 mm Hg. Antidote for extravasation = Phentolamine."
                },
                "zh": {
                    "summary": "充分液体复苏后仍低血压时，去甲肾上腺素（Norepinephrine）是脓毒性休克一线升压药。因外渗可致严重组织坏死，应优先经中心静脉导管泵入。",
                    "option_rationales": {
                        "vasopressor": "去甲肾上腺素激动 α1 受体收缩血管维持血压；β 阻滞剂和硝酸甘油会加重休克。",
                        "line_type": "中心静脉通路可降低外渗坏死风险并保证持续精确给药。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：补液后 MAP 仍 < 65，进入一线升压药阶段。",
                        "第 2 步：高警示血管活性药优先考虑中心静脉安全给药。"
                    ],
                    "archer_high_yield": "脓毒性休克一线升压药 = 去甲肾上腺素；目标 MAP ≥ 65；外渗解救药 = 酚妥拉明（Phentolamine）。"
                }
            },
            "status": "published",
        },
        {
            "code": "CASE-SEPSIS-Q6",
            "case_study_code": "CASE-SEPSIS-01",
            "case_step": 6,
            "item_type": "sata",
            "scoring_rule": "plus_minus",
            "client_needs_code": "RRP",
            "specialty": "Med-Surg / Critical Care",
            "cjmm_step": "evaluate_outcomes",
            "tags_2026_json": ["clinical_trend"],
            "difficulty": 0.0,
            "max_score": 4,
            "stem_en": "Review the 1030 reassessment entries. Which findings indicate that the sepsis treatment plan is EFFECTIVE? Select all that apply.",
            "content_json": {
                "options": [
                    {"id": "a", "text": "Serum lactate decreased from 4.6 mmol/L to 2.1 mmol/L"},
                    {"id": "b", "text": "MAP increased from 60 mm Hg to 79 mm Hg"},
                    {"id": "c", "text": "Urine output improved to 45 mL over the past hour"},
                    {"id": "d", "text": "Client opens eyes to voice and answers simple questions"},
                    {"id": "e", "text": "Blood glucose decreased to 162 mg/dL, which requires immediate D50W IV push"}
                ]
            },
            "answer_key_json": {"correct_ids": ["a", "b", "c", "d"]},
            "rationale_json": {
                "en": {
                    "summary": "Falling lactate, MAP ≥ 65 mm Hg, urine output ≥ 30 mL/hr, and improving mental status all confirm restored tissue and organ perfusion. A glucose of 162 mg/dL is actually near the ICU target range (140–180 mg/dL) and does NOT warrant D50W.",
                    "option_rationales": {
                        "a": "Correct: >50% lactate clearance proves tissue oxygenation is recovering.",
                        "b": "Correct: MAP 79 mm Hg exceeds the ≥ 65 mm Hg resuscitation goal.",
                        "c": "Correct: 45 mL/hr exceeds the ≥ 30 mL/hr renal perfusion benchmark.",
                        "d": "Correct: Improved level of consciousness reflects restored cerebral perfusion.",
                        "e": "Incorrect: Blood glucose 162 mg/dL is an ideal sepsis glucose level (target ≤ 180 mg/dL); D50W is only for severe hypoglycemia."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Compare 1030 data directly against 0800 baseline for end-organ improvement.",
                        "Step 2: Watch for trap statements (162 mg/dL glucose is safe, not hypoglycemic!)."
                    ],
                    "archer_high_yield": "ICU/Sepsis blood glucose target: 140–180 mg/dL. Signs of recovery: Lactate ↓, MAP ≥ 65, UO ≥ 30 mL/hr, clearer mentation."
                },
                "zh": {
                    "summary": "乳酸大幅下降、MAP 升至 ≥ 65 mm Hg、尿量恢复至 ≥ 30 mL/hr 以及意识转清，共同证明器官灌注明显改善。血糖 162 mg/dL 恰好处在重症推荐目标（140–180 mg/dL）内，绝不需要推注高糖 D50W。",
                    "option_rationales": {
                        "a": "正确：乳酸从 4.6 降至 2.1，下降超过 50%，提示组织缺氧好转。",
                        "b": "正确：MAP 79 mm Hg 已高于 ≥ 65 mm Hg 的复苏目标。",
                        "c": "正确：每小时尿量 45 mL 高于 30 mL/hr 肾灌注达标线。",
                        "d": "正确：意识转清说明脑灌注正在恢复。",
                        "e": "错误：脓毒症患者血糖控制目标为 140–180 mg/dL，162 mg/dL 并非低血糖，严禁给 D50W。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：拿 1030 数据与 0800 基线逐项对比，看脏器灌注是否好转。",
                        "第 2 步：警惕数字陷阱（血糖 162 不是低血糖，不要看到下降就选抢救）。"
                    ],
                    "archer_high_yield": "重症脓毒症血糖目标 140–180 mg/dL；好转四看：乳酸降、MAP ≥ 65、尿量 ≥ 30 mL/hr、神志清。"
                }
            },
            "status": "published",
        },
        # ---------------- 12 Standalone High-Yield Items ----------------
        {
            "code": "Q-MOC-001",
            "item_type": "single_choice",
            "scoring_rule": "dichotomous",
            "client_needs_code": "MOC",
            "specialty": "Leadership & Ethics",
            "cjmm_step": "take_actions",
            "tags_2026_json": ["unbiased_care", "dignity_privacy"],
            "difficulty": -0.3,
            "max_score": 1,
            "stem_en": "During shift handoff, an unlicensed assistive personnel (UAP) refers to a transgender woman using male pronouns and says, \"I am uncomfortable helping with her care.\" Which action by the charge nurse is MOST appropriate to support unbiased care and equal access?",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "a", "text": "Immediately reassign the UAP to another hallway without addressing the comment to avoid workplace tension"},
                    {"id": "b", "text": "Speak privately with the UAP to reinforce respectful use of the client's affirmed name and pronouns and clarify expected unbiased care standards"},
                    {"id": "c", "text": "Ask the client to understand that older staff members need extra time to adjust to different identities"},
                    {"id": "d", "text": "Document the UAP's personal discomfort inside the client's electronic health record"}
                ]
            },
            "answer_key_json": {"correct_id": "b"},
            "rationale_json": {
                "en": {
                    "summary": "The 2026 NCLEX-RN Test Plan explicitly mandates unbiased treatment and equal access to care regardless of gender identity, gender expression, sexual orientation, culture, or ethnicity. The charge nurse must coach the staff member privately and uphold respectful, affirmative care.",
                    "option_rationales": {
                        "a": "Incorrect: Avoiding the issue enables discriminatory behavior and leaves care inequality unresolved.",
                        "b": "Correct: Private, non-punitive coaching upholds professional accountability, protects client dignity, and ensures equal access to care.",
                        "c": "Incorrect: Shifting the burden of staff bias onto the vulnerable client violates therapeutic ethics.",
                        "d": "Incorrect: Staff personnel issues must never be documented in a patient's medical record."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Identify the 2026 Management of Care principle tested (unbiased care & advocacy).",
                        "Step 2: Address staff behavior directly and privately while keeping client dignity central."
                    ],
                    "archer_high_yield": "2026 Test Plan Highlight: Always advocate for unbiased care; address staff bias privately, never in the patient's chart."
                },
                "zh": {
                    "summary": "2026 年 4 月新版考纲在“护理管理”中明确新增：提供无偏见治疗与平等就医权，不因性别认同、性别表达、性取向、文化或种族区别对待患者。护士长应私下沟通并明确专业护理标准。",
                    "option_rationales": {
                        "a": "错误：逃避不处理等于默许偏见，无法解决平等护理问题。",
                        "b": "正确：私下提醒并要求使用患者认同的称谓和代词，既维护患者尊严，又履行护理管理责任。",
                        "c": "错误：让弱势患者去迁就员工偏见违背护理伦理。",
                        "d": "错误：员工人事或态度问题严禁写入患者的电子病历。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：识别考点为 2026 新增“无偏见护理与患者倡导”。",
                        "第 2 步：对员工私下纠偏、对患者始终维护尊严，绝不把内部纠纷写进病历。"
                    ],
                    "archer_high_yield": "2026 新大纲必考点：无偏见平等护理！员工问题私下沟通，绝不记入患者病历。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-MOC-002",
            "item_type": "ordered_response",
            "scoring_rule": "dichotomous",
            "client_needs_code": "MOC",
            "specialty": "Prioritization & Delegation",
            "cjmm_step": "prioritize_hypotheses",
            "tags_2026_json": ["multi_client_prioritization"],
            "difficulty": 0.5,
            "max_score": 1,
            "stem_en": "After receiving morning shift report, the nurse must prioritize seeing four assigned clients. Place the clients in order from FIRST to see (top) to LAST to see (bottom).",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "c_stridor", "text": "Client 6 hours post-thyroidectomy reporting tightness in the throat with soft stridor"},
                    {"id": "c_k", "text": "Client with chronic kidney disease whose potassium is 6.4 mEq/L and telemetry shows peaked T waves"},
                    {"id": "c_pain", "text": "Client 1 day post-cholecystectomy rating incisional pain 6/10 and requesting oral analgesics"},
                    {"id": "c_dc", "text": "Client with controlled heart failure waiting for routine discharge medication teaching"}
                ]
            },
            "answer_key_json": {"correct_order": ["c_stridor", "c_k", "c_pain", "c_dc"]},
            "rationale_json": {
                "en": {
                    "summary": "Apply the ABCs framework: Airway (post-thyroidectomy stridor) always comes first, followed by Circulation/lethal arrhythmia risk (hyperkalemia K+ 6.4 with peaked T waves), then acute moderate pain (comfort), and finally routine discharge education.",
                    "option_rationales": {
                        "c_stridor": "1st (Airway): Neck swelling/hematoma post-thyroidectomy can cause complete airway obstruction within minutes.",
                        "c_k": "2nd (Circulation): Peaked T waves signal imminent ventricular fibrillation/cardiac arrest from severe hyperkalemia.",
                        "c_pain": "3rd (Maslow Comfort): Acute expected post-op pain warrants timely treatment after life threats are stabilized.",
                        "c_dc": "4th (Stable/Routine): Scheduled discharge education can safely wait."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Rank with ABCs (Airway > Breathing > Circulation).",
                        "Step 2: Unstable acute beats expected post-op; expected post-op beats routine discharge."
                    ],
                    "archer_high_yield": "Post-thyroidectomy stridor = AIRWAY emergency! Check bedside tracheostomy kit & notify provider immediately."
                },
                "zh": {
                    "summary": "遵循 ABC 急救排序法则：气道（甲状腺术后喉鸣）绝对第一，循环/致命心律失常风险（高钾 6.4 伴 T 波高尖）第二，急性中度疼痛第三，常规出院宣教最后。",
                    "option_rationales": {
                        "c_stridor": "第 1 位（气道）：甲状腺术后颈部血肿压迫可在数分钟内导致窒息。",
                        "c_k": "第 2 位（循环）：高钾伴 T 波高尖随时可能演变为室颤或心跳骤停。",
                        "c_pain": "第 3 位（舒适）：术后第 1 天切口疼痛属于预期不适，在致命危机之后处理。",
                        "c_dc": "第 4 位（稳定/常规）：常规出院用药宣教可安全顺延。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：严格按 ABC（气道→呼吸→循环）排前两位。",
                        "第 2 步：后两位遵循“急性不适优先于常规出院”。"
                    ],
                    "archer_high_yield": "多患者排序金律：气道梗阻永远第 1，致命电解质/心电异常第 2，预期疼痛第 3，出院宣教最后。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-SIPC-001",
            "item_type": "sata",
            "scoring_rule": "zero_one_partial",
            "client_needs_code": "SIPC",
            "specialty": "Infection Prevention",
            "cjmm_step": "generate_solutions",
            "tags_2026_json": ["infection_prevention"],
            "difficulty": -0.1,
            "max_score": 3,
            "stem_en": "A hospitalized client develops frequent watery diarrhea and tests positive for Clostridioides difficile (C. diff) toxin. Which THREE infection prevention measures should the nurse implement? Select 3 options.",
            "ehr_tabs_json": [],
            "content_json": {
                "select_count": 3,
                "options": [
                    {"id": "a", "text": "Perform hand hygiene with soap and water after exiting the room"},
                    {"id": "b", "text": "Place the client in a private room on Contact Precautions (gown and gloves)"},
                    {"id": "c", "text": "Use EPA-registered sporicidal (bleach-based) wipes to disinfect room surfaces and shared equipment"},
                    {"id": "d", "text": "Use alcohol-based hand rub exclusively between tasks to save time"},
                    {"id": "e", "text": "Wear an N95 respirator whenever entering the room"}
                ]
            },
            "answer_key_json": {"correct_ids": ["a", "b", "c"]},
            "rationale_json": {
                "en": {
                    "summary": "To proactively prevent transmission of spore-forming C. diff (emphasizing the 2026 subcategory 'Safety and Infection Prevention and Control'), use Contact Precautions, soap-and-water handwashing, and bleach/sporicidal surface disinfection.",
                    "option_rationales": {
                        "a": "Correct: Friction from soap and water physically removes alcohol-resistant C. diff spores.",
                        "b": "Correct: Gown, gloves, and private room/dedicated equipment prevent fomite transmission.",
                        "c": "Correct: Only bleach/sporicidal agents reliably kill C. diff spores on environmental surfaces.",
                        "d": "Incorrect: Alcohol-based sanitizers do NOT kill C. diff spores.",
                        "e": "Incorrect: C. diff is not airborne; N95 respirators are reserved for TB, measles, and varicella."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Recall the mode of transmission for C. diff (fecal-oral contact + hardy spores).",
                        "Step 2: Because this is a 'Select 3' item, scoring is 0/1 partial credit (no deduction per wrong choice, max 3 allowed)."
                    ],
                    "archer_high_yield": "C. diff triad: Soap & Water + Gown & Gloves + Bleach wipes! Alcohol sanitizer FAILS against spores."
                },
                "zh": {
                    "summary": "紧扣 2026 新更名子类“安全与感染预防控制”，针对艰难梭菌（C. diff）孢子的传播特点，必须采取接触隔离、肥皂清水洗手和含氯/杀孢子消毒剂擦拭环境。",
                    "option_rationales": {
                        "a": "正确：只有肥皂配合流动水揉搓才能物理清除抗酒精的 C. diff 孢子。",
                        "b": "正确：单间隔离并穿戴隔离衣、手套防止接触传播。",
                        "c": "正确：环境与公用器械需用含氯漂白剂/杀孢子消毒湿巾。",
                        "d": "错误：含酒精免洗洗手液无法杀灭 C. diff 孢子。",
                        "e": "错误：C. diff 不经空气传播，N95 用于肺结核、麻疹、水痘等空气传播疾病。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：抓住 C. diff 的本质特征“粪口接触传播 + 耐酒精芽孢”。",
                        "第 2 步：本题限定选 3 项（Select 3），采用 0/1 部分给分制，选对 1 个得 1 分，不倒扣。"
                    ],
                    "archer_high_yield": "C. diff 防控三件套：肥皂清水 + 隔离衣手套 + 含氯擦拭！免洗酒精无效。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-SIPC-002",
            "item_type": "single_choice",
            "scoring_rule": "dichotomous",
            "client_needs_code": "SIPC",
            "specialty": "Infection Prevention",
            "cjmm_step": "take_actions",
            "tags_2026_json": ["infection_prevention"],
            "difficulty": -0.4,
            "max_score": 1,
            "stem_en": "A client arrives at the emergency department with a 3-week productive cough, night sweats, unexplained weight loss, and a cavitary lesion on chest X-ray. What is the nurse's FIRST infection prevention action?",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "a", "text": "Place a surgical mask on the client and escort them into an airborne infection isolation room (negative pressure)"},
                    {"id": "b", "text": "Place an N95 respirator on the client while leaving the client in the triage lobby"},
                    {"id": "c", "text": "Initiate Droplet Precautions and provide a box of tissues"},
                    {"id": "d", "text": "Wait for the sputum AFB smear result before starting any isolation precautions"}
                ]
            },
            "answer_key_json": {"correct_id": "a"},
            "rationale_json": {
                "en": {
                    "summary": "Classic tuberculosis (TB) symptoms plus a cavitary chest lesion mandate immediate Airborne Precautions—even before lab confirmation. The client wears a surgical mask (NOT N95) during transport to trap outgoing droplets, and enters a negative-pressure AIIR room; staff wear fit-tested N95 respirators.",
                    "option_rationales": {
                        "a": "Correct: Proactive source control (surgical mask on client) plus negative-pressure isolation prevents airborne spread immediately.",
                        "b": "Incorrect: Clients wear surgical masks (N95s impede breathing and are designed for staff fit-testing), and they must not stay in the waiting area.",
                        "c": "Incorrect: TB spreads via airborne droplet nuclei (<5 microns), not large droplets.",
                        "d": "Incorrect: Never delay isolation while waiting for AFB confirmation."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Recognize suspected TB immediately → proactive prevention BEFORE confirmation.",
                        "Step 2: Client = surgical mask; Staff = N95; Room = negative pressure (AIIR)."
                    ],
                    "archer_high_yield": "TB golden rule: Client wears SURGICAL mask, Nurse wears N95! Isolate on suspicion."
                },
                "zh": {
                    "summary": "长期咳嗽、盗汗、体重下降伴胸片空洞是肺结核典型表现，必须在化验确认前主动启动空气隔离。转运时给患者戴**普通外科口罩**（不是 N95），迅速移入负压隔离病房，医护人员戴经密合性测试的 N95 口罩。",
                    "option_rationales": {
                        "a": "正确：患者戴外科口罩阻断飞沫核释放，并立即入负压房预防空气传播。",
                        "b": "错误：N95 是给医护人员佩戴的，且患者不能留在分诊大厅。",
                        "c": "错误：肺结核经空气传播，飞沫隔离等级不够。",
                        "d": "错误：感染预防强调主动前置，绝不能等痰检抗酸杆菌结果出来再隔离。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：疑似即隔离，体现 2026“感染预防”核心精神。",
                        "第 2 步：牢记“患者外科、护士 N95、病房负压”。"
                    ],
                    "archer_high_yield": "肺结核必考细节：患者戴外科口罩，护士戴 N95；高度怀疑立刻负压隔离。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-HPM-001",
            "item_type": "single_choice",
            "scoring_rule": "dichotomous",
            "client_needs_code": "HPM",
            "specialty": "Maternal-Newborn (OB)",
            "cjmm_step": "analyze_cues",
            "tags_2026_json": [],
            "difficulty": 0.1,
            "max_score": 1,
            "stem_en": "A postpartum client with blood type O negative delivers a healthy newborn whose blood type is A positive. The client's indirect Coombs test (antibody screen) is negative. Which nursing action is most appropriate?",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "a", "text": "Reassure the client that no medication is needed because the antibody screen is negative"},
                    {"id": "b", "text": "Administer Rho(D) immune globulin (RhoGAM) IM within 72 hours of delivery"},
                    {"id": "c", "text": "Administer RhoGAM to the newborn IM within 24 hours of birth"},
                    {"id": "d", "text": "Withhold breastfeeding until the newborn's direct Coombs test is completely negative"}
                ]
            },
            "answer_key_json": {"correct_id": "b"},
            "rationale_json": {
                "en": {
                    "summary": "An unsensitized Rh-negative mother (negative indirect Coombs) delivering an Rh-positive infant requires Rho(D) immune globulin (RhoGAM) intramuscularly within 72 hours of birth to prevent maternal antibody formation in future pregnancies.",
                    "option_rationales": {
                        "a": "Incorrect: A negative antibody screen means she is NOT yet sensitized—which is precisely why RhoGAM works to protect future pregnancies.",
                        "b": "Correct: Standard prophylaxis is IM RhoGAM to the mother within 72 hours postpartum.",
                        "c": "Incorrect: RhoGAM is ALWAYS given to the mother, never to the newborn.",
                        "d": "Incorrect: Rh incompatibility does not contraindicate breastfeeding."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Check maternal Rh (-) + infant Rh (+) + maternal indirect Coombs (-).",
                        "Step 2: Apply preventive health maintenance timing rule (≤ 72 hours postpartum)."
                    ],
                    "archer_high_yield": "RhoGAM: Given to MOM only (IM), at 28 weeks gestation AND within 72 hrs postpartum if baby is Rh+."
                },
                "zh": {
                    "summary": "Rh 阴性且尚未致敏（间接 Coombs 阴性）的产妇分娩 Rh 阳性新生儿后，必须在产后 **72 小时内**肌肉注射 Rho(D) 免疫球蛋白（RhoGAM），防止母体产生抗 Rh 抗体影响下一胎。",
                    "option_rationales": {
                        "a": "错误：抗体筛查阴性正说明尚未致敏，恰恰是需要注射 RhoGAM 的指征。",
                        "b": "正确：产后 72 小时内给产妇肌注 RhoGAM 是标准预防措施。",
                        "c": "错误：RhoGAM 永远只打给母亲，绝不打给新生儿。",
                        "d": "错误：Rh 血型不合不影响母乳喂养。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：核对三要素：母 Rh 阴 + 儿 Rh 阳 + 母抗体阴性。",
                        "第 2 步：锁定预防时间窗：产后 72 小时内肌注。"
                    ],
                    "archer_high_yield": "RhoGAM 口诀：只给妈妈不给娃；孕 28 周一针，产后 72 小时内（若娃 Rh+）再一针。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-PSY-001",
            "item_type": "single_choice",
            "scoring_rule": "dichotomous",
            "client_needs_code": "PI_PSY",
            "specialty": "Mental Health",
            "cjmm_step": "take_actions",
            "tags_2026_json": [],
            "difficulty": -0.2,
            "max_score": 1,
            "stem_en": "A client admitted for major depressive disorder tells the nurse, \"Everyone would be better off if I just didn't wake up tomorrow.\" Which therapeutic response by the nurse is MOST appropriate?",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "a", "text": "\"Don't talk like that; your family loves you and needs you very much.\""},
                    {"id": "b", "text": "\"Why do you feel that everyone would be better off without you?\""},
                    {"id": "c", "text": "\"Are you having thoughts about hurting or killing yourself right now?\""},
                    {"id": "d", "text": "\"Try to focus on getting some sleep tonight and things will look brighter in the morning.\""}
                ]
            },
            "answer_key_json": {"correct_id": "c"},
            "rationale_json": {
                "en": {
                    "summary": "Indirect expressions of hopelessness warrant a direct, nonjudgmental assessment of suicidal ideation. Asking directly about suicide does NOT plant the idea—it ensures immediate safety and opens life-saving intervention.",
                    "option_rationales": {
                        "a": "Incorrect: Guilt-inducing false reassurance minimizes the client's pain and shuts down communication.",
                        "b": "Incorrect: Asking 'why' sounds judgmental/interrogative and puts the client on the defensive.",
                        "c": "Correct: Directly assessing suicidal intent/plan is the top safety priority in psychiatric nursing.",
                        "d": "Incorrect: Offering dismissive clichés avoids addressing an imminent safety threat."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Detect passive suicidal statement → Safety first!",
                        "Step 2: Eliminate 'why' questions, clichés, and false reassurance. Choose direct safety assessment."
                    ],
                    "archer_high_yield": "Therapeutic communication rule: ALWAYS ask directly about suicidal thoughts/plan. Never avoid the word 'suicide' or ask 'why'."
                },
                "zh": {
                    "summary": "当患者表达隐晦的绝望或轻生念头时，护士必须直接、不带评判地评估自杀意念。直接询问自杀**不会**“提醒”或诱发自杀，反而是保障安全的第一步。",
                    "option_rationales": {
                        "a": "错误：带内疚感的虚假安慰否定了患者痛苦，会阻断沟通。",
                        "b": "错误：用“为什么（Why）”提问带有质问色彩，容易引起抵触。",
                        "c": "正确：直接评估当下是否有自残或自杀念头是精神科安全护理的首要动作。",
                        "d": "错误：敷衍转移话题忽略了紧迫的生命安全风险。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：识别隐性自杀线索 → 安全评估第一。",
                        "第 2 步：排除“Why”提问、说教、虚假保证，选择直接询问。"
                    ],
                    "archer_high_yield": "沟通铁律：怀疑自杀必须直问（有没有计划/工具），绝不绕弯、绝不问 Why。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-BCC-001",
            "item_type": "sata",
            "scoring_rule": "plus_minus",
            "client_needs_code": "BCC",
            "specialty": "Fundamentals",
            "cjmm_step": "take_actions",
            "tags_2026_json": ["dignity_privacy"],
            "difficulty": -0.5,
            "max_score": 4,
            "stem_en": "A nurse is supervising a newly hired aide performing a bed bath and perineal care for an older adult client who had an ischemic stroke and has expressive aphasia. Which actions maintain client dignity and privacy? Select all that apply.",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "a", "text": "Close the room door and pull the privacy curtain completely around the bed before beginning"},
                    {"id": "b", "text": "Explain each step calmly to the client before touching or repositioning the body"},
                    {"id": "c", "text": "Keep body areas covered with a bath blanket, exposing only the specific area being washed"},
                    {"id": "d", "text": "Address the client respectfully using their preferred name rather than terms like \"sweetie\""},
                    {"id": "e", "text": "Keep the entire bed sheet pulled down throughout the bath to finish more quickly"},
                    {"id": "f", "text": "Allow visiting relatives from another room to remain inside without checking the client's preference"}
                ]
            },
            "answer_key_json": {"correct_ids": ["a", "b", "c", "d"]},
            "rationale_json": {
                "en": {
                    "summary": "A newly emphasized 2026 Basic Care and Comfort activity statement is 'Maintain client dignity and privacy during care.' Physical draping, environmental privacy, respectful adult communication, and step-by-step explanation remain essential even when a client has aphasia.",
                    "option_rationales": {
                        "a": "Correct: Physical environment privacy prevents unnecessary exposure.",
                        "b": "Correct: Expressive aphasia impairs speaking—NOT comprehension! Always explain care beforehand.",
                        "c": "Correct: Draping preserves modesty and prevents hypothermia.",
                        "d": "Correct: Avoiding patronizing diminutives ('sweetie', 'honey') preserves adult dignity.",
                        "e": "Incorrect: Unnecessary full exposure compromises dignity and increases chill risk.",
                        "f": "Incorrect: Never assume visitors may stay during intimate care without consent."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Recall 2026 Basic Care & Comfort emphasis on dignity/privacy.",
                        "Step 2: Remember expressive aphasia ≠ loss of hearing or understanding."
                    ],
                    "archer_high_yield": "2026 Update: Privacy curtain + draping + explaining steps + preferred name (no 'sweetie/honey')."
                },
                "zh": {
                    "summary": "2026 年版考纲在“基础护理与舒适”中明确新增“在护理过程中维护患者尊严与隐私”。即便患者合并表达性失语，也依然能听懂，因此拉帘、遮盖、先解释再操作以及礼貌称呼缺一不可。",
                    "option_rationales": {
                        "a": "正确：关门并拉严隐私隔帘是保护物理隐私的基础。",
                        "b": "正确：表达性失语只是说不出话，理解力通常存在，操作前必须温柔告知。",
                        "c": "正确：用浴毯遮盖非清洁部位，既保护隐私又防止着凉。",
                        "d": "正确：使用患者偏好的正式称呼，避免“亲爱的/小乖”等轻慢称谓。",
                        "e": "错误：为了图快掀开整床被单严重侵犯隐私且易导致失温。",
                        "f": "错误：未征得患者同意不得留旁人在场观看隐私护理。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：对齐 2026“维护尊严与隐私”新考点。",
                        "第 2 步：切记“表达性失语≠听不懂”。"
                    ],
                    "archer_high_yield": "隐私尊严四准则：关门拉帘、遮盖保暖、先说再做、正式称呼。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-PPT-001",
            "item_type": "calculation",
            "scoring_rule": "dichotomous",
            "client_needs_code": "PPT",
            "specialty": "Pharmacology",
            "cjmm_step": "take_actions",
            "tags_2026_json": [],
            "difficulty": 0.2,
            "max_score": 1,
            "stem_en": "A client weighing 75 kg is prescribed a continuous IV heparin infusion at 18 units/kg/hr for an acute pulmonary embolism. The pharmacy supplies a bag containing 25,000 units of heparin in 250 mL of 0.9% NaCl. At what rate (mL/hr) should the nurse program the infusion pump? Record your answer rounded to the nearest tenth.",
            "ehr_tabs_json": [],
            "content_json": {
                "unit": "mL/hr",
                "placeholder": "Enter number (e.g., 12.5)"
            },
            "answer_key_json": {"correct_value": 13.5, "tolerance": 0.1},
            "rationale_json": {
                "en": {
                    "summary": "Step 1: Ordered dose = 18 units/kg/hr × 75 kg = 1,350 units/hr. Step 2: Bag concentration = 25,000 units ÷ 250 mL = 100 units/mL. Step 3: Pump rate = 1,350 units/hr ÷ 100 units/mL = 13.5 mL/hr.",
                    "option_rationales": {
                        "formula": "Flow rate (mL/hr) = (weight × units/kg/hr) ÷ (bag units ÷ bag mL) = (75 × 18) ÷ (25,000 ÷ 250) = 1,350 ÷ 100 = 13.5 mL/hr."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Convert weight-based dose into units/hr FIRST.",
                        "Step 2: Calculate bag concentration in units/mL.",
                        "Step 3: Divide desired units/hr by concentration; verify answer makes clinical sense (heparin drips typically run 10–25 mL/hr)."
                    ],
                    "archer_high_yield": "High-alert safety check: Always perform an independent double-check with another RN before starting IV heparin."
                },
                "zh": {
                    "summary": "第 1 步：计算每小时需要剂量 = 18 单位/kg/hr × 75 kg = 1,350 单位/hr；第 2 步：计算药液浓度 = 25,000 单位 ÷ 250 mL = 100 单位/mL；第 3 步：输液泵流速 = 1,350 ÷ 100 = **13.5 mL/hr**。",
                    "option_rationales": {
                        "formula": "流速 = (75 × 18) ÷ (25,000 ÷ 250) = 1,350 ÷ 100 = 13.5 mL/hr。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：先把按体重算的剂量换算为 units/hr。",
                        "第 2 步：再算药袋浓度 units/mL。",
                        "第 3 步：做除法后合理性核对（成人肝素持续泵速通常在 10–25 mL/hr 区间）。"
                    ],
                    "archer_high_yield": "高警示用药铁律：肝素静滴启动前及调速时需两名护士双人独立核对。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-PPT-002",
            "item_type": "single_choice",
            "scoring_rule": "dichotomous",
            "client_needs_code": "PPT",
            "specialty": "Pharmacology / Mental Health",
            "cjmm_step": "recognize_cues",
            "tags_2026_json": [],
            "difficulty": 0.4,
            "max_score": 1,
            "stem_en": "A client taking lithium carbonate 900 mg/day for bipolar disorder was recently started on furosemide for lower-extremity edema. Which client statement requires the nurse to HOLD the next lithium dose and notify the provider immediately?",
            "ehr_tabs_json": [],
            "content_json": {
                "options": [
                    {"id": "a", "text": "\"I have been drinking 2.5 liters of water daily and eating normally.\""},
                    {"id": "b", "text": "\"My hands are shaking badly, I feel nauseated, and my speech feels slurred.\""},
                    {"id": "c", "text": "\"I gained 1 pound over the past week after traveling.\""},
                    {"id": "d", "text": "\"I take my lithium right after breakfast so it doesn't upset my stomach.\""}
                ]
            },
            "answer_key_json": {"correct_id": "b"},
            "rationale_json": {
                "en": {
                    "summary": "Loop diuretics (furosemide) deplete sodium and fluid, causing kidneys to reabsorb MORE lithium and triggering acute lithium toxicity. Coarse tremor, nausea/vomiting, and slurred speech indicate moderate-to-severe toxicity (normal therapeutic range: 0.6–1.2 mEq/L).",
                    "option_rationales": {
                        "a": "Incorrect: Adequate hydration (2–3 L/day) actually protects against lithium toxicity.",
                        "b": "Correct: Coarse hand tremors, GI distress, and dysarthria are classic signs of lithium toxicity requiring immediate hold and serum level check.",
                        "c": "Incorrect: Mild weight gain is a common, non-emergent side effect of lithium.",
                        "d": "Incorrect: Taking lithium with food reduces GI irritation and is recommended."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Spot the dangerous drug interaction (Lithium + Diuretic/NSAID/Dehydration = TOXICITY).",
                        "Step 2: Differentiate mild expected fine tremor from acute toxicity (coarse tremor, slurred speech, confusion)."
                    ],
                    "archer_high_yield": "Lithium range 0.6–1.2 mEq/L! Remember 'No NSAIDs, No dehydration, Steady sodium.' Toxicity > 1.5–2.0."
                },
                "zh": {
                    "summary": "襻利尿剂（呋塞米）导致钠和水丢失，会促使肾脏**重吸收更多锂**，极易诱发急性锂中毒。粗大震颤、恶心呕吐伴构音不清提示中重度锂中毒，必须立刻暂停给药并急查血锂浓度。",
                    "option_rationales": {
                        "a": "错误：每天足量饮水（2–3 L）是预防锂中毒的正确做法。",
                        "b": "正确：手部明显震颤、恶心与说话含糊是典型锂中毒信号，需停药并立即汇报。",
                        "c": "错误：轻度体重增加是锂剂常见且非危急的副作用。",
                        "d": "错误：随餐服药可减轻胃部不适，是正确习惯。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：警惕经典相互作用：锂 + 利尿剂/NSAIDs/脱水 = 血锂飙升。",
                        "第 2 步：区分轻度预期细微抖动与中毒表现（粗震、恶心呕吐、口齿不清、共济失调）。"
                    ],
                    "archer_high_yield": "血锂治疗窗极窄（0.6–1.2 mEq/L）：保钠补水、禁 NSAIDs，警惕利尿剂。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-RRP-001",
            "item_type": "rationale_cloze",
            "scoring_rule": "rationale_dyad_triad",
            "client_needs_code": "RRP",
            "specialty": "Med-Surg",
            "cjmm_step": "analyze_cues",
            "tags_2026_json": [],
            "difficulty": 0.6,
            "max_score": 2,
            "stem_en": "A client 18 hours post-total thyroidectomy reports tingling around the mouth and fingertips. Complete the clinical statement (Triad rationale scoring: the main risk MUST be correct to earn partial credit for the supporting findings).",
            "ehr_tabs_json": [],
            "content_json": {
                "mode": "triad",
                "template": "The nurse anticipates the client is developing {root} due to possible parathyroid injury, and should assess for {supp_1} and {supp_2}.",
                "blanks": [
                    {
                        "id": "root",
                        "options": [
                            {"id": "hypocalcemia", "text": "hypocalcemia"},
                            {"id": "hypercalcemia", "text": "hypercalcemia"},
                            {"id": "hypokalemia", "text": "hypokalemia"},
                            {"id": "thyroid_storm", "text": "thyroid storm"}
                        ]
                    },
                    {
                        "id": "supp_1",
                        "options": [
                            {"id": "chvostek", "text": "positive Chvostek sign"},
                            {"id": "trousseau", "text": "positive Trousseau sign"},
                            {"id": "bradycardia", "text": "constipation and bone pain"},
                            {"id": "flushed", "text": "temp 40.5 °C and extreme agitation"}
                        ]
                    },
                    {
                        "id": "supp_2",
                        "options": [
                            {"id": "chvostek", "text": "positive Chvostek sign"},
                            {"id": "trousseau", "text": "positive Trousseau sign"},
                            {"id": "bradycardia", "text": "constipation and bone pain"},
                            {"id": "flushed", "text": "temp 40.5 °C and extreme agitation"}
                        ]
                    }
                ]
            },
            "answer_key_json": {
                "mode": "triad",
                "root_blank_id": "root",
                "root_correct_id": "hypocalcemia",
                "order_independent_supporting": True,
                "supporting_blank_ids": ["supp_1", "supp_2"],
                "supporting_correct_ids": ["chvostek", "trousseau"],
            },
            "rationale_json": {
                "en": {
                    "summary": "Inadvertent parathyroid damage during thyroidectomy lowers PTH, causing acute hypocalcemia. Perioral/fingertip paresthesia precedes tetany; bedside assessment checks Chvostek and Trousseau signs. In official Triad scoring, the root must be correct (hypocalcemia) to earn 1 point per correct supporting assessment (max 2 points).",
                    "option_rationales": {
                        "root": "Hypocalcemia occurs when parathyroid glands are bruised or removed during thyroid surgery.",
                        "supp_1": "Positive Chvostek sign (facial twitching upon tapping the facial nerve) indicates neuromuscular irritability.",
                        "supp_2": "Positive Trousseau sign (carpopedal spasm upon BP cuff inflation) is an even more specific sign of hypocalcemia."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Post-thyroidectomy + tingling = think PARATHYROID → LOW calcium first.",
                        "Step 2: Triad scoring warning: verify the root blank carefully because a wrong root zeroes out the entire 2 points!"
                    ],
                    "archer_high_yield": "Hypocalcemia CATS mnemonic: Convulsions, Arrhythmias, Tetany (Trousseau & Chvostek), Stridor/Spasms. Keep IV calcium gluconate at bedside!"
                },
                "zh": {
                    "summary": "甲状腺全切术可能误伤甲状旁腺导致甲状旁腺激素下降，引发急性低钙血症。口周与指尖麻木是手足搐搦前兆，需检查 Chvostek 征和 Trousseau 征。官方三元关联题（Triad）规则：**主因空必须答对**才计分；主因对后每选对 1 个支持项得 1 分（满分 2 分）。",
                    "option_rationales": {
                        "root": "甲状旁腺受损或误切会引起低钙血症。",
                        "supp_1": "Chvostek 征阳性（轻叩面神经出现面部抽搐）提示神经肌肉兴奋性增高。",
                        "supp_2": "Trousseau 征阳性（血压袖带加压诱发腕足痉挛）是更特异的低钙征象。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：甲状腺术后 + 口周指尖发麻 = 第一时间想到低钙血症。",
                        "第 2 步：Triad 题型核心提醒：宁可多花 10 秒检查主因空，因为主因一错整题 0 分！"
                    ],
                    "archer_high_yield": "低钙血症口诀 CATS：抽搐、心律失常、手足搐搦（Chvostek/Trousseau 阳性）、喉痉挛。床旁备好葡萄糖酸钙！"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-PA-001",
            "item_type": "bowtie",
            "scoring_rule": "zero_one_partial",
            "client_needs_code": "PA",
            "specialty": "Critical Care / Renal",
            "cjmm_step": "generate_solutions",
            "tags_2026_json": [],
            "difficulty": 0.7,
            "max_score": 5,
            "stem_en": "Complete the Bow-Tie diagram for this client admitted with missed hemodialysis sessions. Choose 1 Condition Most Likely, 2 Actions to Take, and 2 Parameters to Monitor.",
            "ehr_tabs_json": [
                {
                    "tab_name": "Labs & Telemetry",
                    "content": "Serum Potassium: 6.8 mEq/L (Ref: 3.5–5.0)\nSerum Creatinine: 7.1 mg/dL\nBUN: 88 mg/dL\nTelemetry: Widened QRS complex with tall, peaked T waves; HR 52 beats/min"
                }
            ],
            "content_json": {
                "condition_prompt": "Condition Most Likely (Select 1)",
                "actions_prompt": "Actions to Take (Select 2)",
                "parameters_prompt": "Parameters to Monitor (Select 2)",
                "conditions": [
                    {"id": "hyperk", "text": "Acute severe hyperkalemia"},
                    {"id": "hypok", "text": "Acute hypokalemia"},
                    {"id": "hyperca", "text": "Severe hypercalcemia"},
                    {"id": "hypogly", "text": "Acute hypoglycemia"}
                ],
                "actions": [
                    {"id": "ca_gluco", "text": "Administer IV calcium gluconate as prescribed to stabilize myocardium"},
                    {"id": "insulin_d50", "text": "Administer regular IV insulin with 50% dextrose (D50W)"},
                    {"id": "spirono", "text": "Administer oral spironolactone"},
                    {"id": "kcl_iv", "text": "Infuse potassium chloride 20 mEq IV piggyback"}
                ],
                "parameters": [
                    {"id": "ecg", "text": "Continuous cardiac telemetry (QRS width & T-wave height)"},
                    {"id": "glucose", "text": "Serial capillary blood glucose levels"},
                    {"id": "pupils", "text": "Hourly bilateral pupil size"},
                    {"id": "weight_weekly", "text": "Weekly home weight log"}
                ]
            },
            "answer_key_json": {
                "condition_id": "hyperk",
                "action_ids": ["ca_gluco", "insulin_d50"],
                "parameter_ids": ["ecg", "glucose"],
            },
            "rationale_json": {
                "en": {
                    "summary": "Severe hyperkalemia (K+ 6.8 mEq/L) with peaked T waves and widened QRS requires immediate myocardial stabilization (IV calcium gluconate) followed by shifting potassium intracellularly (IV regular insulin + dextrose). Monitor continuous telemetry for arrhythmia reversal and blood glucose for insulin-induced hypoglycemia.",
                    "option_rationales": {
                        "condition": "K+ 6.8 + missed dialysis + widened QRS/peaked T waves = acute severe hyperkalemia.",
                        "actions": "Calcium gluconate protects the heart within minutes (does not lower K+); regular insulin drives K+ into cells (with D50W to prevent hypoglycemia). Spironolactone and KCl worsen fatal hyperkalemia!",
                        "parameters": "Telemetry tracks lethal arrhythmia reversal; serial glucose detects delayed hypoglycemia after IV insulin."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Anchor the middle condition first (hyperkalemia).",
                        "Step 2: Pick emergency heart protection + acute K+ shift on the left.",
                        "Step 3: Pair each action with its monitoring parameter on the right (Calcium/K+ → ECG; Insulin → Blood glucose)."
                    ],
                    "archer_high_yield": "Hyperkalemia 1-2-3: 1) Calcium gluconate protects heart; 2) Insulin + D50W shifts K+; 3) Dialysis/binders remove K+."
                },
                "zh": {
                    "summary": "漏做血透后血钾飙升至 6.8 mEq/L 并伴 T 波高尖和 QRS 增宽，属危重急性高钾血症。急救先用静脉葡萄糖酸钙“护心”（稳定心肌膜电位），再用普通胰岛素 + D50W 将钾转移入细胞内；监测重点是持续心电监护和指尖血糖。",
                    "option_rationales": {
                        "condition": "漏透 + K+ 6.8 + T 波高尖/QRS 增宽 = 急性重度高钾血症。",
                        "actions": "葡萄糖酸钙数分钟内稳定心肌（不直接降钾）；普通胰岛素推动钾进细胞（配 D50W 防低血糖）。螺内酯是保钾药，氯化钾更是致命禁忌！",
                        "parameters": "持续心电监测看 QRS/T 波是否恢复；连续监测血糖防范胰岛素引发的低血糖。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：先锁死中间核心诊断（高钾血症）。",
                        "第 2 步：左侧挑两大急救动作（护心 + 转钾）。",
                        "第 3 步：右侧一一配对监测（高钾看心电、胰岛素看血糖）。"
                    ],
                    "archer_high_yield": "高钾急救三部曲：①葡萄糖酸钙护心 ②胰岛素+高糖转钾 ③排钾（血透/利尿/结合剂）。"
                }
            },
            "status": "published",
        },
        {
            "code": "Q-PA-002",
            "item_type": "trend",
            "scoring_rule": "plus_minus",
            "client_needs_code": "PA",
            "specialty": "Med-Surg",
            "cjmm_step": "analyze_cues",
            "tags_2026_json": ["clinical_trend"],
            "difficulty": 0.3,
            "max_score": 4,
            "stem_en": "Review the 4-hour post-operative Vital Signs Trend below for a client who underwent abdominal surgery. Which actions should the nurse take NOW? Select all that apply.",
            "ehr_tabs_json": [
                {
                    "tab_name": "Vital Signs Trend",
                    "content": (
                        "1200: BP 122/76 | HR 82  | RR 16 | SpO2 98% RA | Urine 45 mL/hr | Drain: 20 mL serosanguinous\n"
                        "1300: BP 114/70 | HR 94  | RR 18 | SpO2 97% RA | Urine 38 mL/hr | Drain: 45 mL sanguineous\n"
                        "1400: BP 102/62 | HR 108 | RR 22 | SpO2 94% RA | Urine 25 mL/hr | Drain: 90 mL bright red\n"
                        "1500: BP 88/54  | HR 126 | RR 26 | SpO2 91% RA | Urine 12 mL/hr | Drain: 140 mL bright red"
                    )
                }
            ],
            "content_json": {
                "sub_type": "sata",
                "options": [
                    {"id": "a", "text": "Notify the surgeon immediately with SBAR findings"},
                    {"id": "b", "text": "Place the client flat or in a modified Trendelenburg position (legs elevated) as tolerated"},
                    {"id": "c", "text": "Verify patency of IV access and prepare for isotonic fluid bolus and blood transfusion"},
                    {"id": "d", "text": "Reassess the surgical dressing and abdominal girth immediately"},
                    {"id": "e", "text": "Administer scheduled oral oxycodone and recheck vital signs in 4 hours"}
                ]
            },
            "answer_key_json": {"correct_ids": ["a", "b", "c", "d"]},
            "rationale_json": {
                "en": {
                    "summary": "The classic trend—falling BP, rising HR (tachycardia precedes severe hypotension), rising RR, plummeting urine output, and rapidly increasing bright red drain output—screams acute post-operative hemorrhage progressing into hypovolemic shock.",
                    "option_rationales": {
                        "a": "Correct: Rapid surgical escalation is essential for active post-op hemorrhage.",
                        "b": "Correct: Leg elevation/flat supine positioning supports venous return and cerebral perfusion.",
                        "c": "Correct: Patent large-bore IV access enables immediate volume resuscitation and blood products.",
                        "d": "Correct: Checking the dressing/girth detects occult intra-abdominal bleeding and dressing saturation.",
                        "e": "Incorrect: Giving opioids masks worsening symptoms and waiting 4 hours is fatal."
                    },
                    "kaplan_decision_tree": [
                        "Step 1: Read across time vertically! Look at direction of change (BP ↓, HR ↑, Urine ↓, Bright red drain ↑).",
                        "Step 2: Treat this as an active hemorrhage emergency—escalate, position, secure IV/blood, inspect site."
                    ],
                    "archer_high_yield": "Trend alert: HR ↑ + BP ↓ + Urine ↓ + Bright red drain ↑ = Hypovolemic/Hemorrhagic Shock! Never wait for next routine check."
                },
                "zh": {
                    "summary": "观察 4 小时连续趋势：血压持续下跌（122→88）、心率一路飙升（82→126）、呼吸加快、尿量锐减（45→12 mL/hr）且引流液鲜红量猛增（20→140 mL），是典型的术后急性大出血并发展为低血容量性休克！",
                    "option_rationales": {
                        "a": "正确：必须立刻用 SBAR 格式紧急汇报主刀医生。",
                        "b": "正确：去枕平卧或抬高下肢（改良 Trendelenburg 位）增加回心血量。",
                        "c": "正确：确认大口径静脉通路通畅，准备快速补液与输血。",
                        "d": "正确：立即检查切口敷料渗血和腹围变化，评估内出血。",
                        "e": "错误：口服止痛药并等 4 小时复查会延误抢救致命。"
                    },
                    "kaplan_decision_tree": [
                        "第 1 步：趋势题竖着看变化方向（血压↓、心率↑、尿量↓、鲜红引流↑）。",
                        "第 2 步：锁定术后出血休克，立刻汇报 + 扩容体位 + 保通路 + 查伤口。"
                    ],
                    "archer_high_yield": "休克趋势黄金公式：心率↑最早出现，随后血压↓、尿量↓、鲜血↑。立即行动绝不等待！"
                }
            },
            "status": "published",
        },
    ]


def seed_demo_if_empty(db: Session) -> None:
    """仅当数据库为空时写入默认体验账号与 18 道原创示范题（幂等安全）。"""
    # 1. 默认账号
    teacher = db.scalar(select(User).where(User.username == "teacher"))
    if not teacher:
        teacher = User(
            username="teacher",
            display_name="王老师",
            role="teacher",
            cohort="教研管理组",
            password_hash=hash_password("teacher123"),
            is_active=True,
        )
        db.add(teacher)
        db.flush()

    student = db.scalar(select(User).where(User.username == "student"))
    if not student:
        student = User(
            username="student",
            display_name="林同学",
            role="student",
            cohort="2026春季冲刺班",
            password_hash=hash_password("student123"),
            is_active=True,
        )
        db.add(student)
        db.flush()

    # 2. 如果已有题目则不重复播种
    q_count = db.scalar(select(func.count(Question.id))) or 0
    if q_count > 0:
        db.commit()
        return

    case_data = _make_sepsis_case_data()
    case_obj = CaseStudy(
        code=case_data["code"],
        title=case_data["title"],
        client_needs_code=case_data["client_needs_code"],
        specialty=case_data["specialty"],
        scenario_summary=case_data["scenario_summary"],
        progressive_ehr_json=case_data["progressive_ehr_json"],
        status=case_data["status"],
        created_by=teacher.id,
    )
    db.add(case_obj)
    db.flush()

    for qd in _build_demo_questions():
        case_id = case_obj.id if qd.get("case_study_code") == case_obj.code else None
        db.add(
            Question(
                code=qd["code"],
                case_study_id=case_id,
                case_step=qd.get("case_step"),
                item_type=qd["item_type"],
                scoring_rule=qd["scoring_rule"],
                client_needs_code=qd["client_needs_code"],
                specialty=qd["specialty"],
                cjmm_step=qd.get("cjmm_step"),
                tags_2026_json=qd.get("tags_2026_json", []),
                difficulty=qd.get("difficulty", 0.0),
                max_score=qd.get("max_score", 1),
                stem_en=qd["stem_en"],
                ehr_tabs_json=qd.get("ehr_tabs_json", []),
                content_json=qd["content_json"],
                answer_key_json=qd["answer_key_json"],
                rationale_json=qd["rationale_json"],
                source_style="hybrid_uworld_kaplan_archer",
                status=qd.get("status", "published"),
                created_by=teacher.id,
            )
        )
    db.commit()
