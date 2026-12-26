import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookText,
  CheckCircle2,
  GitFork,
  Languages,
  Lightbulb,
  Target,
  XCircle,
} from 'lucide-react';
import type { BilingualRationale } from '../types';
import { buildStructuredRationale } from '../utils/rationaleBuilder';
import { NursingTimeText } from './NursingTimeText';

interface RationalePanelProps {
  rationale: BilingualRationale;
  earnedScore?: number;
  maxScore?: number;
  isFullyCorrect?: boolean;
  scoringRule?: string;
  defaultLang?: 'en' | 'zh';
  itemType?: string;
  content?: Record<string, any> | null;
  answerKey?: Record<string, any> | null;
  userResponse?: Record<string, any> | null;
  clientNeedsCode?: string;
  specialty?: string;
  cjmmStep?: string | null;
}

const RULE_LABEL: Record<string, string> = {
  dichotomous: '0/1',
  plus_minus: '+/-',
  zero_one_partial: '0/1 Partial',
  rationale_dyad_triad: 'Rationale',
};

const BOWTIE_TONES = {
  blue: {
    box: 'border-blue-200 bg-blue-50/40',
    head: 'text-[#005A9C]',
    active: 'bg-blue-600 text-white border-blue-600',
  },
  amber: {
    box: 'border-amber-300 bg-amber-50/40',
    head: 'text-amber-900',
    active: 'bg-amber-600 text-white border-amber-600',
  },
  emerald: {
    box: 'border-emerald-200 bg-emerald-50/40',
    head: 'text-emerald-900',
    active: 'bg-emerald-600 text-white border-emerald-600',
  },
};

