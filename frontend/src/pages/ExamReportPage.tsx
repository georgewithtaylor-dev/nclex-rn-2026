import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  Bookmark,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Printer,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { EhrContentRenderer } from '../components/EhrContentRenderer';
import { Layout } from '../components/Layout';
import { NursingTimeText } from '../components/NursingTimeText';
import { QuestionMediaViewer } from '../components/QuestionMediaViewer';
import { RationalePanel } from '../components/RationalePanel';
import { SelectionTranslator } from '../components/SelectionTranslator';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { ExamReport, ExamSessionSummary } from '../types';

const READINESS_EN: Record<string, string> = {
  very_high: 'Very High',
  high: 'High',
  borderline: 'Borderline',
  low: 'Low',
  pending: 'Pending',
};

export const ExamReportPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang } = useLanguage();
  const isZh = lang === 'zh';

  const [report, setReport] = useState<ExamReport | null>(null);
  const [expandedSeq, setExpandedSeq] = useState<number | null>(1);
  const [error, setError] = useState('');
  const [startingDrill, setStartingDrill] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    apiRequest<ExamReport>(`/api/exams/${sessionId}/report`)
      .then((res) => setReport(res))
      .catch((err: any) => setError(err.message || (isZh ? '加载报告失败' : 'Failed to load report')));
    apiRequest<{ question_ids: number[] }>('/api/bookmarks/ids')
      .then((res) => setBookmarkedIds(new Set(res.question_ids || [])))
      .catch(() => {});
  }, [sessionId]);

  const toggleBookmark = async (e: React.MouseEvent, questionId: number) => {
    e.stopPropagation();
    const isSaved = bookmarkedIds.has(questionId);
    try {
      if (isSaved) {
        await apiRequest(`/api/bookmarks/${questionId}`, { method: 'DELETE' });
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          next.delete(questionId);
          return next;
        });
      } else {
        await apiRequest(`/api/bookmarks/${questionId}`, { method: 'POST' });
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          next.add(questionId);
          return next;
        });
      }
    } catch (err: any) {
      setError(err.message || (isZh ? '收藏操作失败' : 'Bookmark failed'));
    }
  };

  if (error) {
    return (
      <Layout>
        <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-700">{error}</div>
      </Layout>
    );
  }
  if (!report) {
    return (
      <Layout>
        <div className="py-16 text-center text-slate-500">
          {isZh ? '正在生成报告...' : 'Generating report...'}
        </div>
      </Layout>
    );
  }

  const { session, ability_curve, client_needs_breakdown, cjmm_breakdown, items } = report;
  const isPractice = session.mode === 'tutor';
  const isPass = session.passing_result === 'pass';
  const passProb = session.passing_probability ?? 0;
  const likelihoodLevel = session.likelihood_level || session.readiness_level;
  const fullyCorrectCount =
    session.fully_correct_count ?? items.filter((it) => !it.is_pretest && it.is_fully_correct).length;
  const itemCount = session.item_count ?? items.filter((it) => !it.is_pretest).length;
  const likelihoodTiers = [
    { key: 'low', labelEn: 'Low', labelZh: '把握偏低', range: '< 40%', activeCls: 'bg-rose-600 text-white border-rose-600' },
    { key: 'borderline', labelEn: 'Borderline', labelZh: '临界水平', range: '40–64%', activeCls: 'bg-amber-500 text-white border-amber-500' },
    { key: 'high', labelEn: 'High', labelZh: '较高把握', range: '65–84%', activeCls: 'bg-sky-600 text-white border-sky-600' },
    { key: 'very_high', labelEn: 'Very High', labelZh: '极高把握', range: '≥ 85%', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
  ];
  const backPath = user?.role === 'teacher' ? '/teacher' : '/student';
  const backLabel =
    user?.role === 'teacher'
      ? isZh
        ? '返回教研后台'
        : 'Back to Teacher Portal'
      : isZh
        ? '返回学员中心'
        : 'Back to Dashboard';

  const testedCN = client_needs_breakdown.filter((r) => r.item_count > 0);
  const weakestCN = testedCN.length
    ? [...testedCN].sort((a, b) => a.accuracy - b.accuracy)[0]
    : null;

  const startWeakDrill = async () => {
    if (!weakestCN) return;
    setStartingDrill(true);
    try {
      const created = await apiRequest<ExamSessionSummary>('/api/exams', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'tutor',
          question_count: 10,
          client_needs_codes: [weakestCN.code],
        }),
      });
      navigate(`/exam/${created.id}`);
    } catch (err: any) {
      setError(err.message || (isZh ? '启动强化失败' : 'Failed to start drill'));
    } finally {
      setStartingDrill(false);
    }
  };

  return (
    <Layout>
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => navigate(backPath)}
            className="inline-flex items-center gap-1.5 text-sm text-[#005A9C] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {backLabel}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'student' && weakestCN && (
              <button
                disabled={startingDrill}
                onClick={startWeakDrill}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {isZh ? `强化「${weakestCN.name_zh}」10 题` : `Drill ${weakestCN.code} (10)`}
              </button>
            )}
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {isZh ? '打印 / 导出 PDF' : 'Print / PDF'}
            </button>
          </div>
        </div>

        {/* 结论卡片：练习模式仅展示做题总结，CAT 模考展示真考 PASS/FAIL 与四档贝叶斯通过概率 */}
        {isPractice ? (
          <div className="print-card rounded-2xl border p-6 shadow-sm bg-blue-50/70 border-blue-200">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BookOpenCheck className="w-10 h-10 text-[#005A9C]" />
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {isZh ? '日常练习完成总结' : 'Practice Session Summary'}
                  </h1>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {isZh ? '日常练习不评判通过与否，仅记录每题对错' : 'Practice records item accuracy only (no PASS/FAIL)'}
                  </p>
                </div>
              </div>

              <div className="flex gap-6 text-center">
                <div>
                  <div className="text-xs text-slate-500">{isZh ? '全对题数' : 'Fully Correct'}</div>
                  <div className="text-xl font-bold text-slate-900">
                    {fullyCorrectCount} / {itemCount}
                  </div>
                  <div className="text-xs text-slate-500">
                    {itemCount > 0 ? `${((fullyCorrectCount / itemCount) * 100).toFixed(1)}%` : '0.0%'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{isZh ? 'NGN 部分得分' : 'NGN Points'}</div>
                  <div className="text-xl font-bold text-slate-900">
                    {session.total_earned} / {session.total_possible}
                  </div>
                  <div className="text-xs text-slate-500">{(session.accuracy * 100).toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{isZh ? '平均耗时' : 'Avg Time'}</div>
                  <div className="text-xl font-bold text-slate-900">{session.avg_time_seconds}s</div>
                  <div className="text-xs text-slate-500">
                    {session.total_answered} {isZh ? '题' : 'items'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`print-card rounded-2xl border p-6 shadow-sm space-y-5 ${
              isPass ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {isPass ? (
                  <CheckCircle2 className="w-10 h-10 text-emerald-600" />
                ) : (
                  <XCircle className="w-10 h-10 text-rose-600" />
                )}
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    {isPass ? (isZh ? 'PASS（通过）' : 'PASS') : isZh ? 'FAIL（未通过）' : 'FAIL'}
                  </h1>
                  <p className="text-sm text-slate-700 mt-0.5 font-medium">
                    {isZh
                      ? session.likelihood_label_zh || session.readiness_label_zh
                      : READINESS_EN[likelihoodLevel] ?? likelihoodLevel}
                  </p>
                  {session.stop_reason_zh && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isZh ? session.stop_reason_zh : session.stop_reason}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-center">
                <div>
                  <div className="text-xs text-slate-500">{isZh ? '通过概率' : 'Pass Prob'}</div>
                  <div className="text-xl font-bold text-slate-900">
                    {(passProb * 100).toFixed(1)}%
                  </div>
                  <div className="text-xs text-slate-500">
                    {isZh ? '后验贝叶斯' : 'Posterior IRT'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Theta</div>
                  <div className="text-xl font-bold text-slate-900">{session.current_theta.toFixed(2)}</div>
                  <div className="text-xs text-slate-500">±{session.current_se.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{isZh ? 'NGN 得分' : 'NGN Points'}</div>
                  <div className="text-xl font-bold text-slate-900">
                    {session.total_earned} / {session.total_possible}
                  </div>
                  <div className="text-xs text-slate-500">
                    {isZh ? `全对 ${fullyCorrectCount}/${itemCount}` : `${fullyCorrectCount}/${itemCount} exact`}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">{isZh ? '平均耗时' : 'Avg Time'}</div>
                  <div className="text-xl font-bold text-slate-900">{session.avg_time_seconds}s</div>
                  <div className="text-xs text-slate-500">
                    {session.total_answered} {isZh ? '题' : 'items'}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {likelihoodTiers.map((tier) => {
                const active = likelihoodLevel === tier.key;
                return (
                  <div
                    key={tier.key}
                    className={`rounded-lg border px-2.5 py-2 text-center text-xs transition ${
                      active
                        ? `${tier.activeCls} font-bold shadow-sm`
                        : 'bg-white/70 border-slate-200 text-slate-500'
                    }`}
                  >
                    <div>{isZh ? tier.labelZh : tier.labelEn}</div>
                    <div className={`text-[10px] mt-0.5 ${active ? 'text-white/90' : 'text-slate-400'}`}>
                      {tier.range}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 能力波动折线图（仅 CAT / 评估模式展示） */}
        {!isPractice && (
        <div className="print-card bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            {isZh ? '能力曲线 (Theta / 95% CI)' : 'Ability Curve (Theta / 95% CI)'}
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={ability_curve} margin={{ top: 10, right: 20, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="sequence_num" />
                <YAxis domain={[-3.0, 3.0]} />
                <Tooltip
                  formatter={(val: number, name: string) => {
                    const labels: Record<string, string> = isZh
                      ? { theta: 'Theta', ci_high: '95% 上限', ci_low: '95% 下限' }
                      : { theta: 'Theta', ci_high: '95% CI High', ci_low: '95% CI Low' };
                    return [val.toFixed(3), labels[name] || name];
                  }}
                />
                <ReferenceLine y={0} stroke="#dc2626" strokeDasharray="6 4" label={{ value: '0.0', fill: '#dc2626', fontSize: 12 }} />
                <Line type="monotone" dataKey="ci_high" stroke="#93c5fd" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="ci_low" stroke="#93c5fd" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
                <Line type="monotone" dataKey="theta" stroke="#005A9C" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        )}

        {/* 8 大子类与 CJMM 6 步 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="print-card bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">
              {isPractice
                ? isZh
                  ? '8 大子类得分情况'
                  : 'Client Needs Breakdown'
                : isZh
                  ? '8 大子类表现（CPR）'
                  : 'Client Needs Breakdown (CPR)'}
            </h2>
            <div className="space-y-3">
              {client_needs_breakdown.map((row) => {
                const pct = Math.round(row.accuracy * 100);
                const badgeClass =
                  row.item_count === 0
                    ? 'bg-slate-100 text-slate-500'
                    : isPractice
                      ? 'bg-blue-50 text-[#005A9C]'
                      : pct >= 72
                        ? 'bg-emerald-100 text-emerald-800'
                        : pct >= 55
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800';
                return (
                  <div key={row.code} className="p-3 rounded-lg border border-slate-100 bg-slate-50/70">
                    <div className="flex items-center justify-between text-sm gap-2">
                      <span className="font-medium text-slate-800">
                        {isZh ? row.name_zh : row.name_en}{' '}
                        <span className="text-xs text-slate-500">({row.target_range})</span>
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold shrink-0 ${badgeClass}`}>
                        {row.item_count > 0
                          ? isPractice
                            ? `${pct}%`
                            : `${pct}% · ${isZh ? row.rating_zh : row.rating_en}`
                          : isZh
                            ? '未测到'
                            : 'N/A'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {row.earned_score} / {row.max_score} · {row.item_count} {isZh ? '题' : 'items'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="print-card bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">
              {isZh ? 'CJMM 6 步诊断' : 'CJMM 6-Step Breakdown'}
            </h2>
            <div className="space-y-3">
              {cjmm_breakdown.map((row) => {
                const pct = Math.round(row.accuracy * 100);
                return (
                  <div key={row.code} className="p-3 rounded-lg border border-slate-100 bg-slate-50/70">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        Step {row.step} · {isZh ? row.name_zh : row.name_en}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {row.item_count > 0 ? `${pct}% (${row.earned_score}/${row.max_score})` : isZh ? '未测到' : 'N/A'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#005A9C]" style={{ width: `${row.item_count > 0 ? pct : 0}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 逐题复盘 */}
        <div className="print-card bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">
            {isZh ? '逐题复盘' : 'Item Review'}
          </h2>
          <div className="space-y-3">
            {items.map((it) => {
              const isOpen = expandedSeq === it.sequence_num;
              return (
                <div key={it.sequence_num} className="rounded-xl border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedSeq(isOpen ? null : it.sequence_num)}
                    className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-sm text-[#005A9C]">
                        {isZh ? `第 ${it.sequence_num} 题` : `Item ${it.sequence_num}`}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                        {isZh ? it.item_type_zh : it.item_type.replace(/_/g, ' ')}
                      </span>
                      <span className="text-xs text-slate-500">{it.code}</span>
                      {it.is_slow && (
                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-700">
                          <Clock className="w-3 h-3" /> {isZh ? '偏慢' : 'Slow'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 text-xs">
                      <button
                        type="button"
                        onClick={(e) => toggleBookmark(e, it.question_id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition cursor-pointer ${
                          bookmarkedIds.has(it.question_id)
                            ? 'bg-amber-100 border-amber-300 text-amber-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Bookmark
                          className={`w-3 h-3 ${
                            bookmarkedIds.has(it.question_id) ? 'fill-amber-500 text-amber-600' : ''
                          }`}
                        />
                        {bookmarkedIds.has(it.question_id)
                          ? isZh
                            ? '已收藏'
                            : 'Saved'
                          : isZh
                            ? '收藏'
                            : 'Save'}
                      </button>
                      <span className="text-slate-500">{it.time_spent_seconds}s</span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded ${
                          it.is_fully_correct
                            ? 'bg-emerald-100 text-emerald-800'
                            : it.earned_score > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {it.earned_score} / {it.max_score}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="p-4 border-t border-slate-200 bg-white space-y-4">
                      {it.ehr_tabs && it.ehr_tabs.length > 0 && (
                        <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 overflow-x-auto">
                          {it.ehr_tabs.map((tab) => (
                            <div key={tab.tab_name} className="space-y-1">
                              <div className="text-xs font-bold text-[#005A9C]">{tab.tab_name}</div>
                              <EhrContentRenderer content={tab.content} table={(tab as any)?.table} />
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-sm font-medium text-slate-900 leading-relaxed">
                        <NursingTimeText text={it.stem_en} />
                      </p>
                      <QuestionMediaViewer media={it.content?.media} />
                      <RationalePanel
                        rationale={it.rationale}
                        earnedScore={it.earned_score}
                        maxScore={it.max_score}
                        isFullyCorrect={it.is_fully_correct}
                        scoringRule={it.scoring_rule}
                        defaultLang={lang}
                        itemType={it.item_type}
                        content={it.content}
                        answerKey={it.answer_key}
                        userResponse={it.response}
                        clientNeedsCode={it.client_needs_code}
                        specialty={it.specialty}
                        cjmmStep={it.cjmm_step}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <SelectionTranslator enabled={true} />
    </Layout>
  );
};
