import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
} from 'lucide-react';
import type { StudyQuestionDetail } from '../types';
import { EhrContentRenderer } from './EhrContentRenderer';
import { NursingTimeText } from './NursingTimeText';
import { QuestionMediaViewer } from './QuestionMediaViewer';
import { QuestionRenderer } from './QuestionRenderer';
import { RationalePanel } from './RationalePanel';

interface QuestionStudyDetailViewProps {
  detail: StudyQuestionDetail;
  lang: 'en' | 'zh';
  onBack: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  positionLabel: string;
  onToggleBookmark: () => void;
  onToggleMastered?: () => void;
  showMasteredToggle?: boolean;
}

export const QuestionStudyDetailView: React.FC<QuestionStudyDetailViewProps> = ({
  detail,
  lang,
  onBack,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  positionLabel,
  onToggleBookmark,
  onToggleMastered,
  showMasteredToggle = false,
}) => {
  const isZh = lang === 'zh';
  const [showRationale, setShowRationale] = useState(true);
  const [practiceVal, setPracticeVal] = useState<Record<string, any>>({});

  useEffect(() => {
    setShowRationale(true);
    setPracticeVal(detail.last_response || {});
  }, [detail.question_id]);

  const effectiveResponse = showRationale ? detail.last_response || practiceVal : practiceVal;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#005A9C] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {isZh ? '返回列表' : 'Back to List'}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-slate-500 px-2 py-1 rounded bg-slate-100 border border-slate-200">
            {positionLabel}
          </span>
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            {isZh ? '上一题' : 'Prev'}
          </button>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            {isZh ? '下一题' : 'Next'}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-bold text-[#005A9C]">{detail.code}</span>
            <span className="px-2 py-0.5 rounded bg-slate-200/80 text-slate-700 font-medium">
              {isZh ? detail.client_needs_zh : detail.client_needs_code}
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#005A9C] font-medium">
              {detail.specialty}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">
              {isZh ? detail.item_type_zh : detail.item_type.replace(/_/g, ' ')}
            </span>
            {detail.wrong_count > 0 && (
              <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {isZh ? `错 ${detail.wrong_count} 次` : `Missed ${detail.wrong_count}x`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!detail.locked_in_active_exam && (
              <button
                type="button"
                onClick={() => {
                  if (showRationale) {
                    setPracticeVal({});
                    setShowRationale(false);
                  } else {
                    setShowRationale(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              >
                {showRationale ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showRationale
                  ? isZh
                    ? '隐藏解析自测'
                    : 'Hide to Self-Test'
                  : isZh
                    ? '查看完整解析'
                    : 'Show Rationale'}
              </button>
            )}

            {showMasteredToggle && onToggleMastered && (
              <button
                type="button"
                onClick={onToggleMastered}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  detail.is_mastered
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {detail.is_mastered ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isZh ? '已掌握' : 'Mastered'}
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isZh ? '标为已掌握' : 'Mark Mastered'}
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleBookmark}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                detail.is_bookmarked
                  ? 'bg-amber-100 border border-amber-300 text-amber-900 hover:bg-amber-200'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${detail.is_bookmarked ? 'fill-amber-500 text-amber-600' : ''}`} />
              {detail.is_bookmarked
                ? isZh
                  ? '已收藏'
                  : 'Bookmarked'
                : isZh
                  ? '收藏'
                  : 'Bookmark'}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {detail.ehr_tabs && detail.ehr_tabs.length > 0 && (
            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4 overflow-x-auto">
              {detail.ehr_tabs.map((tab) => (
                <div key={tab.tab_name} className="space-y-1.5">
                  <div className="text-xs font-bold text-[#005A9C]">{tab.tab_name}</div>
                  <EhrContentRenderer content={tab.content} table={(tab as any)?.table} />
                </div>
              ))}
            </div>
          )}

          <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
            <NursingTimeText text={detail.stem_en} />
          </p>

          <QuestionMediaViewer media={detail.content?.media} />

          <QuestionRenderer
            itemKey={`${detail.question_id}-${showRationale ? 'show' : 'test'}`}
            itemType={detail.item_type}
            content={detail.content}
            value={effectiveResponse}
            onChange={setPracticeVal}
            disabled={showRationale}
          />

          {detail.locked_in_active_exam ? (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              <Lock className="w-4 h-4 shrink-0" />
              {isZh
                ? '该题位于你尚未完成的考试中，交卷或作答后即可查看答案与解析。'
                : 'This item is pending in an active exam. Complete or submit it first to view the rationale.'}
            </div>
          ) : (
            showRationale &&
            detail.rationale && (
              <RationalePanel
                rationale={detail.rationale}
                earnedScore={
                  typeof detail.last_earned_score === 'number' ? detail.last_earned_score : undefined
                }
                maxScore={detail.max_score}
                isFullyCorrect={
                  typeof detail.last_earned_score === 'number'
                    ? detail.last_earned_score >= detail.max_score
                    : undefined
                }
                scoringRule={detail.scoring_rule}
                defaultLang={lang}
                itemType={detail.item_type}
                content={detail.content}
                answerKey={detail.answer_key}
                userResponse={effectiveResponse}
                clientNeedsCode={detail.client_needs_code}
                specialty={detail.specialty}
                cjmmStep={detail.cjmm_step}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
};
