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
import type { BlueprintMeta, ExamSessionSummary, MistakeItem, StudentOverview } from '../types';

const MODE_LABEL: Record<string, string> = {
  tutor: '教学刷题（Tutor）',
  readiness: '准备度评估（Readiness）',
  cat: 'CAT 自适应模考',
};

export const StudentDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<StudentOverview | null>(null);
  const [history, setHistory] = useState<ExamSessionSummary[]>([]);
  const [mistakes, setMistakes] = useState<MistakeItem[]>([]);
  const [blueprint, setBlueprint] = useState<BlueprintMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 教学模式配置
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
      setError(err.message || '数据加载失败');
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
      setError(err.message || '开考失败');
    } finally {
      setStarting(false);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">学员备考中心</h1>
            <p className="text-sm text-slate-600 mt-1">
              对齐 NCSBN 2026 年 4 月版考试大纲 · 当前已发布题库：
              <span className="font-semibold text-[#005A9C]">
                {overview?.published_question_count ?? '-'} 道原创题
              </span>
              {typeof overview?.published_case_study_count === 'number' &&
                `（含 ${overview.published_case_study_count} 组 6 题 NGN 连贯病例）`}
            </p>
          </div>
          <button
            disabled={starting || loading}
            onClick={() => startExam('tutor', { weakAreasOnly: true })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow-sm transition cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            智能补弱专练（{tutorCount} 题）
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {/* 顶部关键指标卡片 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <BookOpenCheck className="w-4 h-4 text-[#005A9C]" />
              累计作答计分题
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview?.total_questions_answered ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              已完成场次：{overview?.total_sessions_completed ?? 0}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <Target className="w-4 h-4 text-emerald-600" />
              综合得分率
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview ? `${(overview.overall_accuracy * 100).toFixed(1)}%` : '0.0%'}
            </div>
            <div className="text-xs text-slate-500 mt-1">含 NGN 部分给分计算</div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <TrendingUp className="w-4 h-4 text-indigo-600" />
              最新能力估值 (Theta)
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview ? overview.latest_theta.toFixed(2) : '0.00'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              及格基准线 0.00 · {overview?.latest_readiness_zh ?? '待评估'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              待攻克错题
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-2">
              {overview?.unmastered_mistakes ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1">重练拿满分自动移出</div>
          </div>
        </div>

        {/* 三大考试模式入口 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 日常教学刷题 */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#005A9C] font-semibold">
                <BookOpenCheck className="w-5 h-5" />
                日常教学刷题（Tutor Mode）
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                边做边看 UWorld + Kaplan + Archer 三合一解析，支持一键切换中文解析、计算器与右键排除。
              </p>

              <div className="mt-4 space-y-2.5 text-sm">
                <div>
                  <label className="text-xs text-slate-500">按 2026 大纲子类筛选</label>
                  <select
                    value={selectedCN}
                    onChange={(e) => setSelectedCN(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">全部 8 大子类（均衡抽题）</option>
                    {blueprint?.client_needs.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name_zh}（{c.code}）
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">按临床专科筛选</label>
                  <select
                    value={selectedSpecialty}
                    onChange={(e) => setSelectedSpecialty(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="">全部专科</option>
                    {overview?.available_specialties?.map((sp) => (
                      <option key={sp} value={sp}>{sp}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-500">练习题量</label>
                  <select
                    value={tutorCount}
                    onChange={(e) => setTutorCount(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value={10}>10 题（日常一练）</option>
                    <option value={25}>25 题（进阶专练）</option>
                    <option value={50}>50 题（强化训练）</option>
                    <option value={85}>85 题（全长刷题）</option>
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
                开始刷题
              </button>
              <button
                disabled={starting || (overview?.unmastered_mistakes ?? 0) === 0}
                onClick={() => startExam('tutor', { mistakesOnly: true })}
                className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-medium transition cursor-pointer disabled:opacity-40"
                title="只练未掌握错题"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 准备度评估 */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-emerald-700 font-semibold">
                <Award className="w-5 h-5" />
                准备度评估（Readiness）
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                仿 Archer Review 85 题准备度模考：按 2026 大纲官方比例均衡抽题并穿插完整 NGN 病例，交卷后统一看通过把握评级与 PDF 成绩单。
              </p>
              <ul className="mt-4 text-xs text-slate-600 space-y-1.5">
                <li>• 100% 英文界面，配计算器、荧光笔与右键删除线</li>
                <li>• 提交后不可退回修改上一题</li>
                <li>• 交卷生成 4 档通过把握（极高/高/临界/偏低）</li>
              </ul>
            </div>
            <button
              disabled={starting || loading}
              onClick={() => startExam('readiness')}
              className="mt-4 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Award className="w-4 h-4" />
              开始 85 题准备度评估
            </button>
          </div>

          {/* 全真 CAT 自适应模考 */}
          <div className="bg-white rounded-xl border-2 border-[#005A9C]/30 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-indigo-700 font-semibold">
                <Activity className="w-5 h-5" />
                全真 CAT 自适应模考
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                核心 IRT/PCM 算法实时根据你的答题表现动态调整难度（遇强则强、遇弱则弱），穿插 3 组共 18 道 NGN 连贯病例，严格按 85–150 题 / 95% 置信区间 / 5 小时停考。
              </p>
              <ul className="mt-4 text-xs text-slate-600 space-y-1.5">
                <li>• 作答过程绝不泄露答案与当前能力值</li>
                <li>• 考完输出带置信区间的能力曲线图（对照及格线）</li>
                <li>• 支持 Pause 暂停、超时自动交卷</li>
              </ul>
            </div>
            <button
              disabled={starting || loading}
              onClick={() => startExam('cat')}
              className="mt-4 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-4 h-4" />
              启动 CAT 全真模考
            </button>
          </div>
        </div>

        {/* 2026 大纲 8 子类掌握度 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            2026 年 4 月大纲 8 大类掌握度体检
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
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-800">
                      {item.name_zh}
                      <span className="ml-1.5 text-xs font-normal text-slate-500">
                        ({item.target_range})
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-slate-700">
                      {item.answered_count > 0 ? `${pct}% · ${item.rating_zh}` : '未练到'}
                    </span>
                  </div>
                  <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div className={`h-full ${color} transition-all`} style={{ width: `${item.answered_count > 0 ? pct : 0}%` }} />
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {item.name_en} · 已练 {item.answered_count} 题
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 历史考试记录 + 错题本 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">历史练习与模考记录</h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">暂无考试记录，快去上方开启第一场练习吧。</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {history.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {MODE_LABEL[s.mode] || s.mode}
                        <span className="ml-2 text-xs font-normal text-slate-500">#{s.id}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                        <span>已答 {s.total_answered} 题</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {Math.round(s.elapsed_seconds / 60)} 分钟
                        </span>
                        {s.status === 'completed' && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-medium ${
                              s.passing_result === 'pass'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {s.passing_result === 'pass' ? '通过' : '未通过'}
                          </span>
                        )}
                      </div>
                    </div>
                    {s.status === 'completed' ? (
                      <button
                        onClick={() => navigate(`/report/${s.id}`)}
                        className="px-3 py-1.5 rounded-lg bg-[#005A9C]/10 hover:bg-[#005A9C]/20 text-[#005A9C] text-xs font-semibold cursor-pointer"
                      >
                        看考评报告
                      </button>
                    ) : (
                      <button
                        onClick={() => navigate(`/exam/${s.id}`)}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                      >
                        继续答题
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-slate-900">个人错题本</h2>
              {(overview?.unmastered_mistakes ?? 0) > 0 && (
                <button
                  onClick={() => startExam('tutor', { mistakesOnly: true })}
                  className="text-xs px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold cursor-pointer"
                >
                  一键重练错题
                </button>
              )}
            </div>
            {mistakes.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">目前还没有错题，继续保持！</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {mistakes.map((m) => (
                  <div key={m.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-800">
                        {m.code} · {m.client_needs_zh}
                      </span>
                      {m.is_mastered ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> 已掌握
                        </span>
                      ) : (
                        <span className="text-rose-600 font-medium">
                          错 {m.wrong_count} 次 · 上次 {m.last_earned_score}/{m.max_score}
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
