import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Calculator,
  ChevronRight,
  Clock,
  Eraser,
  FileText,
  Flag,
  Highlighter,
  LogOut,
  Pause,
  Play,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { CalculatorModal } from '../components/CalculatorModal';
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

function isResponseEmpty(itemType: string, content: Record<string, any>, val: Record<string, any>): boolean {
  const effectiveType = itemType === 'trend' ? content?.sub_type || 'single_choice' : itemType;
  if (effectiveType === 'single_choice') return !val?.selected_id;
  if (effectiveType === 'sata') return !Array.isArray(val?.selected_ids) || val.selected_ids.length === 0;
  if (effectiveType === 'calculation') return val?.value === undefined || val?.value === null || String(val.value).trim() === '';
  if (effectiveType === 'matrix_multiple_choice') return !val?.selections || Object.keys(val.selections).length === 0;
  if (effectiveType === 'matrix_multiple_response') return !Array.isArray(val?.selected_cells) || val.selected_cells.length === 0;
  if (effectiveType === 'cloze_dropdown' || effectiveType === 'rationale_cloze') {
    const sel = val?.selections || {};
    return Object.values(sel).every((v) => !v);
  }
  if (effectiveType === 'highlight_text') return !Array.isArray(val?.selected_token_ids) || val.selected_token_ids.length === 0;
  if (effectiveType === 'bowtie') {
    return (
      !val?.condition_id &&
      (!Array.isArray(val?.action_ids) || val.action_ids.length === 0) &&
      (!Array.isArray(val?.parameter_ids) || val.parameter_ids.length === 0)
    );
  }
  return false;
}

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

  // 真考工具状态
  const [calcOpen, setCalcOpen] = useState(false);
  const [hlMode, setHlMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [blankConfirmOpen, setBlankConfirmOpen] = useState(false);

  const itemStartTimeRef = useRef<number>(Date.now());
  const pausedElapsedRef = useRef<number>(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const ehrContentRef = useRef<HTMLDivElement | null>(null);
  const stemContentRef = useRef<HTMLDivElement | null>(null);
  const autoFinishedRef = useRef<boolean>(false);

  const clearUserHighlights = () => {
    [ehrContentRef.current, stemContentRef.current].forEach((container) => {
      if (!container) return;
      const marks = container.querySelectorAll('mark.exam-user-hl');
      marks.forEach((mark) => {
        const parent = mark.parentNode;
        if (!parent) return;
        while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
        parent.removeChild(mark);
        parent.normalize();
      });
    });
  };

  const handleTextHighlight = () => {
    if (!hlMode) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const common = range.commonAncestorContainer;
    const inEhr = ehrContentRef.current?.contains(common);
    const inStem = stemContentRef.current?.contains(common);
    if (!inEhr && !inStem) return;
    // 跳过可计分按钮（如 NGN highlight_text token）
    const startEl = common.nodeType === Node.ELEMENT_NODE ? (common as HTMLElement) : common.parentElement;
    if (startEl?.closest('button, input, select')) return;

    try {
      const mark = document.createElement('mark');
      mark.className = 'exam-user-hl';
      mark.appendChild(range.extractContents());
      range.insertNode(mark);
      sel.removeAllRanges();
    } catch {
      sel.removeAllRanges();
    }
  };

  const loadCurrent = async () => {
    setError('');
    try {
      const data = await apiRequest<ExamCurrentResponse>(`/api/exams/${sessionId}/current`);
      if (data.status === 'completed' || !data.item) {
        navigate(`/report/${sessionId}`, { replace: true });
        return;
      }
      clearUserHighlights();
      setExamState(data);
      setActiveTabIdx(0);
      setFeedback(null);
      setSessionCompletedAfterSubmit(false);
      setPaused(false);
      pausedElapsedRef.current = 0;
      pauseStartedAtRef.current = null;
      autoFinishedRef.current = false;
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
    if (paused || feedback || !examState?.item) return;
    const timer = setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [paused, feedback, examState?.item?.exam_item_id]);

  // 倒计时归零自动交卷
  useEffect(() => {
    if (
      remainingSec === 0 &&
      examState?.item &&
      !paused &&
      !feedback &&
      !autoFinishedRef.current
    ) {
      autoFinishedRef.current = true;
      apiRequest(`/api/exams/${sessionId}/finish`, { method: 'POST' })
        .then(() => navigate(`/report/${sessionId}`, { replace: true }))
        .catch(() => {});
    }
  }, [remainingSec, examState?.item, paused, feedback, sessionId, navigate]);

  const togglePause = () => {
    if (feedback) return;
    setPaused((prev) => {
      if (!prev) {
        pauseStartedAtRef.current = Date.now();
        return true;
      }
      if (pauseStartedAtRef.current !== null) {
        pausedElapsedRef.current += Date.now() - pauseStartedAtRef.current;
        pauseStartedAtRef.current = null;
      }
      return false;
    });
  };

  const performSubmitAnswer = async () => {
    if (!examState?.item) return;
    setBlankConfirmOpen(false);
    setSubmitting(true);
    setError('');
    const totalMs = Date.now() - itemStartTimeRef.current - pausedElapsedRef.current;
    const spentSec = Math.max(1, Math.round(totalMs / 1000));
    try {
      const res = await apiRequest<ExamAnswerResponse>(`/api/exams/${sessionId}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          response_json: responseVal,
          time_spent_seconds: spentSec,
        }),
      });
      if (res.feedback) {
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

  const handleSubmitClick = () => {
    if (!examState?.item) return;
    if (isResponseEmpty(examState.item.item_type, examState.item.content, responseVal)) {
      setBlankConfirmOpen(true);
      return;
    }
    performSubmitAnswer();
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
        <div className="flex items-center gap-3 text-sm font-medium">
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

        <div className="flex items-center gap-3 sm:gap-4 text-sm">
          <div className={`flex items-center gap-1.5 font-mono ${remainingSec <= 300 ? 'text-amber-300 font-bold' : ''}`}>
            <Clock className="w-4 h-4" />
            <span>Time Remaining: {formatTimer(remainingSec)}</span>
          </div>
          <button
            type="button"
            disabled={Boolean(feedback)}
            onClick={togglePause}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs cursor-pointer disabled:opacity-40"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {paused ? 'Resume' : 'Pause'}
          </button>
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

      {/* 二级工具栏：真考计算器 / 划词荧光笔 / 题型信息 */}
      <div className="bg-[#003e6b] text-blue-100 px-5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCalcOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
              calcOpen ? 'bg-white text-[#003e6b] font-semibold' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Calculator
          </button>
          <button
            type="button"
            onClick={() => setHlMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
              hlMode ? 'bg-yellow-300 text-slate-900 font-semibold' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
            title="Select text in the chart or question stem to highlight"
          >
            <Highlighter className="w-3.5 h-3.5" />
            {hlMode ? 'Highlight: ON' : 'Highlight'}
          </button>
          <button
            type="button"
            onClick={clearUserHighlights}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-blue-100 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Clear Highlights
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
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
      </div>

      {/* 主体分屏考场区域 */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {paused ? (
          <div className="py-24 bg-white rounded-2xl border border-slate-300 shadow-sm max-w-xl mx-auto text-center px-6 space-y-4">
            <Pause className="w-12 h-12 text-[#005A9C] mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">Examination Paused</h2>
            <p className="text-sm text-slate-600">
              Timer is paused and item content is hidden. Click below when you are ready to resume.
            </p>
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-bold cursor-pointer"
            >
              <Play className="w-4 h-4" />
              Resume Exam
            </button>
          </div>
        ) : !item ? (
          <div className="py-20 text-center text-slate-500">Loading examination item...</div>
        ) : (
          <div className={`grid gap-5 ${hasEhr ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 max-w-4xl mx-auto'}`}>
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
                <div
                  ref={ehrContentRef}
                  onMouseUp={handleTextHighlight}
                  className={`p-5 flex-1 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap font-sans ${
                    hlMode ? 'cursor-text bg-yellow-50/20' : ''
                  }`}
                >
                  {ehrTabs[activeTabIdx]?.content}
                </div>
              </section>
            )}

            <section className="flex flex-col">
              <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-6 flex-1">
                <div
                  ref={stemContentRef}
                  onMouseUp={handleTextHighlight}
                  className={`text-base sm:text-lg font-medium text-slate-900 leading-relaxed mb-5 ${
                    hlMode ? 'cursor-text' : ''
                  }`}
                >
                  {item.stem_en}
                </div>

                <QuestionRenderer
                  itemKey={item.exam_item_id}
                  itemType={item.item_type}
                  content={item.content}
                  value={responseVal}
                  onChange={setResponseVal}
                  disabled={Boolean(feedback)}
                />
              </div>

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

      <CalculatorModal open={calcOpen} onClose={() => setCalcOpen(false)} />

      {/* 空答案防误触弹窗 */}
      {blankConfirmOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Unanswered Item Warning</h3>
            <p className="text-sm text-slate-600">
              You have not entered or selected an answer for this item. Once submitted, you cannot return. Are you sure you want to continue?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlankConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium cursor-pointer"
              >
                Return to Item
              </button>
              <button
                type="button"
                onClick={performSubmitAnswer}
                className="px-4 py-2 rounded-lg bg-[#005A9C] text-white text-sm font-semibold cursor-pointer"
              >
                Submit Blank
              </button>
            </div>
          </div>
        </div>
      )}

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
            disabled={submitting || !item || paused}
            onClick={handleSubmitClick}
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
