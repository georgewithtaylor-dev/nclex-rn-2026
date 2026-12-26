import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { BlueprintMeta, TeacherQuestion } from '../types';

interface QuestionEditorModalProps {
  open: boolean;
  initialQuestion: TeacherQuestion | null;
  blueprint: BlueprintMeta | null;
  onClose: () => void;
  onSaved: () => void;
}

const DEFAULT_CONTENT = JSON.stringify(
  {
    options: [
      { id: 'a', text: 'Option A' },
      { id: 'b', text: 'Option B' },
      { id: 'c', text: 'Option C' },
      { id: 'd', text: 'Option D' },
    ],
  },
  null,
  2
);

const DEFAULT_ANSWER = JSON.stringify({ correct_id: 'a' }, null, 2);

const DEFAULT_RATIONALE = JSON.stringify(
  {
    en: {
      summary: 'Explain the clinical reasoning clearly.',
      option_rationales: { a: 'Correct: ...', b: 'Incorrect: ...' },
      clinical_decision_steps: ['Step 1: ...', 'Step 2: ...'],
      educational_objective: 'One-sentence key takeaway summarizing the core concept.',
    },
    zh: {
      summary: '用中文说明临床推理过程。',
      option_rationales: { a: '正确：...', b: '错误：...' },
      clinical_decision_steps: ['第 1 步：...', '第 2 步：...'],
      educational_objective: '一句话知识点总结。',
    },
  },
  null,
  2
);

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  open,
  initialQuestion,
  blueprint,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(initialQuestion);
  const [code, setCode] = useState('');
  const [clientNeeds, setClientNeeds] = useState('MOC');
  const [specialty, setSpecialty] = useState('Med-Surg');
  const [itemType, setItemType] = useState('single_choice');
  const [scoringRule, setScoringRule] = useState('dichotomous');
  const [cjmmStep, setCjmmStep] = useState('');
  const [difficulty, setDifficulty] = useState('0.0');
  const [maxScore, setMaxScore] = useState('1');
  const [bankPool, setBankPool] = useState<'practice' | 'cat'>('practice');
  const [status, setStatus] = useState<'draft' | 'review' | 'published'>('draft');
  const [tagsText, setTagsText] = useState('');
  const [stemEn, setStemEn] = useState('');
  const [ehrJson, setEhrJson] = useState('[]');
  const [contentJson, setContentJson] = useState(DEFAULT_CONTENT);
  const [answerJson, setAnswerJson] = useState(DEFAULT_ANSWER);
  const [rationaleJson, setRationaleJson] = useState(DEFAULT_RATIONALE);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialQuestion) {
      setCode(initialQuestion.code);
      setClientNeeds(initialQuestion.client_needs_code);
      setSpecialty(initialQuestion.specialty);
      setItemType(initialQuestion.item_type);
      setScoringRule(initialQuestion.scoring_rule);
      setCjmmStep(initialQuestion.cjmm_step || '');
      setDifficulty(String(initialQuestion.difficulty));
      setMaxScore(String(initialQuestion.max_score));
      setBankPool(initialQuestion.bank_pool === 'cat' ? 'cat' : 'practice');
      setStatus(initialQuestion.status);
      setTagsText((initialQuestion.tags_2026_json || []).join(', '));
      setStemEn(initialQuestion.stem_en);
      setEhrJson(JSON.stringify(initialQuestion.ehr_tabs_json || [], null, 2));
      setContentJson(JSON.stringify(initialQuestion.content_json || {}, null, 2));
      setAnswerJson(JSON.stringify(initialQuestion.answer_key_json || {}, null, 2));
      setRationaleJson(JSON.stringify(initialQuestion.rationale_json || {}, null, 2));
    } else {
      setCode(`Q-CUSTOM-${Date.now().toString().slice(-4)}`);
      setClientNeeds('MOC');
      setSpecialty('Med-Surg');
      setItemType('single_choice');
      setScoringRule('dichotomous');
      setCjmmStep('take_actions');
      setDifficulty('0.0');
      setMaxScore('1');
      setBankPool('practice');
      setStatus('draft');
      setTagsText('');
      setStemEn('');
      setEhrJson('[]');
      setContentJson(DEFAULT_CONTENT);
      setAnswerJson(DEFAULT_ANSWER);
      setRationaleJson(DEFAULT_RATIONALE);
    }
  }, [open, initialQuestion]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    let parsedEhr: any;
    let parsedContent: any;
    let parsedAnswer: any;
    let parsedRationale: any;
    try {
      parsedEhr = JSON.parse(ehrJson);
      parsedContent = JSON.parse(contentJson);
      parsedAnswer = JSON.parse(answerJson);
      parsedRationale = JSON.parse(rationaleJson);
    } catch (err: any) {
      setError(`JSON 格式有误：${err.message}`);
      return;
    }

    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      item_type: itemType,
      scoring_rule: scoringRule,
      client_needs_code: clientNeeds,
      specialty: specialty.trim() || 'Med-Surg',
      cjmm_step: cjmmStep || null,
      tags_2026_json: tags,
      difficulty: Number(difficulty),
      max_score: Number(maxScore),
      stem_en: stemEn.trim(),
      ehr_tabs_json: parsedEhr,
      content_json: parsedContent,
      answer_key_json: parsedAnswer,
      rationale_json: parsedRationale,
      bank_pool: bankPool,
      status,
    };

    setSaving(true);
    try {
      if (isEdit && initialQuestion) {
        await apiRequest(`/api/questions/${initialQuestion.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/questions', {
          method: 'POST',
          body: JSON.stringify({ code: code.trim(), ...payload }),
        });
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || '保存题目失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h3 className="text-lg font-bold text-slate-900">
            {isEdit ? `编辑题目：${initialQuestion?.code}` : '新建原创题目'}
          </h3>
          <button type="button" onClick={onClose} className="cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div>
            <label className="text-xs text-slate-600">题目编号 *</label>
            <input
              required
              disabled={isEdit}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="text-xs text-slate-600">2026 大纲子类 *</label>
            <select
              value={clientNeeds}
              onChange={(e) => setClientNeeds(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              {blueprint?.client_needs.map((c) => (
                <option key={c.code} value={c.code}>{c.name_zh} ({c.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-600">专科</label>
            <input
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            />
          </div>

          <div>
            <label className="text-xs text-slate-600">题型 *</label>
            <select
              value={itemType}
              onChange={(e) => setItemType(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              {blueprint?.item_types.map((t) => (
                <option key={t.code} value={t.code}>{t.name_zh} ({t.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-600">评分规则 *</label>
            <select
              value={scoringRule}
              onChange={(e) => setScoringRule(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              {blueprint?.scoring_rules.map((r) => (
                <option key={r.code} value={r.code}>{r.name_zh} ({r.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-600">CJMM 步骤</label>
            <select
              value={cjmmStep}
              onChange={(e) => setCjmmStep(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              <option value="">无 / 通用</option>
              {blueprint?.cjmm_steps.map((s) => (
                <option key={s.code} value={s.code}>Step {s.step} · {s.name_zh}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-600">IRT 难度 (-3.0 ~ 3.0)</label>
            <input
              type="number"
              step="0.1"
              min="-3"
              max="3"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-slate-600">满分</label>
            <input
              type="number"
              min="1"
              max="20"
              value={maxScore}
              onChange={(e) => setMaxScore(e.target.value)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-slate-600">所属题库池</label>
            <select
              value={bankPool}
              onChange={(e) => setBankPool(e.target.value as 'practice' | 'cat')}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              <option value="practice">日常练习题库 (practice)</option>
              <option value="cat">CAT 模考题库 (cat)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-600">发布状态</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              <option value="draft">草稿 (draft)</option>
              <option value="review">审核中 (review)</option>
              <option value="published">已发布 (published)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-600">2026 专项标签（英文代码，逗号分隔）</label>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="例如：unbiased_care, infection_prevention"
              className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-600">英文题干（100% 英文）*</label>
          <textarea
            required
            rows={3}
            value={stemEn}
            onChange={(e) => setStemEn(e.target.value)}
            className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-600">电子病历 ehr_tabs_json</label>
            <textarea
              rows={5}
              value={ehrJson}
              onChange={(e) => setEhrJson(e.target.value)}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-xs text-slate-600">选项/题面 content_json *</label>
            <textarea
              rows={5}
              value={contentJson}
              onChange={(e) => setContentJson(e.target.value)}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-xs text-slate-600">标准答案 answer_key_json *</label>
            <textarea
              rows={6}
              value={answerJson}
              onChange={(e) => setAnswerJson(e.target.value)}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
          <div>
            <label className="text-xs text-slate-600">双语深度解析 rationale_json *</label>
            <textarea
              rows={6}
              value={rationaleJson}
              onChange={(e) => setRationaleJson(e.target.value)}
              className="w-full mt-1 p-2.5 rounded-lg border border-slate-300 font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-sm cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? '保存中...' : isEdit ? '保存修改' : '创建题目'}
          </button>
        </div>
      </form>
    </div>
  );
};
