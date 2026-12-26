import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BookA,
  Bookmark,
  Calculator,
  ChevronRight,
  Clock,
  Eraser,
  FileText,
  Flag,
  Highlighter,
  Languages,
  LogOut,
  Pause,
  Play,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { CalculatorModal } from '../components/CalculatorModal';
import { DictionaryModal } from '../components/DictionaryModal';
import { EhrContentRenderer } from '../components/EhrContentRenderer';
import { NursingTimeText } from '../components/NursingTimeText';
import { QuestionMediaViewer } from '../components/QuestionMediaViewer';
import { QuestionRenderer } from '../components/QuestionRenderer';
import { RationalePanel } from '../components/RationalePanel';
import { SelectionTranslator } from '../components/SelectionTranslator';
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

  // 真考工具状态（划词翻译默认开启，与荧光笔互斥避免冲突）
  const [calcOpen, setCalcOpen] = useState(false);
  const [dictOpen, setDictOpen] = useState(false);
  const [hlMode, setHlMode] = useState(false);
  const [translateMode, setTranslateMode] = useState(true);
  const [paused, setPaused] = useState(false);
  const [blankConfirmOpen, setBlankConfirmOpen] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const [answeredCount, setAnsweredCount] = useState(0);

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

  const toggleHighlightMode = () => {
    setHlMode((prev) => {
      const next = !prev;
      if (next) setTranslateMode(false);
      return next;
    });
  };

  const toggleTranslateMode = () => {
    setTranslateMode((prev) => {
      const next = !prev;
      if (next) setHlMode(false);
      return next;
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
      setAnsweredCount(data.answered_count ?? 0);
      itemStartTimeRef.current = Date.now();
    } catch (err: any) {
      setError(err.message || 'Failed to load item');
    }
  };

  useEffect(() => {
    loadCurrent();
    apiRequest<{ question_ids: number[] }>('/api/bookmarks/ids')
      .then((res) => setBookmarkedIds(new Set(res.question_ids || [])))
      .catch(() => {});
  }, [sessionId]);

  const toggleBookmark = async () => {
    const qid = examState?.item?.question_id;
    if (!qid) return;
    const isSaved = bookmarkedIds.has(qid);
    try {
      if (isSaved) {
        await apiRequest(`/api/bookmarks/${qid}`, { method: 'DELETE' });
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          next.delete(qid);
          return next;
        });
      } else {
        await apiRequest(`/api/bookmarks/${qid}`, { method: 'POST' });
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          next.add(qid);
          return next;
        });
      }
    } catch (err: any) {
      setError(err.message || 'Bookmark update failed');
    }
  };

  useEffect(() => {
    if (paused || feedback || !examState?.item) return;
    const timer = setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [paused, feedback, examState?.item?.exam_item_id]);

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
      setAnsweredCount(res.answered_count ?? answeredCount + 1);
      if (res.feedback) {
        setFeedback(res.feedback);
        setSessionCompletedAfterSubmit(res.session_completed);
      } else if (res.session_completed) {
        navigate(`/report/${sessionId}`, { replace: true });
      } else {
        await loadCurrent();
      }
    } catch (err: any) {
      setError(err.message || 'Submit failed');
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
    if (answeredCount === 0) {
      if (!window.confirm('No items answered yet. Discard this session and return to Dashboard?')) {
        return;
      }
    } else if (!window.confirm('End exam now and generate your score report?')) {
      return;
    }
    try {
      const res = await apiRequest<{ abandoned?: boolean; status: string }>(`/api/exams/${sessionId}/finish`, {
        method: 'POST',
      });
      if (res.abandoned || res.status === 'abandoned') {
        navigate('/student', { replace: true });
      } else {
        navigate(`/report/${sessionId}`, { replace: true });
      }
    } catch (err: any) {
      setError(err.message || 'Finish failed');
    }
  };

  const item = examState?.item;
  const ehrTabs = item?.ehr_tabs || [];
  const hasEhr = ehrTabs.length > 0;
  const activeTab = ehrTabs[activeTabIdx];

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f6f9]">
      {/* 顶栏 */}
      <header className="bg-[#005A9C] text-white px-3 sm:px-5 py-2 min-h-13 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-medium min-w-0">
          <span className="font-bold tracking-wide sm:hidden">NCLEX-RN</span>
          <span className="font-bold tracking-wide hidden sm:inline">NCLEX-RN Examination</span>
          <span className="px-2 py-0.5 rounded bg-white/20 text-[11px] sm:text-xs uppercase shrink-0">
            {examState?.mode || 'EXAM'}
          </span>
          {item && (
            <span className="text-blue-100 whitespace-nowrap">
              Item {item.sequence_num}
              {examState?.target_count && examState.mode !== 'cat'
                ? ` / ${examState.target_count}`
                : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm shrink-0">
          <div className={`flex items-center gap-1 font-mono ${remainingSec <= 300 ? 'text-amber-300 font-bold' : ''}`}>
            <Clock className="w-4 h-4" />
            <span>{formatTimer(remainingSec)}</span>
          </div>
          <button
            type="button"
            disabled={Boolean(feedback)}
            onClick={togglePause}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs cursor-pointer disabled:opacity-40"
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/student')}
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs cursor-pointer"
            title="Save & Exit"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save & Exit</span>
          </button>
        </div>
      </header>

      {/* 工具栏 */}
      <div className="bg-[#003e6b] text-blue-100 px-3 sm:px-5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCalcOpen((v) => !v);
              setDictOpen(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
              calcOpen ? 'bg-white text-[#003e6b] font-semibold' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Calculator
          </button>
          <button
            type="button"
            onClick={() => {
              setDictOpen((v) => !v);
              setCalcOpen(false);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
              dictOpen ? 'bg-white text-[#003e6b] font-semibold' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <BookA className="w-3.5 h-3.5" />
            Dictionary
          </button>
          <button
            type="button"
            onClick={toggleTranslateMode}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
              translateMode ? 'bg-emerald-400 text-slate-950 font-semibold' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            {translateMode ? 'Translate: ON' : 'Translate'}
          </button>
          <button
            type="button"
            onClick={toggleHighlightMode}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
              hlMode ? 'bg-yellow-300 text-slate-900 font-semibold' : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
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
            Clear
          </button>
          {item && (
            <button
              type="button"
              onClick={toggleBookmark}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded transition cursor-pointer ${
                bookmarkedIds.has(item.question_id)
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${
                  bookmarkedIds.has(item.question_id) ? 'fill-slate-950' : ''
                }`}
              />
              {bookmarkedIds.has(item.question_id) ? 'Bookmarked' : 'Bookmark'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {item?.case_study_title && (
            <span className="bg-amber-400/20 text-amber-100 px-2 py-0.5 rounded">
              Case Study ({item.case_step}/6): {item.case_study_title}
            </span>
          )}
          {item && <span>{item.item_type.replace(/_/g, ' ')}</span>}
          {item && <span>Max: {item.max_score}</span>}
          {item && (
            <span className="text-blue-200">{RULE_BADGE_EN[item.scoring_rule] || item.scoring_rule}</span>
          )}
        </div>
      </div>

      {/* 主体分屏考场区域 */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-3 sm:p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {paused ? (
          <div className="py-24 bg-white rounded-2xl border border-slate-300 shadow-sm max-w-xl mx-auto text-center px-6 space-y-4">
            <Pause className="w-12 h-12 text-[#005A9C] mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">Examination Paused</h2>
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
          <div className="py-20 text-center text-slate-500">Loading...</div>
        ) : (
          <div className={`grid gap-5 ${hasEhr ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 max-w-4xl mx-auto'}`}>
            {hasEhr && (
              <section className="min-w-0 bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden flex flex-col">
                <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto border-b border-slate-300 bg-slate-100">
                  {ehrTabs.map((tab, idx) => (
                    <button
                      key={tab.tab_name}
                      type="button"
                      onClick={() => setActiveTabIdx(idx)}
                      className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium border-r border-slate-300 whitespace-nowrap shrink-0 transition cursor-pointer ${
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
                  className={`p-4 sm:p-5 flex-1 overflow-x-auto ${hlMode ? 'cursor-text bg-yellow-50/20' : ''}`}
                >
                  <EhrContentRenderer
                    content={activeTab?.content || ''}
                    table={(activeTab as any)?.table}
                  />
                </div>
              </section>
            )}

            <section className="min-w-0 flex flex-col">
              <div className="bg-white rounded-xl border border-slate-300 shadow-sm p-4 sm:p-6 flex-1">
                <div
                  ref={stemContentRef}
                  onMouseUp={handleTextHighlight}
                  className={`text-base sm:text-lg font-medium text-slate-900 leading-relaxed mb-5 ${
                    hlMode ? 'cursor-text' : ''
                  }`}
                >
                  <NursingTimeText text={item.stem_en} />
                </div>

                <QuestionMediaViewer media={item.content?.media} />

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
                  itemType={item.item_type}
                  content={item.content}
                  answerKey={feedback.answer_key}
                  userResponse={responseVal}
                  clientNeedsCode={item.client_needs_code}
                  specialty={item.specialty}
                  cjmmStep={item.cjmm_step}
                />
              )}
            </section>
          </div>
        )}
      </main>

      <CalculatorModal open={calcOpen} onClose={() => setCalcOpen(false)} />
      <DictionaryModal open={dictOpen} onClose={() => setDictOpen(false)} lang="en" />
      <SelectionTranslator enabled={translateMode && !paused} />

      {blankConfirmOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Unanswered Item</h3>
            <p className="text-sm text-slate-600">Submit without an answer?</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlankConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={performSubmitAnswer}
                className="px-4 py-2 rounded-lg bg-[#005A9C] text-white text-sm font-semibold cursor-pointer"
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="sticky bottom-0 z-20 bg-[#005A9C] text-white px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between shadow-inner">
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
            {sessionCompletedAfterSubmit ? 'View Report' : 'Next'}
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
