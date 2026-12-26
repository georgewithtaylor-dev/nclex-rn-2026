import React, { useEffect, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  BookA,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  Languages,
  Plus,
  Printer,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { apiDownloadFile, apiRequest, apiUploadForm } from '../api/client';
import { EhrContentRenderer } from '../components/EhrContentRenderer';
import { ExamReportView } from '../components/ExamReportView';
import { Layout } from '../components/Layout';
import { NursingTimeText } from '../components/NursingTimeText';
import { QuestionEditorModal } from '../components/QuestionEditorModal';
import { QuestionMediaViewer } from '../components/QuestionMediaViewer';
import { RationalePanel } from '../components/RationalePanel';
import type {
  BlueprintMeta,
  ExamSessionSummary,
  TeacherOverview,
  TeacherQuestion,
} from '../types';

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
  const [filterPool, setFilterPool] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [inspectQ, setInspectQ] = useState<TeacherQuestion | null>(null);
  const [inspectLang, setInspectLang] = useState<'zh' | 'en'>('zh');
  const [reportModal, setReportModal] = useState<{
    sessionId: number;
    studentName: string;
    mode: string;
  } | null>(null);
  const [reportLang, setReportLang] = useState<'zh' | 'en'>('zh');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<TeacherQuestion | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // JSON 批量导入弹窗
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('{\n  "case_studies": [],\n  "questions": []\n}');
  const xlsxInputRef = useRef<HTMLInputElement | null>(null);

  // 学员详情抽屉
  const [selectedStudent, setSelectedStudent] = useState<TeacherOverview['students'][0] | null>(null);
  const [studentHistory, setStudentHistory] = useState<ExamSessionSummary[]>([]);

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
      if (filterPool) params.set('bank_pool', filterPool);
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
  }, [tab, filterCN, filterPool, filterStatus]);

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

  const handleDeleteQuestion = async (q: TeacherQuestion) => {
    if (!window.confirm(`确定删除题目 ${q.code} 吗？`)) return;
    setError('');
    try {
      await apiRequest(`/api/questions/${q.id}`, { method: 'DELETE' });
      setNotice(`已删除题目 ${q.code}`);
      await Promise.all([loadQuestions(), loadOverviewAndBlueprint()]);
    } catch (err: any) {
      setError(err.message || '删除失败');
    }
  };

  const handleExportJson = async () => {
    setError('');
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
        `JSON 导入完成：新增病例 ${res.imported_cases} 组，新增题目 ${res.imported_questions} 道` +
          (res.errors.length > 0 ? `（跳过/错误 ${res.errors.length} 条）` : '')
      );
      setImportOpen(false);
      await Promise.all([loadQuestions(), loadOverviewAndBlueprint()]);
    } catch (err: any) {
      setError(err.message || 'JSON 格式或导入校验失败');
    }
  };

  const handleDownloadTemplateXlsx = async () => {
    setError('');
    try {
      await apiDownloadFile('/api/questions/template-xlsx', 'nclex-rn-2026-template.xlsx');
      setNotice('Excel 导入模板已下载');
    } catch (err: any) {
      setError(err.message || '模板下载失败');
    }
  };

  const handleExportXlsx = async () => {
    setError('');
    try {
      await apiDownloadFile(
        '/api/questions/export-xlsx',
        `nclex-rn-2026-questions-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      setNotice('题库 Excel 已导出下载');
    } catch (err: any) {
      setError(err.message || '导出 Excel 失败');
    }
  };

  const handleImportXlsxFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiUploadForm<{ imported_questions: number; errors: any[] }>(
        '/api/questions/import-xlsx',
        fd
      );
      setNotice(
        `Excel 导入完成：新增题目 ${res.imported_questions} 道` +
          (res.errors.length > 0 ? `（跳过/错误 ${res.errors.length} 行）` : '')
      );
      await Promise.all([loadQuestions(), loadOverviewAndBlueprint()]);
    } catch (err: any) {
      setError(err.message || 'Excel 导入失败');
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

  const openStudentDrawer = async (stu: TeacherOverview['students'][0]) => {
    setSelectedStudent(stu);
    try {
      const hist = await apiRequest<ExamSessionSummary[]>(`/api/exams/history?user_id=${stu.id}`);
      setStudentHistory(hist);
    } catch (err: any) {
      setError(err.message || '加载学员记录失败');
    }
  };

  const toggleStudentActive = async (stu: TeacherOverview['students'][0]) => {
    setError('');
    try {
      await apiRequest(`/api/users/${stu.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !stu.is_active }),
      });
      setNotice(`已${stu.is_active ? '停用' : '启用'}账号 ${stu.username}`);
      await loadOverviewAndBlueprint();
      setSelectedStudent((prev) => (prev && prev.id === stu.id ? { ...prev, is_active: !stu.is_active } : prev));
    } catch (err: any) {
      setError(err.message || '操作失败');
    }
  };

  const resetStudentPassword = async (stu: TeacherOverview['students'][0]) => {
    const newPwd = window.prompt(`为 ${stu.display_name}（${stu.username}）设置新密码（至少 6 位）：`, 'student123');
    if (!newPwd || newPwd.length < 6) return;
    setError('');
    try {
      await apiRequest(`/api/users/${stu.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPwd }),
      });
      setNotice(`已重置 ${stu.display_name} 的密码`);
    } catch (err: any) {
      setError(err.message || '重置密码失败');
    }
  };

  const coverageChartData =
    overview?.client_needs_coverage.map((c) => ({
      code: c.code,
      已发布题数: c.published_questions,
      目标基准题数: Math.round(overview.question_total * c.target_weight),
    })) || [];

  const cjmmChartData =
    overview?.cjmm_class_breakdown?.map((s) => ({
      name: `S${s.step} ${s.name_zh}`,
      得分率: s.class_accuracy !== null ? Math.round(s.class_accuracy * 100) : 0,
    })) || [];

  return (
    <Layout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">老师教研管理后台</h1>
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            <button
              onClick={() => {
                setEditingQ(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              新建题目
            </button>
            <button
              onClick={handleDownloadTemplateXlsx}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              Excel 模板
            </button>
            <button
              onClick={() => xlsxInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium cursor-pointer"
            >
              <Upload className="w-4 h-4 text-emerald-700" />
              导入 Excel
            </button>
            <input
              ref={xlsxInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={handleImportXlsxFile}
            />
            <button
              onClick={handleExportXlsx}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-700" />
              导出 Excel
            </button>
            <button
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-xs sm:text-sm font-medium cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              导入 JSON
            </button>
            <button
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" />
              导出 JSON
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
        <div className="flex gap-1 sm:gap-2 border-b border-slate-200 overflow-x-auto">
          {[
            { key: 'overview' as TabKey, label: '总览与大纲覆盖', icon: BarChart3 },
            { key: 'questions' as TabKey, label: '题库管理与审核', icon: BookOpen },
            { key: 'students' as TabKey, label: '学员与班级管理', icon: Users },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap shrink-0 transition cursor-pointer ${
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
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">题库总题数</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">
                  {overview.question_total}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  练习 {overview.practice_question_count ?? 0} · CAT {overview.cat_question_count ?? 0} · 病例 {overview.case_study_total ?? 0}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">在册学员人数</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{overview.student_count}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">累计完成考试</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{overview.completed_session_count}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="text-xs text-slate-500">全班模考通过率</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">
                  {(overview.class_pass_rate * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            {/* 教研薄弱点预警条 */}
            {((overview.weakest_client_needs && overview.weakest_client_needs.length > 0) ||
              (overview.weakest_cjmm && overview.weakest_cjmm.length > 0)) && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-3 text-sm text-amber-900">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <span className="font-semibold">全班教研薄弱预警：</span>
                {overview.weakest_client_needs?.map((w) => (
                  <span key={w.code} className="px-2 py-0.5 rounded bg-amber-100 text-xs font-semibold">
                    大纲：{w.name_zh} ({w.class_accuracy !== null ? `${(w.class_accuracy * 100).toFixed(1)}%` : '-'})
                  </span>
                ))}
                {overview.weakest_cjmm?.map((s) => (
                  <span key={s.code} className="px-2 py-0.5 rounded bg-white border border-amber-200 text-xs font-semibold">
                    CJMM：{s.name_zh} ({s.class_accuracy !== null ? `${(s.class_accuracy * 100).toFixed(1)}%` : '-'})
                  </span>
                ))}
              </div>
            )}

            {/* Recharts 双柱状图 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900 mb-3">
                  8 子类发布量 vs 目标配比
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={coverageChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="code" tick={{ fontSize: 11 }} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="已发布题数" fill="#005A9C" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="目标基准题数" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-900 mb-3">
                  全班 CJMM 6 步临床判断得分率（%）
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cjmmChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} />
                      <Tooltip formatter={(val: number) => [`${val}%`, '全班得分率']} />
                      <Bar dataKey="得分率" fill="#059669" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* 班级横向对比 */}
            {overview.cohort_comparison && overview.cohort_comparison.length > 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
                <h2 className="text-base font-bold text-slate-900 mb-3">班级横向学情对比</h2>
                <table className="w-full min-w-[560px] text-sm text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="py-2 pr-4">班级名称</th>
                      <th className="py-2 px-3">学员数</th>
                      <th className="py-2 px-3">完成场次</th>
                      <th className="py-2 px-3">通过率</th>
                      <th className="py-2 px-3">平均得分率</th>
                      <th className="py-2 px-3">平均 Theta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.cohort_comparison.map((row) => (
                      <tr key={row.cohort} className="border-b border-slate-100">
                        <td className="py-2.5 pr-4 font-semibold text-slate-800">{row.cohort}</td>
                        <td className="py-2.5 px-3">{row.student_count}</td>
                        <td className="py-2.5 px-3">{row.completed_sessions}</td>
                        <td className="py-2.5 px-3 font-medium text-emerald-700">
                          {row.pass_rate !== null ? `${(row.pass_rate * 100).toFixed(1)}%` : '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          {row.avg_accuracy !== null ? `${(row.avg_accuracy * 100).toFixed(1)}%` : '-'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {row.avg_theta !== null ? row.avg_theta.toFixed(2) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
              <h2 className="text-base font-bold text-slate-900 mb-3">
                8 大子类题库覆盖明细
              </h2>
              <table className="w-full min-w-[600px] text-sm text-left border-collapse">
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
                <option value="">全部子类</option>
                {blueprint?.client_needs.map((c) => (
                  <option key={c.code} value={c.code}>{c.name_zh}</option>
                ))}
              </select>
              <select
                value={filterPool}
                onChange={(e) => setFilterPool(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              >
                <option value="">全部题库池</option>
                <option value="practice">日常练习池 (practice)</option>
                <option value="cat">CAT 模考池 (cat)</option>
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
                筛选 · {questions.length}
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm text-left border-collapse">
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
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800">
                          <div>{q.code}</div>
                          <span
                            className={`mt-1 inline-block font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              q.bank_pool === 'cat'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-blue-50 text-[#005A9C]'
                            }`}
                          >
                            {q.bank_pool === 'cat' ? 'CAT 模考' : '日常练习'}
                          </span>
                        </td>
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
                        <td className="py-3 px-4 whitespace-nowrap space-x-2.5">
                          <button
                            onClick={() => {
                              setInspectLang('zh');
                              setInspectQ(q);
                            }}
                            className="text-xs text-[#005A9C] hover:underline font-medium cursor-pointer"
                          >
                            预览
                          </button>
                          <button
                            onClick={() => {
                              setEditingQ(q);
                              setEditorOpen(true);
                            }}
                            className="inline-flex items-center gap-0.5 text-xs text-emerald-700 hover:underline font-medium cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> 编辑
                          </button>
                          <button
                            onClick={() => handleDeleteQuestion(q)}
                            className="inline-flex items-center gap-0.5 text-xs text-rose-600 hover:underline font-medium cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> 删除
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
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm overflow-x-auto">
              <h2 className="text-base font-bold text-slate-900 mb-3">学员名单与备考进度</h2>
              <table className="w-full min-w-[600px] text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th className="py-2 pr-3">姓名 / 用户名</th>
                    <th className="py-2 px-3">班级</th>
                    <th className="py-2 px-3">场次</th>
                    <th className="py-2 px-3">得分率</th>
                    <th className="py-2 px-3">状态</th>
                    <th className="py-2 px-3">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.students.map((stu) => (
                    <tr key={stu.id} className="border-b border-slate-100">
                      <td className="py-2.5 pr-3">
                        <button
                          onClick={() => openStudentDrawer(stu)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          <div className="font-semibold text-[#005A9C]">{stu.display_name}</div>
                          <div className="text-xs text-slate-500">@{stu.username}</div>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{stu.cohort}</td>
                      <td className="py-2.5 px-3">{stu.completed_sessions}</td>
                      <td className="py-2.5 px-3 font-medium">
                        {(stu.overall_accuracy * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-xs px-2 py-0.5 rounded font-medium ${
                            stu.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {stu.is_active ? '正常' : '已停用'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap space-x-2 text-xs">
                        <button
                          onClick={() => openStudentDrawer(stu)}
                          className="text-[#005A9C] hover:underline cursor-pointer"
                        >
                          记录
                        </button>
                        <button
                          onClick={() => resetStudentPassword(stu)}
                          className="text-amber-700 hover:underline cursor-pointer"
                        >
                          改密
                        </button>
                        <button
                          onClick={() => toggleStudentActive(stu)}
                          className="text-rose-600 hover:underline cursor-pointer"
                        >
                          {stu.is_active ? '停用' : '启用'}
                        </button>
                      </td>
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
                  placeholder="用户名"
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">学员姓名</label>
                <input
                  required
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                  placeholder="姓名"
                />
              </div>
              <div>
                <label className="text-xs text-slate-600">初始密码</label>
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

      {/* 可视化新建/编辑题目弹窗 */}
      <QuestionEditorModal
        open={editorOpen}
        initialQuestion={editingQ}
        blueprint={blueprint}
        onClose={() => setEditorOpen(false)}
        onSaved={async () => {
          setNotice(editingQ ? '题目已更新' : '新题目已创建');
          await Promise.all([loadQuestions(), loadOverviewAndBlueprint()]);
        }}
      />

      {/* 学员历史考评弹窗（顶栏固定） */}
      {selectedStudent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-2 sm:p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 px-4 sm:px-6 py-3 bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {selectedStudent.display_name}（@{selectedStudent.username}）
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedStudent.cohort} · {selectedStudent.latest_readiness_zh}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
                title="关闭"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {studentHistory.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">暂无考试记录</p>
              ) : (
                <div className="space-y-2.5">
                  {studentHistory.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 bg-white"
                    >
                      <div className="text-sm">
                        <span className="font-semibold uppercase text-[#005A9C]">{s.mode}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          #{s.id} · {s.total_answered} 题 · Theta {s.current_theta.toFixed(2)}
                        </span>
                      </div>
                      {s.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReportLang('zh');
                            setReportModal({
                              sessionId: s.id,
                              studentName: selectedStudent.display_name,
                              mode: s.mode,
                            });
                          }}
                          className="px-3 py-1.5 rounded bg-[#005A9C] hover:bg-[#00477d] text-white text-xs font-semibold cursor-pointer"
                        >
                          查看完整报告
                        </button>
                      ) : (
                        <span className="text-xs text-amber-700 font-medium">进行中</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 学员完整报告悬浮窗（不跳转页面，顶栏固定关闭/中英文切换/词典/打印） */}
      {reportModal && (
        <div className="fixed inset-0 bg-black/55 flex items-center justify-center p-2 sm:p-4 z-[60]">
          <div className="bg-slate-50 rounded-2xl max-w-5xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 bg-white border-b border-slate-200 px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  {reportModal.studentName}
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-blue-50 text-[#005A9C] border border-blue-200 shrink-0">
                  {reportModal.mode.toUpperCase()} #{reportModal.sessionId}
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('nclex-open-dict'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  title="词典"
                >
                  <BookA className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{reportLang === 'zh' ? '词典' : 'Dict'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-xs font-semibold cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {reportLang === 'zh' ? 'EN' : '中文'}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => setReportModal(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">{reportLang === 'zh' ? '关闭' : 'Close'}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-6">
              <ExamReportView
                sessionId={reportModal.sessionId}
                lang={reportLang}
                embedded={true}
              />
            </div>
          </div>
        </div>
      )}

      {/* 题目预览弹窗（顶栏固定：关闭 / 中英文切换 / 词典） */}
      {inspectQ && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-2 sm:p-4 z-50">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 sm:px-6 py-3 bg-slate-50">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="font-mono text-xs sm:text-sm font-bold text-[#005A9C]">
                  {inspectQ.code}
                </span>
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                    inspectQ.bank_pool === 'cat'
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-blue-50 text-[#005A9C]'
                  }`}
                >
                  {inspectQ.bank_pool === 'cat' ? 'CAT' : '练习'}
                </span>
                <span className="text-xs text-slate-500 truncate">
                  {inspectQ.client_needs_code} · {inspectQ.item_type} · {inspectQ.difficulty}
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('nclex-open-dict'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                  title="词典"
                >
                  <BookA className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{inspectLang === 'zh' ? '词典' : 'Dict'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-xs font-semibold cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" />
                  {inspectLang === 'zh' ? 'EN' : '中文'}
                </button>
                <button
                  type="button"
                  onClick={() => setInspectQ(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">{inspectLang === 'zh' ? '关闭' : 'Close'}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {inspectQ.ehr_tabs_json && inspectQ.ehr_tabs_json.length > 0 && (
                <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5 overflow-x-auto">
                  {inspectQ.ehr_tabs_json.map((tab) => (
                    <div key={tab.tab_name} className="space-y-1">
                      <div className="text-xs font-bold text-[#005A9C]">{tab.tab_name}</div>
                      <EhrContentRenderer content={tab.content} table={(tab as any)?.table} />
                    </div>
                  ))}
                </div>
              )}
              <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed">
                <NursingTimeText text={inspectQ.stem_en} />
              </p>
              <QuestionMediaViewer media={inspectQ.content_json?.media} />
              <RationalePanel
                rationale={inspectQ.rationale_json}
                scoringRule={inspectQ.scoring_rule}
                defaultLang={inspectLang}
                controlledLang={inspectLang}
                onLangChange={setInspectLang}
                hideLangToggle={true}
                itemType={inspectQ.item_type}
                content={inspectQ.content_json}
                answerKey={inspectQ.answer_key_json}
                clientNeedsCode={inspectQ.client_needs_code}
                specialty={inspectQ.specialty}
                cjmmStep={inspectQ.cjmm_step}
              />
            </div>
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
