export interface User {
  id: number;
  username: string;
  display_name: string;
  role: 'teacher' | 'student';
  cohort: string;
  is_active: boolean;
  created_at: string;
}

export interface BlueprintCategory {
  code: string;
  group_en: string;
  group_zh: string;
  name_en: string;
  name_zh: string;
  min_pct: number;
  max_pct: number;
  target_weight: number;
  update_note_zh: string;
}

export interface BlueprintMeta {
  effective_period: string;
  client_needs: BlueprintCategory[];
  updates_2026: { code: string; name_en: string; name_zh: string }[];
  cjmm_steps: { code: string; step: number; name_en: string; name_zh: string }[];
  item_types: { code: string; name_en: string; name_zh: string }[];
  scoring_rules: { code: string; name_en: string; name_zh: string }[];
}

export interface RationaleLangBlock {
  summary?: string;
  option_rationales?: Record<string, string>;
  clinical_decision_steps?: string[];
  educational_objective?: string;
}

export interface BilingualRationale {
  en?: RationaleLangBlock;
  zh?: RationaleLangBlock;
}

export interface QuestionMediaItem {
  url: string;
  caption?: string;
  alt?: string;
}

export interface EhrTab {
  tab_name: string;
  content: string;
  entries?: { step: number; content: string }[];
}

export interface ExamItemPayload {
  exam_item_id: number;
  sequence_num: number;
  question_id: number;
  code: string;
  item_type: string;
  scoring_rule: string;
  client_needs_code: string;
  specialty: string;
  cjmm_step: string | null;
  max_score: number;
  case_study_id: number | null;
  case_study_title: string | null;
  case_step: number | null;
  stem_en: string;
  ehr_tabs: EhrTab[];
  content: Record<string, any>;
  tags_2026: string[];
  mode: 'tutor' | 'readiness' | 'cat';
}

export interface ExamCurrentResponse {
  status: 'in_progress' | 'completed';
  session_id: number;
  mode?: 'tutor' | 'readiness' | 'cat';
  answered_count?: number;
  target_count?: number | null;
  time_limit_seconds?: number;
  elapsed_seconds?: number;
  remaining_seconds?: number;
  item: ExamItemPayload | null;
}

export interface AnswerFeedback {
  earned_score: number;
  max_score: number;
  is_fully_correct: boolean;
  scoring_rule: string;
  breakdown: Record<string, any>;
  answer_key: Record<string, any>;
  rationale: BilingualRationale;
  theta_after: number;
}

export interface ExamAnswerResponse {
  session_completed: boolean;
  stop_reason: string | null;
  answered_count: number;
  elapsed_seconds: number;
  feedback?: AnswerFeedback;
}

export interface ExamSessionSummary {
  id: number;
  user_id: number;
  mode: 'tutor' | 'readiness' | 'cat';
  status: 'in_progress' | 'completed';
  total_answered: number;
  scored_answered: number;
  current_theta: number;
  current_se: number;
  passing_probability?: number;
  passing_result: string;
  readiness_level: string;
  stop_reason: string | null;
  time_limit_seconds: number;
  elapsed_seconds: number;
  started_at: string;
  completed_at: string | null;
  target_count: number | null;
  fully_correct_count?: number | null;
}

export interface ExamReport {
  session: {
    id: number;
    user_id: number;
    mode: string;
    status: string;
    total_answered: number;
    scored_answered: number;
    current_theta: number;
    current_se: number;
    passing_probability?: number;
    passing_result: string;
    readiness_level: string;
    readiness_label_zh: string;
    likelihood_level?: string;
    likelihood_label_zh?: string;
    fully_correct_count?: number;
    item_count?: number;
    stop_reason: string | null;
    stop_reason_zh: string;
    elapsed_seconds: number;
    avg_time_seconds: number;
    total_earned: number;
    total_possible: number;
    accuracy: number;
    started_at: string;
    completed_at: string | null;
  };
  ability_curve: {
    sequence_num: number;
    theta: number;
    se: number;
    ci_low: number;
    ci_high: number;
    passing_line: number;
    is_fully_correct: boolean;
    client_needs_code: string;
  }[];
  client_needs_breakdown: {
    code: string;
    name_en: string;
    name_zh: string;
    target_range: string;
    item_count: number;
    earned_score: number;
    max_score: number;
    accuracy: number;
    rating_en: string;
    rating_zh: string;
  }[];
  cjmm_breakdown: {
    code: string;
    step: number;
    name_en: string;
    name_zh: string;
    item_count: number;
    earned_score: number;
    max_score: number;
    accuracy: number;
    rating_en: string;
    rating_zh: string;
  }[];
  items: {
    sequence_num: number;
    question_id: number;
    code: string;
    item_type: string;
    item_type_zh: string;
    scoring_rule: string;
    client_needs_code: string;
    specialty: string;
    cjmm_step: string | null;
    tags_2026: string[];
    is_pretest: boolean;
    stem_en: string;
    ehr_tabs: EhrTab[];
    content: Record<string, any>;
    response: Record<string, any> | null;
    answer_key: Record<string, any>;
    rationale: BilingualRationale;
    earned_score: number;
    max_score: number;
    is_fully_correct: boolean;
    time_spent_seconds: number;
    is_slow: boolean;
  }[];
}

