import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, RotateCcw, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Layout } from '../components/Layout';
import { NursingTimeText } from '../components/NursingTimeText';
import { QuestionStudyDetailView } from '../components/QuestionStudyDetailView';
import { SelectionTranslator } from '../components/SelectionTranslator';
import { useLanguage } from '../context/LanguageContext';
import type {
  BlueprintMeta,
  ExamSessionSummary,
  MistakeItem,
  StudyQuestionDetail,
} from '../types';

export const MistakeBookPage: React.FC = () => {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const isZh = lang === 'zh';

  const [items, setItems] = useState<MistakeItem[]>([]);
  const [blueprint, setBlueprint] = useState<BlueprintMeta | null>(null);
  const [cnFilter, setCnFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'mastered'>('all');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [detail, setDetail] = useState<StudyQuestionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadList = async () => {
    setLoading(true);
    try {
      const [mis, bp] = await Promise.all([
        apiRequest<MistakeItem[]>('/api/analytics/mistakes'),
        apiRequest<BlueprintMeta>('/api/blueprint'),
      ]);
      setItems(mis);
      setBlueprint(bp);
    } catch (err: any) {
      setError(err.message || (isZh ? '加载错题本失败' : 'Failed to load mistake book'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return items.filter((m) => {
      if (cnFilter && m.client_needs_code !== cnFilter) return false;
      if (statusFilter === 'active' && m.is_mastered) return false;
      if (statusFilter === 'mastered' && !m.is_mastered) return false;
      if (
        kw &&
        !m.code.toLowerCase().includes(kw) &&
        !m.stem_preview.toLowerCase().includes(kw) &&
        !m.specialty.toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [items, cnFilter, statusFilter, keyword]);

  const openDetail = async (idx: number) => {
    const target = filtered[idx];
    if (!target) return;
    setSelectedIdx(idx);
    setDetailLoading(true);
    setError('');
    try {
      const res = await apiRequest<StudyQuestionDetail>(`/api/analytics/mistakes/${target.question_id}`);
      setDetail(res);
    } catch (err: any) {
      setError(err.message || (isZh ? '加载题目详情失败' : 'Failed to load question'));
      setSelectedIdx(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!detail) return;
    try {
      if (detail.is_bookmarked) {
        await apiRequest(`/api/bookmarks/${detail.question_id}`, { method: 'DELETE' });
        setDetail({ ...detail, is_bookmarked: false });
      } else {
        await apiRequest(`/api/bookmarks/${detail.question_id}`, { method: 'POST' });
        setDetail({ ...detail, is_bookmarked: true });
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleMastered = async () => {
    if (!detail) return;
    const nextVal = !detail.is_mastered;
    try {
      await apiRequest(`/api/analytics/mistakes/${detail.question_id}/mastered`, {
        method: 'PATCH',
        body: JSON.stringify({ is_mastered: nextVal }),
      });
      setDetail({ ...detail, is_mastered: nextVal });
      setItems((prev) =>
        prev.map((m) =>
          m.question_id === detail.question_id ? { ...m, is_mastered: nextVal } : m
        )
      );
    } catch (err: any) {
      setError(err.message);
    }
  };

  const startRetryAll = async () => {
    try {
      const created = await apiRequest<ExamSessionSummary>('/api/exams', {
        method: 'POST',
        body: JSON.stringify({ mode: 'tutor', question_count: 50, mistakes_only: true }),
      });
      navigate(`/exam/${created.id}`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const activeCount = items.filter((m) => !m.is_mastered).length;
  const masteredCount = items.length - activeCount;

  return (
    <Layout>
      <div className="space-y-5">
        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {selectedIdx !== null && (detailLoading || detail) ? (
          detailLoading || !detail ? (
            <div className="py-16 text-center text-slate-500">
              {isZh ? '加载中...' : 'Loading...'}
            </div>
          ) : (
            <QuestionStudyDetailView
              detail={detail}
              lang={lang}
              onBack={() => {
                setSelectedIdx(null);
                setDetail(null);
              }}
              hasPrev={selectedIdx > 0}
              hasNext={selectedIdx < filtered.length - 1}
              onPrev={() => openDetail(selectedIdx - 1)}
              onNext={() => openDetail(selectedIdx + 1)}
              positionLabel={`${selectedIdx + 1} / ${filtered.length}`}
              onToggleBookmark={handleToggleBookmark}
              showMasteredToggle={true}
              onToggleMastered={handleToggleMastered}
            />
          )
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/student')}
                  className="inline-flex items-center gap-1 text-sm text-[#005A9C] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {isZh ? '返回首页' : 'Dashboard'}
                </button>
                <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  {isZh ? '错题本' : 'Mistake Book'}
                </h1>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {isZh ? `待攻克 ${activeCount}` : `${activeCount} Active`}
                </span>
                <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                  {isZh ? `已掌握 ${masteredCount}` : `${masteredCount} Mastered`}
                </span>
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={startRetryAll}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {isZh ? '重练待攻克' : 'Retry Active'}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder={isZh ? '搜索题号、专科或关键词' : 'Search code, specialty, or text'}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <select
                value={cnFilter}
                onChange={(e) => setCnFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">{isZh ? '全部子类' : 'All Categories'}</option>
                {blueprint?.client_needs.map((c) => (
                  <option key={c.code} value={c.code}>
                    {isZh ? `${c.name_zh} (${c.code})` : `${c.name_en} (${c.code})`}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="all">{isZh ? '全部状态' : 'All Status'}</option>
                <option value="active">{isZh ? '待攻克' : 'Active'}</option>
                <option value="mastered">{isZh ? '已掌握' : 'Mastered'}</option>
              </select>
            </div>

            {loading ? (
              <div className="py-16 text-center text-slate-500">{isZh ? '加载中...' : 'Loading...'}</div>
            ) : filtered.length === 0 ? (
              <div className="py-16 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
                {isZh ? '暂无符合条件的错题' : 'No mistakes found'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filtered.map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openDetail(idx)}
                    className="text-left p-4 rounded-xl border border-slate-200 bg-white hover:border-[#005A9C] hover:shadow-sm transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-[#005A9C]">{m.code}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 truncate">
                          {isZh ? m.client_needs_zh : m.client_needs_code}
                        </span>
                        <span className="text-slate-500 hidden sm:inline">{m.specialty}</span>
                      </div>
                      {m.is_mastered ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          {isZh ? '已掌握' : 'Mastered'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-semibold shrink-0">
                          {m.last_earned_score}/{m.max_score} · {isZh ? `错${m.wrong_count}次` : `${m.wrong_count}x`}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed line-clamp-2">
                      <NursingTimeText text={m.stem_preview} />
                    </p>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <SelectionTranslator enabled={true} />
    </Layout>
  );
};
