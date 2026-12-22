import React, { useState } from 'react';
import { Languages, GitBranch, Zap, CheckCircle2, XCircle, BookText } from 'lucide-react';
import type { BilingualRationale } from '../types';

interface RationalePanelProps {
  rationale: BilingualRationale;
  earnedScore?: number;
  maxScore?: number;
  isFullyCorrect?: boolean;
  scoringRule?: string;
  defaultLang?: 'en' | 'zh';
}

const RULE_LABEL: Record<string, string> = {
  dichotomous: '0/1 记分制',
  plus_minus: '+/- 加减分制（最低 0 分）',
  zero_one_partial: '0/1 部分给分制（不倒扣）',
  rationale_dyad_triad: '关联给分制（Dyad/Triad）',
};

export const RationalePanel: React.FC<RationalePanelProps> = ({
  rationale,
  earnedScore,
  maxScore,
  isFullyCorrect,
  scoringRule,
  defaultLang = 'en',
}) => {
  const [lang, setLang] = useState<'en' | 'zh'>(defaultLang);
  const block = (lang === 'zh' ? rationale?.zh : rationale?.en) || rationale?.en || rationale?.zh || {};

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* 头部：得分徽章 + 中英文解析一键开关 */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {typeof earnedScore === 'number' && typeof maxScore === 'number' && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold ${
                isFullyCorrect
                  ? 'bg-emerald-100 text-emerald-800'
                  : earnedScore > 0
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rose-100 text-rose-800'
              }`}
            >
              {isFullyCorrect ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              得分：{earnedScore} / {maxScore}
            </span>
          )}
          {scoringRule && (
            <span className="text-xs text-slate-600 bg-slate-200/70 px-2.5 py-1 rounded">
              {RULE_LABEL[scoringRule] || scoringRule}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setLang((prev) => (prev === 'en' ? 'zh' : 'en'))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-[#005A9C] text-white hover:bg-[#00477d] transition cursor-pointer"
        >
          <Languages className="w-4 h-4" />
          {lang === 'en' ? '切换中文解析' : 'Switch to English Rationale'}
        </button>
      </div>

      <div className="p-5 space-y-5 text-sm leading-relaxed text-slate-800">
        {/* UWorld 风格：总体解析与逐项解析 */}
        {block.summary && (
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-[#005A9C] mb-1.5">
              <BookText className="w-4 h-4" />
              {lang === 'zh' ? '深度解析（UWorld 风格）' : 'Clinical Rationale (UWorld Style)'}
            </div>
            <p className="text-slate-700 bg-blue-50/60 border border-blue-100 rounded-lg p-3.5">
              {block.summary}
            </p>
          </div>
        )}

        {block.option_rationales && Object.keys(block.option_rationales).length > 0 && (
          <div>
            <div className="font-semibold text-slate-700 mb-2">
              {lang === 'zh' ? '逐项拆解' : 'Option-by-Option Breakdown'}
            </div>
            <div className="space-y-2">
              {Object.entries(block.option_rationales).map(([key, val]) => (
                <div key={key} className="flex gap-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <span className="shrink-0 font-mono text-xs font-semibold px-2 py-0.5 h-fit rounded bg-slate-200 text-slate-700 uppercase">
                    {key}
                  </span>
                  <span className="text-slate-700">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Kaplan 风格：决策树步骤 */}
        {block.kaplan_decision_tree && block.kaplan_decision_tree.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-indigo-700 mb-2">
              <GitBranch className="w-4 h-4" />
              {lang === 'zh' ? '解题决策树（Kaplan 风格）' : 'Decision Tree Strategy (Kaplan Style)'}
            </div>
            <ul className="space-y-1.5 bg-indigo-50/60 border border-indigo-100 rounded-lg p-3.5">
              {block.kaplan_decision_tree.map((step, idx) => (
                <li key={idx} className="text-slate-700">
                  • {step}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Archer 风格：一句话高频速记 */}
        {block.archer_high_yield && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200">
            <Zap className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-amber-900 mb-0.5">
                {lang === 'zh' ? '高频速记（Archer High-Yield）' : 'High-Yield Takeaway (Archer Style)'}
              </div>
              <p className="text-amber-900/90">{block.archer_high_yield}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