export interface StudentOverview {
  total_questions_answered: number;
  total_sessions_completed: number;
  overall_accuracy: number;
  latest_theta: number;
  latest_readiness: string;
  latest_readiness_zh: string;
  practice_bank_total?: number;
  cat_bank_total?: number;
  practice_unique_answered?: number;
  practice_total_answered?: number;
  practice_fully_correct_count?: number;
  practice_coverage_rate?: number;
  practice_accuracy?: number;
  cat_completed_count?: number;
  avg_cat_pass_probability?: number | null;
  avg_cat_likelihood?: string;
  avg_cat_likelihood_zh?: string;
  vocabulary_count?: number;
  unmastered_vocabulary?: number;
  unmastered_mistakes: number;
  total_mistakes?: number;
  mastered_mistakes?: number;
  bookmark_count?: number;
  published_question_count: number;
  published_case_study_count?: number;
  available_specialties?: string[];
  client_needs_mastery: {
    code: string;
    name_en: string;
    name_zh: string;
    target_range: string;
    answered_count: number;
    accuracy: number;
    rating_zh: string;
    rating_en: string;
  }[];
}

export interface MistakeItem {
  id: number;
  question_id: number;
  code: string;
  client_needs_code: string;
  client_needs_zh: string;
  specialty: string;
  item_type: string;
  item_type_zh: string;
  stem_preview: string;
  wrong_count: number;
  last_earned_score: number;
  max_score: number;
  is_mastered: boolean;
  last_wrong_at: string;
}

export interface BookmarkItem {
  id: number;
  question_id: number;
  code: string;
  client_needs_code: string;
  client_needs_zh: string;
  specialty: string;
  item_type: string;
  item_type_zh: string;
  stem_preview: string;
  created_at: string;
}

export interface StudyQuestionDetail {
  question_id: number;
  code: string;
  item_type: string;
  item_type_zh: string;
  scoring_rule: string;
  client_needs_code: string;
  client_needs_zh: string;
  specialty: string;
  cjmm_step: string | null;
  max_score: number;
  stem_en: string;
  ehr_tabs: EhrTab[];
  content: Record<string, any>;
  answer_key: Record<string, any> | null;
  rationale: BilingualRationale | null;
  last_response: Record<string, any> | null;
  last_earned_score: number | null;
  wrong_count: number;
  is_mastered: boolean | null;
  is_bookmarked: boolean;
  locked_in_active_exam: boolean;
}

export interface VocabularyItem {
  id: number;
  word: string;
  word_key: string;
  phonetic: string;
  zh_meaning: string;
  en_definition: string;
  is_mastered: boolean;
  created_at: string;
}

export interface TeacherQuestion {
  id: number;
  code: string;
  case_study_id: number | null;
  case_step: number | null;
  item_type: string;
  scoring_rule: string;
  client_needs_code: string;
  specialty: string;
  cjmm_step: string | null;
  tags_2026_json: string[];
  difficulty: number;
  max_score: number;
  stem_en: string;
  ehr_tabs_json: EhrTab[];
  content_json: Record<string, any>;
  answer_key_json: Record<string, any>;
  rationale_json: BilingualRationale;
  source_style: string;
  bank_pool?: 'practice' | 'cat';
  status: 'draft' | 'review' | 'published';
  created_at: string;
  updated_at: string;
}

export interface TeacherOverview {
  student_count: number;
  question_total: number;
  practice_question_count?: number;
  cat_question_count?: number;
  case_study_total?: number;
  question_status_counts: Record<string, number>;
  completed_session_count: number;
  eval_session_count?: number;
  class_pass_rate: number;
  client_needs_coverage: {
    code: string;
    name_en: string;
    name_zh: string;
    target_weight: number;
    target_range: string;
    total_questions: number;
    published_questions: number;
    class_accuracy: number | null;
    class_attempts: number;
  }[];
  cjmm_class_breakdown?: {
    code: string;
    step: number;
    name_en: string;
    name_zh: string;
    class_accuracy: number | null;
    class_attempts: number;
  }[];
  weakest_client_needs?: {
    code: string;
    name_zh: string;
    class_accuracy: number | null;
    class_attempts: number;
  }[];
  weakest_cjmm?: {
    code: string;
    step: number;
    name_zh: string;
    class_accuracy: number | null;
    class_attempts: number;
  }[];
  cohort_comparison?: {
    cohort: string;
    student_count: number;
    completed_sessions: number;
    pass_rate: number | null;
    avg_accuracy: number | null;
    avg_theta: number | null;
  }[];
  item_type_counts: Record<string, number>;
  students: {
    id: number;
    username: string;
    display_name: string;
    cohort: string;
    is_active: boolean;
    completed_sessions: number;
    overall_accuracy: number;
    latest_theta: number | null;
    latest_passing_result: string;
    latest_readiness_zh: string;
  }[];
}
