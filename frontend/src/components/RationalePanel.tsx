import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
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
  controlledLang?: 'en' | 'zh';
  onLangChange?: (lang: 'en' | 'zh') => void;
  hideLangToggle?: boolean;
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
  },
  amber: {
    box: 'border-amber-200 bg-amber-50/40',
    head: 'text-amber-900',
  },
  emerald: {
    box: 'border-emerald-200 bg-emerald-50/40',
    head: 'text-emerald-900',
  },
};

export const RationalePanel: React.FC<RationalePanelProps> = ({
  rationale,
  earnedScore,
  maxScore,
  isFullyCorrect,
  scoringRule,
  defaultLang = 'en',
  controlledLang,
  onLangChange,
  hideLangToggle = false,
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

  const activeLang = controlledLang ?? lang;

  const block = useMemo(
    () => (activeLang === 'zh' ? rationale?.zh : rationale?.en) || rationale?.en || rationale?.zh || {},
    [activeLang, rationale]
  );

  const structured = useMemo(
    () =>
      buildStructuredRationale({
        block,
        lang: activeLang,
        itemType,
        content,
        answerKey,
        userResponse,
        clientNeedsCode,
        specialty,
        cjmmStep,
      }),
    [block, activeLang, itemType, content, answerKey, userResponse, clientNeedsCode, specialty, cjmmStep]
  );

  const isZh = activeLang === 'zh';
  const { diagnosis } = structured;

  const handleToggleLang = () => {
    const next = activeLang === 'en' ? 'zh' : 'en';
    if (controlledLang === undefined) setLang(next);
    onLangChange?.(next);
  };

  return (
    <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* 头部：得分徽章 + 考纲标签 + 中英文解析一键开关 */}
      <div className="px-3.5 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
            <span className="text-xs text-slate-600 bg-slate-200/70 px-2.5 py-1 rounded-md">
              {RULE_LABEL[scoringRule] || scoringRule}
            </span>
          )}
          {specialty && (
            <span className="text-xs font-medium text-[#005A9C] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
              {specialty}
            </span>
          )}
          {clientNeedsCode && (
            <span className="text-xs font-mono text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
              {clientNeedsCode}
            </span>
          )}
        </div>

        {!hideLangToggle && (
          <button
            type="button"
            onClick={handleToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-[#005A9C] text-white hover:bg-[#00477d] transition cursor-pointer"
          >
            <Languages className="w-4 h-4" />
            {isZh ? 'Switch to English Rationale' : '切换中文解析'}
          </button>
        )}
      </div>

      <div className="p-3.5 sm:p-5 space-y-5 sm:space-y-6 text-sm leading-relaxed text-slate-800">
        {/* 0. 一秒看懂对错（错因直击 + 正确答案为什么选） */}
        {diagnosis.hasMistake ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-xl border border-rose-200 bg-rose-50/45 overflow-hidden">
              <div className="px-3.5 py-2 bg-rose-100/75 border-b border-rose-200 flex items-center gap-1.5 text-xs font-bold text-rose-900">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {isZh ? '错在哪（失分原因）' : 'Where You Went Wrong'}
              </div>
              <div className="p-3.5 space-y-2.5 text-xs">
                {diagnosis.wrongPicked.map((item, idx) => (
                  <div key={`wp-${idx}`} className="rounded-lg bg-white border border-rose-200 p-2.5 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">
                        {isZh ? '误选' : 'Picked Wrong'}
                      </span>
                      <span className="font-bold text-slate-900">{item.badge}</span>
                      {item.extraLabel && (
                        <span className="text-rose-700 font-medium">({item.extraLabel})</span>
                      )}
                    </div>
                    <div className="font-medium text-slate-900">
                      <NursingTimeText text={item.optionText} />
                    </div>
                    {item.reason && (
                      <div className="text-slate-600 leading-relaxed">
                        <NursingTimeText text={item.reason} />
                      </div>
                    )}
                  </div>
                ))}

                {diagnosis.missedCorrect.map((item, idx) => (
                  <div key={`mc-${idx}`} className="rounded-lg bg-white border border-amber-200 p-2.5 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white font-bold text-[10px]">
                        {isZh ? '漏选' : 'Missed'}
                      </span>
                      <span className="font-bold text-slate-900">{item.badge}</span>
                    </div>
                    <div className="font-medium text-slate-900">
                      <NursingTimeText text={item.optionText} />
                    </div>
                    {item.reason && (
                      <div className="text-slate-600 leading-relaxed">
                        <NursingTimeText text={item.reason} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 overflow-hidden">
              <div className="px-3.5 py-2 bg-emerald-100/80 border-b border-emerald-200 flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {isZh ? '正确答案为什么选' : 'Why the Correct Answer Wins'}
              </div>
              <div className="p-3.5 space-y-2.5 text-xs">
                {diagnosis.winningCorrect.map((item, idx) => (
                  <div key={`wc-${idx}`} className="rounded-lg bg-white border border-emerald-200 p-2.5 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                        {item.badge}
                      </span>
                      <span className="font-semibold text-slate-900">
                        <NursingTimeText text={item.optionText} />
                      </span>
                    </div>
                    {item.reason && (
                      <div className="text-slate-600 leading-relaxed">
                        <NursingTimeText text={item.reason} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          diagnosis.winningCorrect.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 overflow-hidden">
              <div className="px-4 py-2 bg-emerald-100/75 border-b border-emerald-200 flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {isZh ? '正确答案与核心依据' : 'Correct Answer & Key Rationale'}
              </div>
              <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {diagnosis.winningCorrect.map((item, idx) => (
                  <div key={`ok-${idx}`} className="rounded-lg bg-white border border-emerald-200 p-2.5 space-y-1">
                    <div className="flex items-start gap-1.5">
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                        {item.badge}
                      </span>
                      <span className="font-semibold text-slate-900">
                        <NursingTimeText text={item.optionText} />
                      </span>
                    </div>
                    {item.reason && (
                      <div className="text-slate-600 leading-relaxed">
                        <NursingTimeText text={item.reason} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        )}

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
              <div className="text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-4 leading-relaxed">
                <NursingTimeText text={structured.summary} />
              </div>
            )}

            {/* 完形填空完整正确答案句预览 */}
            {structured.clozePreview && structured.clozePreview.length > 0 && (
              <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 text-slate-900 leading-loose">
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
                                  : 'bg-white border-slate-200 text-slate-500'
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
              <div className="flex flex-wrap items-center gap-6 p-4 rounded-xl bg-slate-50 border border-slate-200">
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
                  <div className="px-4 py-2 rounded-lg bg-white border border-slate-200">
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
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {structured.correctCount} {isZh ? '正确' : 'Correct'}
                  </span>
                )}
                {structured.incorrectCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800">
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
                  ? 'border-emerald-200 bg-emerald-50/25'
                  : isIncorrect
                    ? 'border-rose-200 bg-rose-50/25'
                    : 'border-slate-200 bg-slate-50/50';

                const badgeCls = isCorrect
                  ? 'bg-emerald-600 text-white'
                  : isIncorrect
                    ? 'bg-rose-500 text-white'
                    : 'bg-slate-600 text-white';

                return (
                  <div key={card.key} className={`p-3.5 rounded-xl border space-y-2 ${cardCls}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${badgeCls}`}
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
                        <span
                          className={`px-2 py-0.5 rounded-full border ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : isIncorrect
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          {isCorrect
                            ? isZh
                              ? '正确'
                              : 'Correct'
                            : isIncorrect
                              ? isZh
                                ? '错误'
                                : 'Incorrect'
                              : isZh
                                ? '步骤'
                                : 'Step'}
                        </span>
                        {card.userSelected === true && isCorrect && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            {isZh ? '你的选择' : 'Your Answer'}
                          </span>
                        )}
                        {card.userSelected === true && isIncorrect && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white">
                            {isZh ? '你的误选' : 'Wrong Pick'}
                          </span>
                        )}
                        {card.userSelected === false && isCorrect && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white">
                            {isZh ? '漏选' : 'Missed'}
                          </span>
                        )}
                        {card.userMatched !== undefined && card.userSelected === undefined && (
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              card.userMatched
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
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

                    {(card.correctLabel || card.userLabel) && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        {card.correctLabel && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-medium">
                            {isZh ? '正确答案' : 'Correct'}: {card.correctLabel}
                          </span>
                        )}
                        {card.userLabel && (
                          <span
                            className={`px-2 py-0.5 rounded-md font-medium ${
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

                    {card.explanation && (
                      <p className="text-slate-700 leading-relaxed">
                        <NursingTimeText text={card.explanation} />
                      </p>
                    )}

                    {card.distractors && card.distractors.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
                        <span className="text-slate-500">
                          {isZh ? '干扰项：' : 'Distractors:'}
                        </span>
                        {card.distractors.map((d, dIdx) => (
                          <span
                            key={dIdx}
                            className={`px-2 py-0.5 rounded-md border ${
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
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <GitFork className="w-4 h-4 text-[#005A9C]" />
              {isZh ? '临床推理思维导图' : 'Clinical Reasoning Mind Map'}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
              <div className="flex flex-col items-center">
                <div className="inline-flex flex-col items-center text-center px-5 py-2.5 rounded-xl bg-[#005A9C] text-white shadow-xs max-w-md">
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
                <div className="w-px h-4 bg-slate-300" />
              </div>

              {structured.mindMap.reasoningSteps.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 text-center">
                    {isZh ? '临床决策路径' : 'Decision Pathway'}
                  </div>
                  <div className="flex flex-col md:flex-row md:items-stretch justify-center gap-2">
                    {structured.mindMap.reasoningSteps.map((step, idx) => (
                      <React.Fragment key={idx}>
                        <div className="flex-1 min-w-0 p-3 rounded-lg bg-white border border-slate-200 flex items-start gap-2">
                          <span className="shrink-0 w-5 h-5 rounded-full bg-[#005A9C] text-white text-[11px] font-bold flex items-center justify-center mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="text-xs text-slate-700 leading-relaxed">
                            <NursingTimeText text={step} />
                          </span>
                        </div>
                        {idx < structured.mindMap.reasoningSteps.length - 1 && (
                          <div className="hidden md:flex items-center text-slate-400 shrink-0">
                            <ArrowRight className="w-4 h-4" />
                          </div>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {(structured.mindMap.correctAnchors.length > 0 ||
                structured.mindMap.pitfallAnchors.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {structured.mindMap.correctAnchors.length > 0 && (
                    <div className="rounded-lg border border-emerald-200 bg-white p-3 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isZh ? '关键正确点' : 'Key Correct Cues'}
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700">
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
                    <div className="rounded-lg border border-rose-200 bg-white p-3 space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800">
                        <XCircle className="w-3.5 h-3.5" />
                        {isZh ? '常见干扰排除项' : 'Common Distractors to Rule Out'}
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700">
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

        {/* 4. 底部知识点总结（无左边竖条） */}
        {structured.mindMap.takeaway && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50/80 border border-amber-200">
            <span className="shrink-0 w-8 h-8 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
              <Lightbulb className="w-4 h-4" />
            </span>
            <div className="space-y-1 min-w-0">
              <div className="font-bold text-amber-950">
                {isZh ? '知识点总结' : 'Educational Objective'}
              </div>
              <p className="text-amber-950/90 leading-relaxed">
                <NursingTimeText text={structured.mindMap.takeaway} />
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
