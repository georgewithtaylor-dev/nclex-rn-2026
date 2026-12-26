import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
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
import type { BlueprintMeta, ExamSessionSummary, MistakeItem, StudentOverview } from '../types';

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
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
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
      const [ov, hist, mis, bp] = await Promise.all([
        apiRequest<StudentOverview>('/api/analytics/student/overview'),
        apiRequest<ExamSessionSummary[]>('/api/exams/history'),
        apiRequest<MistakeItem[]>('/api/analytics/mistakes'),
        apiRequest<BlueprintMeta>('/api/blueprint'),
      ]);
      setOverview(ov);
      setHistory(hist);
      setMistakes(mis);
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
    options?: { mistakesOnly?: boolean; weakAreasOnly?: boolean }
  ) => {
    setError('');
    setStarting(true);
    try {
      const body: Record<string, any> = { mode };
      if (mode === 'tutor') {
        body.question_count = tutorCount;
        body.mistakes_only = Boolean(options?.mistakesOnly);
        body.weak_areas_only = Boolean(options?.weakAreasOnly);
        if (!options?.mistakesOnly && !options?.weakAreasOnly) {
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              {isZh ? '待攻克错题' : 'Active Mistakes'}
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview?.unmastered_mistakes ?? 0}
            </div>
          </div>
        </div>

        {/* 三大入口卡片 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#005A9C] font-semibold">
                <BookOpenCheck className="w-5 h-5" />
                {isZh ? '日常练习专区' : 'Daily Practice'}
              </div>

              <div className="mt-4 space-y-2.5 text-sm">
                <div>
                  <label className="text-xs text-slate-500">
                    {isZh ? '按考试大纲test plan子类筛选' : 'Filter by Test Plan Subcategory'}
                  </label>
                  <select
                    value={selectedCN}
                    onChange={(e) => setSelectedCN(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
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
                  <label className="text-xs text-slate-500">
                    {isZh ? '按临床专科筛选' : 'Filter by Specialty'}
                  </label>
                  <select
                    value={selectedSpecialty}
                    onChange={(e) => setSelectedSpecialty(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">{isZh ? '全部专科' : 'All Specialties'}</option>
                    {overview?.available_specialties?.map((sp) => (
                      <option key={sp} value={sp}>{sp}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">
                    {isZh ? '练习题量' : 'Question Count'}
                  </label>
                  <select
                    value={tutorCount}
                    onChange={(e) => setTutorCount(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value={10}>{isZh ? '10 题' : '10 Items'}</option>
                    <option value={25}>{isZh ? '25 题' : '25 Items'}</option>
                    <option value={50}>{isZh ? '50 题' : '50 Items'}</option>
                    <option value={85}>{isZh ? '85 题' : '85 Items'}</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                disabled={starting || loading}
                onClick={() => startExam('tutor')}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {isZh ? '开始刷题' : 'Start Practice'}
              </button>
              <button
                disabled={starting || (overview?.unmastered_mistakes ?? 0) === 0}
                onClick={() => startExam('tutor', { mistakesOnly: true })}
                className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-medium transition cursor-pointer disabled:opacity-40"
                title={isZh ? '重练错题' : 'Retry Mistakes'}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center gap-2 text-emerald-700 font-semibold">
              <Award className="w-5 h-5" />
              {isZh ? '准备度评估（Readiness）' : 'Readiness Assessment'}
            </div>
            <button
              disabled={starting || loading}
              onClick={() => startExam('readiness')}
              className="mt-6 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Award className="w-4 h-4" />
              {isZh ? '开始 85 题准备度评估' : 'Start 85-Item Readiness'}
            </button>
          </div>

          <div className="bg-white rounded-xl border-2 border-[#005A9C]/30 p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-center gap-2 text-indigo-700 font-semibold">
              <Activity className="w-5 h-5" />
              {isZh ? '全真 CAT 自适应模考' : 'CAT Adaptive Exam'}
            </div>
            <button
              disabled={starting || loading}
              onClick={() => startExam('cat')}
              className="mt-6 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-4 h-4" />
              {isZh ? '启动 CAT 模考' : 'Start CAT Exam'}
            </button>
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

        {/* 历史考试记录 + 错题本 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">
              {isZh ? '历史记录' : 'Exam History'}
            </h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                {isZh ? '暂无记录' : 'No sessions yet'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {history.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {isZh ? MODE_LABEL_ZH[s.mode] || s.mode : MODE_LABEL_EN[s.mode] || s.mode}
                        <span className="ml-2 text-xs font-normal text-slate-500">#{s.id}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                        <span>{isZh ? `${s.total_answered} 题` : `${s.total_answered} items`}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {Math.round(s.elapsed_seconds / 60)} {isZh ? '分钟' : 'min'}
                        </span>
                        {s.status === 'completed' && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-medium ${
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
                        )}
                      </div>
                    </div>
                    {s.status === 'completed' ? (
                      <button
                        onClick={() => navigate(`/report/${s.id}`)}
                        className="px-3 py-1.5 rounded-lg bg-[#005A9C]/10 hover:bg-[#005A9C]/20 text-[#005A9C] text-xs font-semibold cursor-pointer"
                      >
                        {isZh ? '报告' : 'Report'}
                      </button>
                    ) : (
                      <button
                        onClick={() => navigate(`/exam/${s.id}`)}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                      >
                        {isZh ? '继续' : 'Resume'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900">
                {isZh ? '错题本' : 'Mistake Log'}
              </h2>
              {(overview?.unmastered_mistakes ?? 0) > 0 && (
                <button
                  onClick={() => startExam('tutor', { mistakesOnly: true })}
                  className="text-xs px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold cursor-pointer"
                >
                  {isZh ? '重练错题' : 'Retry All'}
                </button>
              )}
            </div>
            {mistakes.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                {isZh ? '暂无错题' : 'No mistakes yet'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {mistakes.map((m) => (
                  <div key={m.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
                    <div className="flex items-center justify-between text-xs mb-1 gap-2">
                      <span className="font-semibold text-slate-800">
                        {m.code} · {isZh ? m.client_needs_zh : m.client_needs_code}
                      </span>
                      {m.is_mastered ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {isZh ? '已掌握' : 'Mastered'}
                        </span>
                      ) : (
                        <span className="text-rose-600 font-medium shrink-0">
                          {m.last_earned_score}/{m.max_score}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{m.stem_preview}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};