export const RationalePanel: React.FC<RationalePanelProps> = ({
  rationale,
  earnedScore,
  maxScore,
  isFullyCorrect,
  scoringRule,
  defaultLang = 'en',
  itemType,
  content,
  answerKey,
  userResponse,
  clientNeedsCode,
  specialty,
  cjmmStep,
}) => {
  const [lang, setLang] = useState<'en' | 'zh'>(defaultLang);

  useEffect(() => {
    setLang(defaultLang);
  }, [defaultLang]);

  const block = useMemo(
    () => (lang === 'zh' ? rationale?.zh : rationale?.en) || rationale?.en || rationale?.zh || {},
    [lang, rationale]
  );

  const structured = useMemo(
    () =>
      buildStructuredRationale({
        block,
        lang,
        itemType,
        content,
        answerKey,
        userResponse,
        clientNeedsCode,
        specialty,
        cjmmStep,
      }),
    [block, lang, itemType, content, answerKey, userResponse, clientNeedsCode, specialty, cjmmStep]
  );

  const isZh = lang === 'zh';

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* 头部：得分徽章 + 考纲标签 + 中英文解析一键开关 */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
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
              {isZh ? `得分：${earnedScore} / ${maxScore}` : `Score: ${earnedScore} / ${maxScore}`}
            </span>
          )}
          {scoringRule && (
            <span className="text-xs text-slate-600 bg-slate-200/70 px-2.5 py-1 rounded">
              {RULE_LABEL[scoringRule] || scoringRule}
            </span>
          )}
          {specialty && (
            <span className="text-xs font-medium text-[#005A9C] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
              {specialty}
            </span>
          )}
          {clientNeedsCode && (
            <span className="text-xs font-mono text-slate-700 bg-slate-200/60 px-2 py-0.5 rounded">
              {clientNeedsCode}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setLang((prev) => (prev === 'en' ? 'zh' : 'en'))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-[#005A9C] text-white hover:bg-[#00477d] transition cursor-pointer"
        >
          <Languages className="w-4 h-4" />
          {isZh ? 'Switch to English Rationale' : '切换中文解析'}
        </button>
      </div>

      <div className="p-5 space-y-6 text-sm leading-relaxed text-slate-800">
        {/* 1. 临床核心解析 + 特殊题型答案总览 */}
        {(structured.summary ||
          structured.clozePreview ||
          structured.bowtieColumns ||
          structured.calculationOverview) && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-[#005A9C]">
              <BookText className="w-4 h-4" />
              {isZh ? '临床解析' : 'Clinical Explanation'}
            </div>

            {structured.summary && (
              <div className="text-slate-800 bg-blue-50/70 border border-blue-100 border-l-4 border-l-[#005A9C] rounded-lg p-3.5 leading-relaxed">
                <NursingTimeText text={structured.summary} />
              </div>
            )}

            {/* 完形填空完整正确答案句预览 */}
            {structured.clozePreview && structured.clozePreview.length > 0 && (
              <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-slate-900 leading-loose">
                <div className="text-xs font-bold text-emerald-800 mb-1.5">
                  {isZh ? '完整正确句' : 'Completed Correct Statement'}
                </div>
                {structured.clozePreview.map((seg, i) =>
                  seg.isBlank ? (
                    <span
                      key={i}
                      className="inline-block mx-1 px-2 py-0.5 rounded-md bg-emerald-600 text-white font-semibold text-xs sm:text-sm leading-snug"
                    >
                      {seg.text}
                    </span>
                  ) : (
                    <React.Fragment key={i}>{seg.text}</React.Fragment>
                  )
                )}
              </div>
            )}

            {/* 蝴蝶结三栏对照 */}
            {structured.bowtieColumns && structured.bowtieColumns.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {structured.bowtieColumns.map((col, cIdx) => {
                  const tone = BOWTIE_TONES[col.tone];
                  return (
                    <div key={cIdx} className={`rounded-xl border p-3 space-y-2 ${tone.box}`}>
                      <div className={`text-xs font-bold uppercase ${tone.head}`}>
                        {isZh ? col.titleZh : col.titleEn}
                      </div>
                      <div className="space-y-1.5">
                        {col.options.map((opt) => (
                          <div
                            key={opt.id}
                            className={`flex items-start gap-1.5 text-xs p-2 rounded-lg border ${
                              opt.isCorrect
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                : opt.userSelected
                                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                                  : 'bg-white/80 border-slate-200 text-slate-500'
                            }`}
                          >
                            {opt.isCorrect ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle
                                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                  opt.userSelected ? 'text-rose-600' : 'text-slate-300'
                                }`}
                              />
                            )}
                            <span className="flex-1">{opt.text}</span>
                            {opt.userSelected && (
                              <span
                                className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  opt.isCorrect
                                    ? 'bg-emerald-200 text-emerald-900'
                                    : 'bg-rose-200 text-rose-900'
                                }`}
                              >
                                {isZh ? '已选' : 'Picked'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 计算题标准答案对照 */}
            {structured.calculationOverview && (
              <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">{isZh ? '标准答案' : 'Correct Answer'}</div>
                  <div className="text-lg font-extrabold text-emerald-700 font-mono">
                    {structured.calculationOverview.correctValue}{' '}
                    {structured.calculationOverview.unit}
                  </div>
                  {typeof structured.calculationOverview.tolerance === 'number' &&
                    structured.calculationOverview.tolerance > 0 && (
                      <div className="text-[11px] text-slate-500">
                        {isZh ? '允许误差' : 'Tolerance'}: ±{structured.calculationOverview.tolerance}
                      </div>
                    )}
                </div>
                {structured.calculationOverview.userValue !== undefined && (
                  <div className="border-l border-slate-300 pl-4">
                    <div className="text-xs text-slate-500">{isZh ? '你的作答' : 'Your Answer'}</div>
                    <div
                      className={`text-lg font-bold font-mono ${
                        structured.calculationOverview.isCorrect
                          ? 'text-emerald-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {structured.calculationOverview.userValue}{' '}
                      {structured.calculationOverview.unit}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. 全选项逐项深度分析 */}
        {structured.optionCards.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-900">
                {isZh ? '全选项逐项分析' : 'Option-by-Option Analysis'}
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold">
                {structured.correctCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {structured.correctCount} {isZh ? '正确' : 'Correct'}
                  </span>
                )}
                {structured.incorrectCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                    <XCircle className="w-3.5 h-3.5" />
                    {structured.incorrectCount} {isZh ? '错误/干扰' : 'Incorrect'}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {structured.optionCards.map((card) => {
                const isCorrect = card.status === 'correct';
                const isIncorrect = card.status === 'incorrect';
                const cardCls = isCorrect
                  ? 'border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50/40'
                  : isIncorrect
                    ? 'border-rose-200 border-l-4 border-l-rose-400 bg-rose-50/35'
                    : 'border-slate-200 border-l-4 border-l-slate-400 bg-slate-50/70';

                const badgeCls = isCorrect
                  ? 'bg-emerald-600 text-white'
                  : isIncorrect
                    ? 'bg-rose-500 text-white'
                    : 'bg-slate-600 text-white';

                return (
                  <div key={card.key} className={`p-3 rounded-lg border space-y-1.5 ${cardCls}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold ${badgeCls}`}
                        >
                          {isCorrect && <CheckCircle2 className="w-3 h-3" />}
                          {isIncorrect && <XCircle className="w-3 h-3" />}
                          {card.badge}
                        </span>
                        <span className="font-semibold text-slate-900 break-words">
                          <NursingTimeText text={card.optionText} />
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-[11px] font-semibold">
                        {card.userSelected === true && isCorrect && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                            {isZh ? '你的选择 · 正确' : 'Your Answer · Right'}
                          </span>
                        )}
                        {card.userSelected === true && isIncorrect && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-200 text-rose-900">
                            {isZh ? '你的选择 · 误选' : 'Your Answer · Wrong'}
                          </span>
                        )}
                        {card.userSelected === false && isCorrect && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900">
                            {isZh ? '漏选' : 'Missed'}
                          </span>
                        )}
                        {card.userMatched !== undefined && card.userSelected === undefined && (
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              card.userMatched
                                ? 'bg-emerald-200 text-emerald-900'
                                : 'bg-rose-200 text-rose-900'
                            }`}
                          >
                            {card.userMatched
                              ? isZh
                                ? '答对'
                                : 'Matched'
                              : isZh
                                ? '答错'
                                : 'Incorrect'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 矩阵题 / 完形题 / 排序题的标准答案与学员选择 */}
                    {(card.correctLabel || card.userLabel) && (
                      <div className="flex flex-wrap gap-2 text-xs pl-1">
                        {card.correctLabel && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-medium">
                            {isZh ? '正确答案' : 'Correct'}: {card.correctLabel}
                          </span>
                        )}
                        {card.userLabel && (
                          <span
                            className={`px-2 py-0.5 rounded font-medium ${
                              card.userMatched
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-rose-100 text-rose-900'
                            }`}
                          >
                            {card.userLabel.includes('：') || card.userLabel.includes(':')
                              ? card.userLabel
                              : `${isZh ? '你的选择' : 'Your Answer'}: ${card.userLabel}`}
                          </span>
                        )}
                      </div>
                    )}

                    {/* 解释原因 */}
                    {card.explanation && (
                      <p className="text-slate-700 leading-relaxed pl-1">
                        <NursingTimeText text={card.explanation} />
                      </p>
                    )}

                    {/* 完形题的其余干扰项 */}
                    {card.distractors && card.distractors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 pl-1 text-xs">
                        <span className="text-slate-500">
                          {isZh ? '干扰项：' : 'Distractors:'}
                        </span>
                        {card.distractors.map((d, dIdx) => (
                          <span
                            key={dIdx}
                            className={`px-2 py-0.5 rounded border ${
                              d.selected
                                ? 'bg-rose-100 border-rose-300 text-rose-900 font-semibold line-through'
                                : 'bg-white border-slate-200 text-slate-500'
                            }`}
                          >
                            ✗ {d.text}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. 可视化临床推理思维导图 */}
        {(structured.mindMap.reasoningSteps.length > 0 ||
          structured.mindMap.correctAnchors.length > 0) && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-indigo-800">
              <GitFork className="w-4 h-4" />
              {isZh ? '临床推理思维导图' : 'Clinical Reasoning Mind Map'}
            </div>

            <div className="rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/60 to-white p-4 space-y-4">
              {/* 中心节点 */}
              <div className="flex flex-col items-center">
                <div className="inline-flex flex-col items-center text-center px-5 py-2.5 rounded-xl bg-[#005A9C] text-white shadow-sm max-w-md">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Target className="w-4 h-4 shrink-0" />
                    <span>{structured.mindMap.centerTitle}</span>
                  </div>
                  {structured.mindMap.cjmmLabel && (
                    <span className="text-[11px] text-blue-100 mt-0.5">
                      {structured.mindMap.cjmmLabel}
                    </span>
                  )}
                </div>
                <div className="w-0.5 h-4 bg-indigo-300" />
              </div>

              {/* 第一层：推理步骤路径节点流 */}
              {structured.mindMap.reasoningSteps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-indigo-700 text-center">
                    {isZh ? '临床决策路径' : 'Decision Pathway'}
                  </div>
                  <div className="flex flex-col md:flex-row md:items-stretch justify-center gap-2">
                    {structured.mindMap.reasoningSteps.map((step, idx) => (
                      <React.Fragment key={idx}>
                        <div className="flex-1 min-w-0 p-3 rounded-lg bg-white border border-indigo-200 shadow-2xs flex items-start gap-2">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-bold flex items-center justify-center mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="text-xs text-slate-700 leading-relaxed">
                            <NursingTimeText text={step} />
                          </span>
                        </div>
                        {idx < structured.mindMap.reasoningSteps.length - 1 && (
                          <div className="hidden md:flex items-center text-indigo-400 shrink-0">
                            <ArrowRight className="w-4 h-4" />
                          </div>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* 第二层：双分支（关键正确点 vs 常见干扰排除项） */}
              {(structured.mindMap.correctAnchors.length > 0 ||
                structured.mindMap.pitfallAnchors.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {structured.mindMap.correctAnchors.length > 0 && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isZh ? '关键正确点' : 'Key Correct Cues'}
                      </div>
                      <ul className="space-y-1 text-xs text-emerald-950">
                        {structured.mindMap.correctAnchors.map((item, i) => (
                          <li key={i} className="flex items-start gap-1.5 leading-snug">
                            <span className="text-emerald-600 font-bold">•</span>
                            <span>
                              <NursingTimeText text={item} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {structured.mindMap.pitfallAnchors.length > 0 && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800">
                        <XCircle className="w-3.5 h-3.5" />
                        {isZh ? '常见干扰排除项' : 'Common Distractors to Rule Out'}
                      </div>
                      <ul className="space-y-1 text-xs text-rose-950">
                        {structured.mindMap.pitfallAnchors.map((item, i) => (
                          <li key={i} className="flex items-start gap-1.5 leading-snug">
                            <span className="text-rose-500 font-bold">•</span>
                            <span>
                              <NursingTimeText text={item} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4. 底部知识点总结 */}
        {structured.mindMap.takeaway && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500">
            <Lightbulb className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <div className="font-bold text-amber-900">
                {isZh ? '知识点总结' : 'Educational Objective'}
              </div>
              <p className="text-amber-950/95 leading-relaxed">
                <NursingTimeText text={structured.mindMap.takeaway} />
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
