import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookA,
  Bookmark,
  BookOpenCheck,
  Clock,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { ClientNeedsRadarCard } from '../components/ClientNeedsRadarCard';
import { Layout } from '../components/Layout';
import { useLanguage } from '../context/LanguageContext';
import type { BlueprintMeta, ExamSessionSummary, StudentOverview } from '../types';

const MODE_LABEL_ZH: Record<string, string> = {
  tutor: '日常练习',
  readiness: '准备度评估',
  cat: 'CAT 模考',
};

const MODE_LABEL_EN: Record<string, string> = {
  tutor: 'Daily Practice',
  readiness: 'Readiness',
  cat: 'CAT Exam',
};

const LIKELIHOOD_EN: Record<string, string> = {
  very_high: 'Very High',
  high: 'High',
  borderline: 'Borderline',
  low: 'Low',
  pending: 'Pending',
};

const LIKELIHOOD_ZH: Record<string, string> = {
  very_high: '极高把握',
  high: '较高把握',
  borderline: '临界水平',
  low: '把握偏低',
  pending: '待评估',
};

const LIKELIHOOD_BADGE: Record<string, string> = {
  very_high: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  high: 'bg-sky-100 text-sky-800 border-sky-200',
  borderline: 'bg-amber-100 text-amber-800 border-amber-200',
  low: 'bg-rose-100 text-rose-800 border-rose-200',
  pending: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const StudentDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const isZh = lang === 'zh';

  const [overview, setOverview] = useState<StudentOverview | null>(null);
  const [history, setHistory] = useState<ExamSessionSummary[]>([]);
  const [blueprint, setBlueprint] = useState<BlueprintMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tutorCount, setTutorCount] = useState(10);
  const [selectedCN, setSelectedCN] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [starting, setStarting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ov, hist, bp] = await Promise.all([
        apiRequest<StudentOverview>('/api/analytics/student/overview'),
        apiRequest<ExamSessionSummary[]>('/api/exams/history'),
        apiRequest<BlueprintMeta>('/api/blueprint'),
      ]);
      setOverview(ov);
      setHistory(hist);
      setBlueprint(bp);
    } catch (err: any) {
      setError(err.message || (isZh ? '数据加载失败' : 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const startExam = async (
    mode: 'tutor' | 'cat',
    options?: { mistakesOnly?: boolean; bookmarksOnly?: boolean; weakAreasOnly?: boolean }
  ) => {
    setError('');
    setStarting(true);
    try {
      const body: Record<string, any> = { mode };
      if (mode === 'tutor') {
        body.question_count = tutorCount;
        body.mistakes_only = Boolean(options?.mistakesOnly);
        body.bookmarks_only = Boolean(options?.bookmarksOnly);
        body.weak_areas_only = Boolean(options?.weakAreasOnly);
        if (!options?.mistakesOnly && !options?.bookmarksOnly && !options?.weakAreasOnly) {
          if (selectedCN) body.client_needs_codes = [selectedCN];
          if (selectedSpecialty) body.specialties = [selectedSpecialty];
        }
      }
      const created = await apiRequest<ExamSessionSummary>('/api/exams', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      navigate(`/exam/${created.id}`);
    } catch (err: any) {
      setError(err.message || (isZh ? '开考失败' : 'Failed to start exam'));
    } finally {
      setStarting(false);
    }
  };

  const unmasteredMistakes = overview?.unmastered_mistakes ?? 0;
  const totalMistakes = overview?.total_mistakes ?? unmasteredMistakes;
  const masteredMistakes =
    overview?.mastered_mistakes ?? Math.max(0, totalMistakes - unmasteredMistakes);
  const bookmarkCount = overview?.bookmark_count ?? 0;
  const vocabTotal = overview?.vocabulary_count ?? 0;
  const vocabUnmastered = overview?.unmastered_vocabulary ?? vocabTotal;

  const practiceBankTotal = overview?.practice_bank_total ?? 0;
  const catBankTotal = overview?.cat_bank_total ?? 0;
  const practiceUnique = overview?.practice_unique_answered ?? 0;
  const practiceTotalAns = overview?.practice_total_answered ?? 0;
  const practiceCorrect = overview?.practice_fully_correct_count ?? 0;
  const practiceCoveragePct = Math.round((overview?.practice_coverage_rate ?? 0) * 1000) / 10;
  const practiceAccuracyPct = Math.round((overview?.practice_accuracy ?? 0) * 1000) / 10;

  const avgCatProb = overview?.avg_cat_pass_probability ?? null;
  const avgCatLikelihood = overview?.avg_cat_likelihood ?? 'pending';
  const catCompletedCount = overview?.cat_completed_count ?? 0;

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-slate-900">
            {isZh ? '学员备考中心' : 'Student Dashboard'}
          </h1>
          <button
            disabled={starting || loading}
            onClick={() => startExam('tutor', { weakAreasOnly: true })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {isZh ? `智能补弱 (${tutorCount})` : `Smart Weak-Area (${tutorCount})`}
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {/* 顶部 3 项核心指标：已刷题数 / 正确率 / 考试通过率均值 */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span className="flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 text-[#005A9C]" />
                {isZh ? '已刷题数' : 'Practice Progress'}
              </span>
              <span className="font-mono font-semibold text-[#005A9C]">
                {practiceCoveragePct.toFixed(1)}%
              </span>
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {practiceUnique}
              <span className="text-sm font-normal text-slate-500 ml-1">/ {practiceBankTotal}</span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#005A9C] transition-all"
                style={{ width: `${Math.min(100, practiceCoveragePct)}%` }}
              />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <Target className="w-4 h-4 text-emerald-600" />
              {isZh ? '正确率' : 'Practice Accuracy'}
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {practiceAccuracyPct.toFixed(1)}%
            </div>
            <div className="text-xs text-slate-500">
              {isZh
                ? `全对 ${practiceCorrect} / ${practiceTotalAns} 题`
                : `${practiceCorrect} / ${practiceTotalAns} fully correct`}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                {isZh ? '考试通过率均值' : 'Avg CAT Pass Prob'}
              </span>
              {avgCatProb !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                    LIKELIHOOD_BADGE[avgCatLikelihood] || LIKELIHOOD_BADGE.pending
                  }`}
                >
                  {isZh
                    ? LIKELIHOOD_ZH[avgCatLikelihood] || avgCatLikelihood
                    : LIKELIHOOD_EN[avgCatLikelihood] || avgCatLikelihood}
                </span>
              )}
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {avgCatProb !== null ? `${(avgCatProb * 100).toFixed(1)}%` : '—'}
            </div>
            <div className="text-xs text-slate-500">
              {catCompletedCount > 0
                ? isZh
                  ? `已完成 ${catCompletedCount} 场 CAT 模考`
                  : `${catCompletedCount} CAT exams completed`
                : isZh
                  ? '暂无 CAT 模考记录'
                  : 'No CAT exams yet'}
            </div>
          </div>
        </div>

        {/* 主入口：左 7 日常练习专区 + 右 5 全真 CAT 自适应模考（独立题库） */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#005A9C] font-bold">
                  <BookOpenCheck className="w-5 h-5" />
                  {isZh ? '日常练习专区' : 'Daily Practice'}
                </div>
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#005A9C]">
                  {isZh ? `练习题库 ${practiceBankTotal} 题` : `Practice Bank · ${practiceBankTotal}`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-slate-600">
                    {isZh ? '按考试大纲test plan子类筛选' : 'Filter by Test Plan Subcategory'}
                  </label>
                  <select
                    value={selectedCN}
                    onChange={(e) => setSelectedCN(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">{isZh ? '全部子类' : 'All Subcategories'}</option>
                    {blueprint?.client_needs.map((c) => (
                      <option key={c.code} value={c.code}>
                        {isZh ? `${c.name_zh}（${c.code}）` : `${c.name_en} (${c.code})`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">
                    {isZh ? '按临床专科筛选' : 'Filter by Specialty'}
                  </label>
                  <select
                    value={selectedSpecialty}
                    onChange={(e) => setSelectedSpecialty(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">{isZh ? '全部专科' : 'All Specialties'}</option>
                    {overview?.available_specialties?.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">
                    {isZh ? '练习题量' : 'Question Count'}
                  </label>
                  <select
                    value={tutorCount}
                    onChange={(e) => setTutorCount(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value={10}>{isZh ? '10 题' : '10 Items'}</option>
                    <option value={25}>{isZh ? '25 题' : '25 Items'}</option>
                    <option value={50}>{isZh ? '50 题' : '50 Items'}</option>
                    <option value={85}>{isZh ? '冲刺 1 档 · 85 题' : 'Sprint 1 · 85 Items'}</option>
                    <option value={120}>{isZh ? '冲刺 2 档 · 120 题' : 'Sprint 2 · 120 Items'}</option>
                    <option value={150}>
                      {isZh ? '终极挑战 · 150 题' : 'Ultimate Challenge · 150 Items'}
                    </option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                disabled={starting || loading}
                onClick={() => startExam('tutor')}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {isZh ? '开始刷题' : 'Start Practice'}
              </button>
              <button
                disabled={starting || unmasteredMistakes === 0}
                onClick={() => startExam('tutor', { mistakesOnly: true })}
                className="px-3.5 py-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-medium transition cursor-pointer disabled:opacity-40"
                title={isZh ? '重练错题' : 'Retry Mistakes'}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-indigo-200 p-5 shadow-sm flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-indigo-700 font-bold">
                  <Activity className="w-5 h-5" />
                  {isZh ? '全真 CAT 自适应模考' : 'CAT Adaptive Exam'}
                </div>
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800">
                  {isZh ? `CAT 题库 ${catBankTotal} 题` : `CAT Bank · ${catBankTotal}`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-indigo-50/70 border border-indigo-100 py-3 px-2">
                  <div className="text-sm font-bold text-indigo-900">85–150</div>
                  <div className="text-[11px] text-indigo-700 mt-0.5">
                    {isZh ? '动态题量' : 'Items'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 py-3 px-2">
                  <div className="text-sm font-bold text-slate-900">{isZh ? '5 小时' : '5 hr'}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {isZh ? '考试时限' : 'Time Limit'}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50/70 border border-emerald-100 py-3 px-2">
                  <div className="text-sm font-bold text-emerald-900">IRT / EAP</div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">
                    {isZh ? '95% 置信度' : '95% CI Stop'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                  Low
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Borderline
                </span>
                <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                  High
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Very High
                </span>
              </div>
            </div>

            <button
              disabled={starting || loading}
              onClick={() => startExam('cat')}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-4 h-4" />
              {isZh ? '启动 CAT 模考' : 'Start CAT Exam'}
            </button>
          </div>
        </div>

        {/* 三大题本：错题本 + 收藏本 + 单词本 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* 错题本摘要卡 */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  {isZh ? '错题本' : 'Mistake Book'}
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {totalMistakes} {isZh ? '题' : 'Total'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-rose-50 border border-rose-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-rose-700">{unmasteredMistakes}</div>
                  <div className="text-[11px] text-rose-700 font-medium">
                    {isZh ? '待攻克' : 'Active'}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-emerald-700">{masteredMistakes}</div>
                  <div className="text-[11px] text-emerald-700 font-medium">
                    {isZh ? '已掌握' : 'Mastered'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-slate-800">{totalMistakes}</div>
                  <div className="text-[11px] text-slate-600 font-medium">
                    {isZh ? '累计' : 'All'}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/mistakes')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                {isZh ? '进入错题本' : 'Open Mistake Book'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={starting || unmasteredMistakes === 0}
                onClick={() => startExam('tutor', { mistakesOnly: true })}
                className="px-3 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {isZh ? '重练' : 'Retry'}
              </button>
            </div>
          </div>

          {/* 收藏本摘要卡 */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-amber-500 fill-amber-400" />
                  {isZh ? '收藏本' : 'Bookmarks'}
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {bookmarkCount} {isZh ? '题' : 'Saved'}
                </span>
              </div>

              <div className="rounded-lg bg-amber-50/70 border border-amber-200 py-3 px-4 flex items-center justify-between">
                <span className="text-xs font-medium text-amber-900">
                  {isZh ? '已收藏题目' : 'Bookmarked Items'}
                </span>
                <span className="text-2xl font-bold text-amber-900">{bookmarkCount}</span>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => navigate('/bookmarks')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-xs font-semibold cursor-pointer"
              >
                {isZh ? '进入收藏本' : 'Open Bookmarks'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={starting || bookmarkCount === 0}
                onClick={() => startExam('tutor', { bookmarksOnly: true })}
                className="px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100 text-[#005A9C] text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {isZh ? '刷题' : 'Practice'}
              </button>
            </div>
          </div>

          {/* 单词本摘要卡 */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <BookA className="w-4 h-4 text-sky-600" />
                  {isZh ? '单词本' : 'Vocabulary Book'}
                </h2>
                <span className="text-xs font-mono text-slate-500">
                  {vocabTotal} {isZh ? '词' : 'Words'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-sky-50 border border-sky-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-sky-800">{vocabUnmastered}</div>
                  <div className="text-[11px] text-sky-700 font-medium">
                    {isZh ? '待背诵' : 'Learning'}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-emerald-700">
                    {Math.max(0, vocabTotal - vocabUnmastered)}
                  </div>
                  <div className="text-[11px] text-emerald-700 font-medium">
                    {isZh ? '已掌握' : 'Mastered'}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/vocabulary')}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
            >
              {isZh ? '进入单词本' : 'Open Vocabulary'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 底部 7:5：八维掌握度雷达图 + 历史记录 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7">
            <ClientNeedsRadarCard mastery={overview?.client_needs_mastery || []} isZh={isZh} />
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
            <h2 className="text-base font-bold text-slate-900 mb-3">
              {isZh ? '历史记录' : 'Exam History'}
            </h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center flex-1 flex items-center justify-center">
                {isZh ? '暂无记录' : 'No sessions yet'}
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {history.map((s) => {
                  const isPractice = s.mode === 'tutor';
                  const fullyCorrect = s.fully_correct_count ?? 0;
                  const passProbPct = Math.round((s.passing_probability ?? 0) * 100);
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {isZh ? MODE_LABEL_ZH[s.mode] || s.mode : MODE_LABEL_EN[s.mode] || s.mode}
                          <span className="ml-1.5 font-normal text-slate-500">#{s.id}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                          <span>{isZh ? `${s.total_answered} 题` : `${s.total_answered} items`}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="w-3 h-3" />
                            {Math.round(s.elapsed_seconds / 60)}m
                          </span>
                          {s.status === 'completed' &&
                            (isPractice ? (
                              <span className="px-1.5 py-0.2 rounded font-semibold bg-blue-50 text-[#005A9C]">
                                {isZh
                                  ? `全对 ${fullyCorrect}/${s.scored_answered}`
                                  : `${fullyCorrect}/${s.scored_answered} correct`}
                              </span>
                            ) : (
                              <>
                                <span
                                  className={`px-1.5 py-0.2 rounded font-semibold ${
                                    s.passing_result === 'pass'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {s.passing_result === 'pass'
                                    ? isZh
                                      ? '通过'
                                      : 'PASS'
                                    : isZh
                                      ? '未通过'
                                      : 'FAIL'}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded font-semibold border ${
                                    LIKELIHOOD_BADGE[s.readiness_level] || LIKELIHOOD_BADGE.pending
                                  }`}
                                >
                                  {isZh
                                    ? LIKELIHOOD_ZH[s.readiness_level] || s.readiness_level
                                    : LIKELIHOOD_EN[s.readiness_level] || s.readiness_level}{' '}
                                  {passProbPct}%
                                </span>
                              </>
                            ))}
                        </div>
                      </div>
                      {s.status === 'completed' ? (
                        <button
                          onClick={() => navigate(`/report/${s.id}`)}
                          className="shrink-0 px-2.5 py-1 rounded-md bg-[#005A9C]/10 hover:bg-[#005A9C]/20 text-[#005A9C] text-[11px] font-semibold cursor-pointer"
                        >
                          {isZh ? '报告' : 'Report'}
                        </button>
                      ) : (
                        <button
                          onClick={() => navigate(`/exam/${s.id}`)}
                          className="shrink-0 px-2.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold cursor-pointer"
                        >
                          {isZh ? '继续' : 'Resume'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};
