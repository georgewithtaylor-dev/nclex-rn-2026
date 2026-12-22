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
import { ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Layout } from '../components/Layout';
import { RationalePanel } from '../components/RationalePanel';
import type { ExamReport } from '../types';

export const ExamReportPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [report, setReport] = useState<ExamReport | null>(null);
  const [expandedSeq, setExpandedSeq] = useState<number | null>(1);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<ExamReport>(`/api/exams/${sessionId}/report`)
      .then((res) => setReport(res))
      .catch((err: any) => setError(err.message || '加载报告失败'));
  }, [sessionId]);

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
        <div className="py-16 text-center text-slate-500">正在生成 CPR 考评诊断报告...</div>
      </Layout>
    );
  }

  const { session, ability_curve, client_needs_breakdown, cjmm_breakdown, items } = report;
  const isPass = session.passing_result === 'pass';

  return (
    <Layout>
      <div className="space-y-6">
        <button
          onClick={() => navigate('/student')}
          className="inline-flex items-center gap-1.5 text-sm text-[#005A9C] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          返回学员备考中心
        </button>

        {/* 结论卡片 */}
        <div
          className={`rounded-2xl border p-6 shadow-sm ${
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
                  {isPass ? '模拟判定：通过（PASS）' : '模拟判定：未通过（FAIL）'}
                </h1>
                <p className="text-sm text-slate-700 mt-0.5">
                  准备度评级：<strong>{session.readiness_label_zh}</strong> · {session.stop_reason_zh}
                </p>
              </div>
            </div>

            <div className="flex gap-6 text-center">
              <div>
                <div className="text-xs text-slate-500">总得分率</div>
                <div className="text-xl font-bold text-slate-900">
                  {(session.accuracy * 100).toFixed(1)}%
                </div>
                <div className="text-xs text-slate-500">
                  {session.total_earned} / {session.total_possible} 分
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">最终能力值 (Theta)</div>
                <div className="text-xl font-bold text-slate-900">{session.current_theta.toFixed(2)}</div>
                <div className="text-xs text-slate-500">标准误 ±{session.current_se.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">平均每题耗时</div>
                <div className="text-xl font-bold text-slate-900">{session.avg_time_seconds}s</div>
                <div className="text-xs text-slate-500">共 {session.total_answered} 题</div>
              </div>
            </div>
          </div>
        </div>

        {/* 能力波动折线图 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-1">
            能力估算波动曲线（Theta 对照红色及格线 0.00）
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            折线位于红线（0.00）上方越稳，说明你的水平越稳高于官方及格标准。
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={ability_curve} margin={{ top: 10, right: 20, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="sequence_num" label={{ value: '题号', position: 'insideBottomRight', offset: -2 }} />
                <YAxis domain={[-2.5, 2.5]} />
                <Tooltip formatter={(val: number) => [val.toFixed(3), '能力估值 (Theta)']} />
                <ReferenceLine y={0} stroke="#dc2626" strokeDasharray="6 4" label={{ value: '及格线 0.0', fill: '#dc2626', fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="theta"
                  stroke="#005A9C"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2026 大纲 8 子类体检表 + CJMM 6 步诊断 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">2026 大纲 8 大子类表现（CPR）</h2>
            <div className="space-y-3">
              {client_needs_breakdown.map((row) => {
                const pct = Math.round(row.accuracy * 100);
                const badgeClass =
                  row.item_count === 0
                    ? 'bg-slate-100 text-slate-500'
                    : pct >= 72
                      ? 'bg-emerald-100 text-emerald-800'
                      : pct >= 55
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800';
                return (
                  <div key={row.code} className="p-3 rounded-lg border border-slate-100 bg-slate-50/70">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        {row.name_zh} <span className="text-xs text-slate-500">({row.target_range})</span>
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded font-semibold ${badgeClass}`}>
                        {row.item_count > 0 ? `${pct}% · ${row.rating_zh}` : '未测到'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      得分 {row.earned_score} / {row.max_score} · {row.item_count} 题
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">NGN 临床判断 6 步（CJMM）诊断</h2>
            <div className="space-y-3">
              {cjmm_breakdown.map((row) => {
                const pct = Math.round(row.accuracy * 100);
                return (
                  <div key={row.code} className="p-3 rounded-lg border border-slate-100 bg-slate-50/70">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">
                        Step {row.step} · {row.name_zh}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {row.item_count > 0 ? `${pct}% (${row.earned_score}/${row.max_score})` : '未测到'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#005A9C]"
                        style={{ width: `${row.item_count > 0 ? pct : 0}%` }}
                      />
                    </div>
                    <div className="text-xs text-slate-500 mt-1">{row.name_en}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 逐题复盘与双语三合一解析 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900 mb-3">逐题复盘（支持一键切换中文解析）</h2>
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
                      <span className="font-bold text-sm text-[#005A9C]">第 {it.sequence_num} 题</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                        {it.item_type_zh}
                      </span>
                      <span className="text-xs text-slate-500">{it.code}</span>
                      {it.is_slow && (
                        <span className="inline-flex items-center gap-0.5 text-xs text-amber-700">
                          <Clock className="w-3 h-3" /> 耗时较长
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs">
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
                    <div className="p-4 border-t border-slate-200 bg-white">
                      <p className="text-sm font-medium text-slate-900 leading-relaxed mb-3">
                        {it.stem_en}
                      </p>
                      <RationalePanel
                        rationale={it.rationale}
                        earnedScore={it.earned_score}
                        maxScore={it.max_score}
                        isFullyCorrect={it.is_fully_correct}
                        scoringRule={it.scoring_rule}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Layout>
  );
};
