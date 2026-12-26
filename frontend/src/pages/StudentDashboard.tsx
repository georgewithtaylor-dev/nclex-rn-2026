import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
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

const READINESS_EN: Record<string, string> = {
  very_high: 'Very High',
  high: 'High',
  borderline: 'Borderline',
  low: 'Low',
  pending: 'Pending',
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
    mode: 'tutor' | 'readiness' | 'cat',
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
      } else if (mode === 'readiness') {
        body.question_count = 85;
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
  const masteredMistakes = overview?.mastered_mistakes ?? Math.max(0, totalMistakes - unmasteredMistakes);
  const bookmarkCount = overview?.bookmark_count ?? 0;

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

        {/* 顶部 4 项核心数据 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <BookOpenCheck className="w-4 h-4 text-[#005A9C]" />
              {isZh ? '累计作答' : 'Questions Answered'}
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview?.total_questions_answered ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {isZh
                ? `已完成 ${overview?.total_sessions_completed ?? 0} 场`
                : `${overview?.total_sessions_completed ?? 0} Completed`}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <Target className="w-4 h-4 text-emerald-600" />
              {isZh ? '综合得分率' : 'Overall Accuracy'}
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview ? `${(overview.overall_accuracy * 100).toFixed(1)}%` : '0.0%'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {isZh
                ? `题库 ${overview?.published_question_count ?? 0} 题`
                : `${overview?.published_question_count ?? 0} Bank Items`}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              {isZh ? '最新能力值 (Theta)' : 'Latest Theta'}
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview ? overview.latest_theta.toFixed(2) : '0.00'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {isZh
                ? overview?.latest_readiness_zh ?? '待评估'
                : READINESS_EN[overview?.latest_readiness ?? 'pending'] ?? 'Pending'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/mistakes')}
            className="text-left bg-white rounded-xl border border-slate-200 hover:border-amber-400 p-4 shadow-sm transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                {isZh ? '待攻克错题' : 'Active Mistakes'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">{unmasteredMistakes}</div>
            <div className="text-xs text-slate-500 mt-1">
              {isZh ? `收藏 ${bookmarkCount} 题` : `${bookmarkCount} Saved`}
            </div>
          </button>
        </div>

        {/* 主入口：左 7 列紧凑双列筛选 + 右 5 列双模考纵向配平，彻底消除空白块 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#005A9C] font-bold">
                  <BookOpenCheck className="w-5 h-5" />
                  {isZh ? '日常练习专区' : 'Daily Practice'}
                </div>
                <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#005A9C]">
                  {isZh
                    ? `${overview?.published_question_count ?? 0} 题`
                    : `${overview?.published_question_count ?? 0} Items`}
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
                      <option key={sp} value={sp}>{sp}</option>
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
                    <option value={150}>{isZh ? '终极挑战 · 150 题' : 'Ultimate Challenge · 150 Items'}</option>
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

          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="flex-1 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-700 font-bold">
                  <Award className="w-5 h-5" />
                  {isZh ? '准备度评估（Readiness）' : 'Readiness Assessment'}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">
                    {isZh ? '85 题' : '85 Items'}
                  </span>
                </div>
              </div>
              <button
                disabled={starting || loading}
                onClick={() => startExam('readiness')}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <Award className="w-4 h-4" />
                {isZh ? '开始 85 题准备度评估' : 'Start 85-Item Readiness'}
              </button>
            </div>

            <div className="flex-1 bg-white rounded-xl border border-indigo-200 p-5 shadow-sm flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-indigo-700 font-bold">
                  <Activity className="w-5 h-5" />
                  {isZh ? '全真 CAT 自适应模考' : 'CAT Adaptive Exam'}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800">
                    {isZh ? '85–150 题' : '85–150 Items'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
                    {isZh ? '5 小时' : '5 hr'}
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
        </div>

        {/* 错题本摘要 + 收藏本摘要 + 历史记录（3 列均衡） */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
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
                  <div className="text-[11px] text-rose-700 font-medium">{isZh ? '待攻克' : 'Active'}</div>
                </div>
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-emerald-700">{masteredMistakes}</div>
                  <div className="text-[11px] text-emerald-700 font-medium">{isZh ? '已掌握' : 'Mastered'}</div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 py-2.5 px-2">
                  <div className="text-lg font-bold text-slate-800">{totalMistakes}</div>
                  <div className="text-[11px] text-slate-600 font-medium">{isZh ? '累计' : 'All'}</div>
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

          {/* 历史考试记录 */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col">
            <h2 className="text-base font-bold text-slate-900 mb-3">
              {isZh ? '历史记录' : 'Exam History'}
            </h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center flex-1 flex items-center justify-center">
                {isZh ? '暂无记录' : 'No sessions yet'}
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {history.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {isZh ? MODE_LABEL_ZH[s.mode] || s.mode : MODE_LABEL_EN[s.mode] || s.mode}
                        <span className="ml-1.5 font-normal text-slate-500">#{s.id}</span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span>{isZh ? `${s.total_answered} 题` : `${s.total_answered} items`}</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" />
                          {Math.round(s.elapsed_seconds / 60)}m
                        </span>
                        {s.status === 'completed' && (
                          <span
                            className={`px-1.5 py-0.2 rounded font-semibold ${
                              s.passing_result === 'pass'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {s.passing_result === 'pass' ? (isZh ? '通过' : 'PASS') : isZh ? '未通过' : 'FAIL'}
                          </span>
                        )}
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
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 8 大类掌握度 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            {isZh ? '8 大类掌握度体检' : '8 Client Needs Mastery'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {overview?.client_needs_mastery.map((item) => {
              const pct = Math.round(item.accuracy * 100);
              const color =
                item.answered_count === 0
                  ? 'bg-slate-300'
                  : pct >= 72
                    ? 'bg-emerald-500'
                    : pct >= 55
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
              return (
                <div key={item.code} className="p-3 rounded-lg border border-slate-100 bg-slate-50/70">
                  <div className="flex items-center justify-between text-sm gap-2">
                    <span className="font-semibold text-slate-800">
                      {isZh ? item.name_zh : item.name_en}
                      <span className="ml-1.5 text-xs font-normal text-slate-500">
                        ({item.target_range})
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-slate-700 shrink-0">
                      {item.answered_count > 0
                        ? `${pct}% · ${isZh ? item.rating_zh : item.rating_en}`
                        : isZh
                          ? '未练到'
                          : 'Not Tested'}
                    </span>
                  </div>
                  <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${color} transition-all`}
                      style={{ width: `${item.answered_count > 0 ? pct : 0}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {isZh
                      ? `${item.name_en} · 已练 ${item.answered_count} 题`
                      : `${item.code} · ${item.answered_count} answered`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Layout>
  );
};
