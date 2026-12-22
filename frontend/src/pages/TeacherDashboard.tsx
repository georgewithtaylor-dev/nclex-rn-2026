import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Download,
  Plus,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Layout } from '../components/Layout';
import { RationalePanel } from '../components/RationalePanel';
import type { BlueprintMeta, TeacherOverview, TeacherQuestion } from '../types';

type TabKey = 'overview' | 'questions' | 'students';

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  published: { label: '已发布', cls: 'bg-emerald-100 text-emerald-800' },
  review: { label: '审核中', cls: 'bg-amber-100 text-amber-800' },
  draft: { label: '草稿', cls: 'bg-slate-200 text-slate-700' },
};

export const TeacherDashboard: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('overview');
  const [overview, setOverview] = useState<TeacherOverview | null>(null);
  const [blueprint, setBlueprint] = useState<BlueprintMeta | null>(null);
  const [questions, setQuestions] = useState<TeacherQuestion[]>([]);
  const [filterCN, setFilterCN] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [inspectQ, setInspectQ] = useState<TeacherQuestion | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // JSON 批量导入弹窗
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('{\n  "case_studies": [],\n  "questions": []\n}');

  // 新增学员表单
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('student123');
  const [newCohort, setNewCohort] = useState('2026春季冲刺班');

  const loadOverviewAndBlueprint = async () => {
    try {
      const [ov, bp] = await Promise.all([
        apiRequest<TeacherOverview>('/api/analytics/teacher/overview'),
        apiRequest<BlueprintMeta>('/api/blueprint'),
      ]);
      setOverview(ov);
      setBlueprint(bp);
    } catch (err: any) {
      setError(err.message || '加载总览失败');
    }
  };

  const loadQuestions = async () => {
    try {
      const params = new URLSearchParams();
      if (filterCN) params.set('client_needs_code', filterCN);
      if (filterStatus) params.set('status', filterStatus);
      if (keyword.trim()) params.set('keyword', keyword.trim());
      const qs = await apiRequest<TeacherQuestion[]>(`/api/questions?${params.toString()}`);
      setQuestions(qs);
    } catch (err: any) {
      setError(err.message || '加载题库失败');
    }
  };

  useEffect(() => {
    loadOverviewAndBlueprint();
  }, []);

  useEffect(() => {
    if (tab === 'questions') {
      loadQuestions();
    }
  }, [tab, filterCN, filterStatus]);

  const handleStatusChange = async (qId: number, status: 'draft' | 'review' | 'published') => {
    setError('');
    try {
      await apiRequest(`/api/questions/${qId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice('题目状态已更新');
      await Promise.all([loadQuestions(), loadOverviewAndBlueprint()]);
    } catch (err: any) {
      setError(err.message || '更新状态失败');
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await apiRequest<Record<string, any>>('/api/questions/export-json');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nclex-rn-2026-questions-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('题库 JSON 已导出下载');
    } catch (err: any) {
      setError(err.message || '导出失败');
    }
  };

  const handleImportJson = async () => {
    setError('');
    try {
      const parsed = JSON.parse(importText);
      const res = await apiRequest<{ imported_cases: number; imported_questions: number; errors: any[] }>(
        '/api/questions/import-json',
        { method: 'POST', body: JSON.stringify(parsed) }
      );
      setNotice(
        `导入完成：新增病例 ${res.imported_cases} 组，新增题目 ${res.imported_questions} 道` +
          (res.errors.length > 0 ? `（跳过/错误 ${res.errors.length} 条）` : '')
      );
      setImportOpen(false);
      await Promise.all([loadQuestions(), loadOverviewAndBlueprint()]);
    } catch (err: any) {
      setError(err.message || 'JSON 格式或导入校验失败');
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          display_name: newDisplayName.trim(),
          password: newPassword,
          role: 'student',
          cohort: newCohort.trim() || '默认班级',
        }),
      });
      setNewUsername('');
      setNewDisplayName('');
      setNotice('新学员账号已创建');
      await loadOverviewAndBlueprint();
    } catch (err: any) {
      setError(err.message || '创建学员失败');
    }
  };

  return (
    <Layout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">老师教研管理后台</h1>
            <p className="text-sm text-slate-600 mt-1">
              监控 2026 年 4 月大纲题库覆盖度、审核发布试题、批量导入导出与查看全班学情。
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-medium cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              JSON 批量导入
            </button>
            <button
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" />
              导出题库 JSON
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</div>
        )}
        {notice && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* 标签切换 */}
        <div className="flex gap-2 border-b border-slate-200">
          {[
            { key: 'overview' as TabKey, label: '总览与大纲覆盖', icon: BarChart3 },
            { key: 'questions' as TabKey, label: '题库管理与审核', icon: BookOpen },
            { key: 'students' as TabKey, label: '学员管理', icon: Users },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                tab === key
                  ? 'border-[#005A9C] text-[#005A9C]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* 总览 Tab */}
        {tab === 'overview' && overview && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">题库总题数</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{overview.question_total}</div>
                <div className="text-xs text-slate-500 mt-1">
                  已发布 {overview.question_status_counts.published || 0} · 审核中 {overview.question_status_counts.review || 0} · 草稿 {overview.question_status_counts.draft || 0}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">在册学员人数</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{overview.student_count}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">全班累计完成考试</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{overview.completed_session_count}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">全班模考通过率</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">
                  {(overview.class_pass_rate * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
              <h2 className="text-base font-bold text-slate-900 mb-3">
                2026 年 4 月大纲 8 大子类题库覆盖与全班表现
              </h2>
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 pr-4">大纲子类</th>
                    <th className="py-2.5 px-3">官方占比</th>
                    <th className="py-2.5 px-3">已发布 / 总题数</th>
                    <th className="py-2.5 px-3">全班作答人次</th>
                    <th className="py-2.5 px-3">全班平均得分率</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.client_needs_coverage.map((c) => (
                    <tr key={c.code} className="border-b border-slate-100">
                      <td className="py-2.5 pr-4">
                        <div className="font-semibold text-slate-800">{c.name_zh}</div>
                        <div className="text-xs text-slate-500">{c.name_en} ({c.code})</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{c.target_range}</td>
                      <td className="py-2.5 px-3 font-medium text-[#005A9C]">
                        {c.published_questions} / {c.total_questions}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{c.class_attempts}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {c.class_accuracy !== null ? `${(c.class_accuracy * 100).toFixed(1)}%` : '暂无数据'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 题库管理 Tab */}
        {tab === 'questions' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap gap-3 items-center">
              <select
                value={filterCN}
                onChange={(e) => setFilterCN(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">全部 2026 子类</option>
                {blueprint?.client_needs.map((c) => (
                  <option key={c.code} value={c.code}>{c.name_zh}</option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">全部状态</option>
                <option value="published">已发布</option>
                <option value="review">审核中</option>
                <option value="draft">草稿</option>
              </select>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜编号/题干关键词..."
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm flex-1 min-w-[200px]"
              />
              <button
                onClick={loadQuestions}
                className="px-4 py-1.5 rounded-lg bg-[#005A9C] text-white text-sm font-medium cursor-pointer"
              >
                筛选
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4">编号</th>
                    <th className="py-2.5 px-3">子类 / 专科</th>
                    <th className="py-2.5 px-3">题型</th>
                    <th className="py-2.5 px-3">难度</th>
                    <th className="py-2.5 px-3">状态</th>
                    <th className="py-2.5 px-4">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map((q) => {
                    const badge = STATUS_BADGE[q.status] || STATUS_BADGE.draft;
                    return (
                      <tr key={q.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800">{q.code}</td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-800">{q.client_needs_code}</div>
                          <div className="text-xs text-slate-500">{q.specialty}</div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700">{q.item_type}</td>
                        <td className="py-3 px-3 font-mono text-xs">{q.difficulty.toFixed(1)}</td>
                        <td className="py-3 px-3">
                          <select
                            value={q.status}
                            onChange={(e) => handleStatusChange(q.id, e.target.value as any)}
                            className={`text-xs font-semibold px-2 py-1 rounded border-0 cursor-pointer ${badge.cls}`}
                          >
                            <option value="draft">草稿</option>
                            <option value="review">审核中</option>
                            <option value="published">已发布</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => setInspectQ(q)}
                            className="text-xs text-[#005A9C] hover:underline font-medium cursor-pointer"
                          >
                            查看题目与解析
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 学员管理 Tab */}
        {tab === 'students' && overview && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
              <h2 className="text-base font-bold text-slate-900 mb-3">学员名单与备考进度</h2>
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3">姓名 / 用户名</th>
                    <th className="py-2 px-3">班级</th>
                    <th className="py-2 px-3">完成场次</th>
                    <th className="py-2 px-3">综合得分率</th>
                    <th className="py-2 px-3">最新准备度</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.students.map((stu) => (
                    <tr key={stu.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-800">{stu.display_name}</div>
                        <div className="text-xs text-slate-500">@{stu.username}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{stu.cohort}</td>
                      <td className="py-2.5 px-3">{stu.completed_sessions}</td>
                      <td className="py-2.5 px-3 font-medium">
                        {(stu.overall_accuracy * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-700">{stu.latest_readiness_zh}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleCreateStudent}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3 h-fit"
            >
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-[#005A9C]" />
                添加新学员账号
              </h2>
              <div>
                <label className="text-xs text-slate-600">登录用户名</label>
                <input
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  placeholder="例如：zhangsan"
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">学员姓名</label>
                <input
                  required
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  placeholder="例如：张同学"
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">初始密码（至少 6 位）</label>
                <input
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">所属班级</label>
                <input
                  value={newCohort}
                  onChange={(e) => setNewCohort(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-semibold cursor-pointer"
              >
                创建学员账号
              </button>
            </form>
          </div>
        )}
      </div>

      {/* 题目预览弹窗 */}
      {inspectQ && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <div>
                <span className="font-mono text-sm font-bold text-[#005A9C]">{inspectQ.code}</span>
                <span className="ml-2 text-xs text-slate-500">
                  {inspectQ.client_needs_code} · {inspectQ.item_type} · 难度 {inspectQ.difficulty}
                </span>
              </div>
              <button onClick={() => setInspectQ(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm font-medium text-slate-900 leading-relaxed mb-2">{inspectQ.stem_en}</p>
            <div className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded font-mono mb-3">
              Answer Key: {JSON.stringify(inspectQ.answer_key_json)}
            </div>
            <RationalePanel rationale={inspectQ.rationale_json} scoringRule={inspectQ.scoring_rule} defaultLang="zh" />
          </div>
        </div>
      )}

      {/* JSON 批量导入弹窗 */}
      {importOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">批量导入题库 JSON</h3>
              <button onClick={() => setImportOpen(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-slate-600">
              粘贴符合 2026 大纲规范的 JSON（可先点击右上角“导出题库 JSON”参考标准字段格式）。
            </p>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={12}
              className="w-full p-3 rounded-lg border border-slate-300 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleImportJson}
                className="px-4 py-2 rounded-lg bg-[#005A9C] text-white text-sm font-semibold cursor-pointer"
              >
                校验并导入
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
