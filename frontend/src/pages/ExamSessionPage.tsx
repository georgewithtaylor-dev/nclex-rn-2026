import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Clock, FileText, Flag, LogOut } from 'lucide-react';
import { apiRequest } from '../api/client';
import { QuestionRenderer } from '../components/QuestionRenderer';
import { RationalePanel } from '../components/RationalePanel';
import type { AnswerFeedback, ExamAnswerResponse, ExamCurrentResponse } from '../types';

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

const RULE_BADGE_EN: Record<string, string> = {
  dichotomous: '0/1 Scoring',
  plus_minus: '+/- Partial Credit',
  zero_one_partial: '0/1 Partial Credit',
  rationale_dyad_triad: 'Rationale Scoring',
};

export const ExamSessionPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();

  const [examState, setExamState] = useState<ExamCurrentResponse | null>(null);
  const [responseVal, setResponseVal] = useState<Record<string, any>>({});
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [sessionCompletedAfterSubmit, setSessionCompletedAfterSubmit] = useState(false);
  const [remainingSec, setRemainingSec] = useState(18000);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const itemStartTimeRef = useRef<number>(Date.now());

  const loadCurrent = async () => {
    setError('');
    try {
      const data = await apiRequest<ExamCurrentResponse>(`/api/exams/${sessionId}/current`);
      if (data.status === 'completed' || !data.item) {
        navigate(`/report/${sessionId}`, { replace: true });
        return;
      }
      setExamState(data);
      setActiveTabIdx(0);
      setFeedback(null);
      setSessionCompletedAfterSubmit(false);
      // 为排序题预设初始顺序
      if (data.item.item_type === 'ordered_response' && Array.isArray(data.item.content?.options)) {
        setResponseVal({ ordered_ids: data.item.content.options.map((o: any) => o.id) });
      } else {
        setResponseVal({});
      }
      setRemainingSec(data.remaining_seconds ?? 18000);
      itemStartTimeRef.current = Date.now();
    } catch (err: any) {
      setError(err.message || '加载题目失败');
    }
  };

  useEffect(() => {
    loadCurrent();
  }, [sessionId]);

  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSubmitAnswer = async () => {
    if (!examState?.item) return;
    setSubmitting(true);
    setError('');
    const spentSec = Math.max(1, Math.round((Date.now() - itemStartTimeRef.current) / 1000));
    try {
      const res = await apiRequest<ExamAnswerResponse>(`/api/exams/${sessionId}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          response_json: responseVal,
          time_spent_seconds: spentSec,
        }),
      });
      if (res.feedback) {
        // Tutor 教学模式：先展开双语三合一解析
        setFeedback(res.feedback);
        setSessionCompletedAfterSubmit(res.session_completed);
      } else if (res.session_completed) {
        navigate(`/report/${sessionId}`, { replace: true });
      } else {
        await loadCurrent();
      }
    } catch (err: any) {
      setError(err.message || '提交答案失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextAfterTutor = async () => {
    if (sessionCompletedAfterSubmit) {
      navigate(`/report/${sessionId}`, { replace: true });
    } else {
      await loadCurrent();
    }
  };

  const handleEndExam = async () => {
    if (!window.confirm('确定提前交卷并生成考评分析报告吗？')) return;
    try {
      await apiRequest(`/api/exams/${sessionId}/finish`, { method: 'POST' });
      navigate(`/report/${sessionId}`, { replace: true });
    } catch (err: any) {
      setError(err.message || '交卷失败');
    }
  };

  const item = examState?.item;
  const ehrTabs = item?.ehr_tabs || [];
  const hasEhr = ehrTabs.length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f6f9]">
      {/* Pearson VUE 仿真蓝色顶栏（100% 英文真考风格） */}
      <header className="bg-[#005A9C] text-white px-5 h-13 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4 text-sm font-medium">
          <span className="font-bold tracking-wide">NCLEX-RN Examination</span>
          <span className="px-2 py-0.5 rounded bg-white/20 text-xs uppercase">
            {examState?.mode || 'EXAM'}
          </span>
          {item && (
            <span className="text-blue-100">
              Item {item.sequence_num}
              {examState?.target_count && examState.mode !== 'cat'
                ? ` of ${examState.target_count}`
                : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-5 text-sm">
          <div className="flex items-center gap-1.5 font-mono">
            <Clock className="w-4 h-4" />
            <span>Time Remaining: {formatTimer(remainingSec)}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/student')}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Save & Exit
          </button>
        </div>
      </header>

      {/* 二级状态栏 */}
      <div className="bg-[#003e6b] text-blue-100 px-5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          {item?.case_study_title && (
            <span className="bg-amber-400/20 text-amber-100 px-2 py-0.5 rounded">
              Case Study ({item.case_step}/6): {item.case_study_title}
            </span>
          )}
          {item && <span>Type: {item.item_type.replace(/_/g, ' ')}</span>}
          {item && <span>Max Points: {item.max_score}</span>}
          {item && (
            <span className="text-blue-200">{RULE_BADGE_EN[item.scoring_rule] || item.scoring_rule}</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-blue-200">Note: Submitted items cannot be revisited</span>
        </div>
      </div>

      {/* 主体分屏考场区域 */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {!item ? (
          <div className="py-20 text-center text-slate-500">Loading examination item...</div>
        ) : (
          <div className={`grid gap-5 ${hasEhr ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 max-w-4xl mx-auto'}`}>
            {/* 左侧电子病历（有病历数据时展示） */}
            {hasEhr && (
              <section className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden flex flex-col">
                <div className="flex flex-wrap border-b border-slate-300 bg-slate-100">
                  {ehrTabs.map((tab, idx) => (
                    <button
                      key={tab.tab_name}
                      type="button"
                      onClick={() => setActiveTabIdx(idx)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-r border-slate-300 transition cursor-pointer ${
                        idx === activeTabIdx
                          ? 'bg-white text-[#005A9C] border-b-2 border-b-[#005A9C]'
                          : 'text-slate-600 hover:bg-slate-200/60'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {tab.tab_name}
                    </button>
                  ))}
                </div>
                <div className="p-5 flex-1 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap font-sans">
                  {ehrTabs[activeTabIdx]?.content}
                </div>
              </section>
            )}

            {/* 右侧答题区 */}
            <section className="flex flex-col">
              <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-6 flex-1">
                <div className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed mb-5">
                  {item.stem_en}
                </div>

                <QuestionRenderer
                  itemType={item.item_type}
                  content={item.content}
                  value={responseVal}
                  onChange={setResponseVal}
                  disabled={Boolean(feedback)}
                />
              </div>

              {/* Tutor 模式即时双语三合一解析 */}
              {feedback && (
                <RationalePanel
                  rationale={feedback.rationale}
                  earnedScore={feedback.earned_score}
                  maxScore={feedback.max_score}
                  isFullyCorrect={feedback.is_fully_correct}
                  scoringRule={feedback.scoring_rule}
                />
              )}
            </section>
          </div>
        )}
      </main>

      {/* 底部考试控制栏 */}
      <footer className="bg-[#005A9C] text-white px-6 py-3 flex items-center justify-between shadow-inner">
        <button
          type="button"
          onClick={handleEndExam}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-white/15 hover:bg-white/25 text-sm font-medium cursor-pointer"
        >
          <Flag className="w-4 h-4" />
          End Exam
        </button>

        {feedback ? (
          <button
            type="button"
            onClick={handleNextAfterTutor}
            className="inline-flex items-center gap-1.5 px-6 py-2 rounded bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow cursor-pointer"
          >
            {sessionCompletedAfterSubmit ? 'View Score Report' : 'Next'}
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting || !item}
            onClick={handleSubmitAnswer}
            className="inline-flex items-center gap-1.5 px-6 py-2 rounded bg-white text-[#005A9C] hover:bg-blue-50 text-sm font-bold shadow disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : examState?.mode === 'tutor' ? 'Submit' : 'Next'}
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </footer>
    </div>
  );
};
