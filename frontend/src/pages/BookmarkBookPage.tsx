import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bookmark, Play, Search } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Layout } from '../components/Layout';
import { NursingTimeText } from '../components/NursingTimeText';
import { QuestionStudyDetailView } from '../components/QuestionStudyDetailView';
import { SelectionTranslator } from '../components/SelectionTranslator';
import { useLanguage } from '../context/LanguageContext';
import type {
  BlueprintMeta,
  BookmarkItem,
  ExamSessionSummary,
  StudyQuestionDetail,
} from '../types';

export const BookmarkBookPage: React.FC = () => {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const isZh = lang === 'zh';

  const [items, setItems] = useState<BookmarkItem[]>([]);
  const [blueprint, setBlueprint] = useState<BlueprintMeta | null>(null);
  const [cnFilter, setCnFilter] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [detail, setDetail] = useState<StudyQuestionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadList = async () => {
    setLoading(true);
    try {
      const [bms, bp] = await Promise.all([
        apiRequest<BookmarkItem[]>('/api/bookmarks'),
        apiRequest<BlueprintMeta>('/api/blueprint'),
      ]);
      setItems(bms);
      setBlueprint(bp);
    } catch (err: any) {
      setError(err.message || (isZh ? '加载收藏本失败' : 'Failed to load bookmarks'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return items.filter((b) => {
      if (cnFilter && b.client_needs_code !== cnFilter) return false;
      if (
        kw &&
        !b.code.toLowerCase().includes(kw) &&
        !b.stem_preview.toLowerCase().includes(kw) &&
        !b.specialty.toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [items, cnFilter, keyword]);

  const openDetail = async (idx: number) => {
    const target = filtered[idx];
    if (!target) return;
    setSelectedIdx(idx);
    setDetailLoading(true);
    setError('');
    try {
      const res = await apiRequest<StudyQuestionDetail>(`/api/bookmarks/${target.question_id}`);
      setDetail(res);
    } catch (err: any) {
      setError(err.message || (isZh ? '加载收藏详情失败' : 'Failed to load bookmark'));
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
        setItems((prev) => prev.filter((b) => b.question_id !== detail.question_id));
      } else {
        await apiRequest(`/api/bookmarks/${detail.question_id}`, { method: 'POST' });
        setDetail({ ...detail, is_bookmarked: true });
        loadList();
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const startBookmarkPractice = async () => {
    try {
      const created = await apiRequest<ExamSessionSummary>('/api/exams', {
        method: 'POST',
        body: JSON.stringify({ mode: 'tutor', question_count: 50, bookmarks_only: true }),
      });
      navigate(`/exam/${created.id}`);
    } catch (err: any) {
      setError(err.message);
    }
  };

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
                  <Bookmark className="w-5 h-5 text-amber-500 fill-amber-400" />
                  {isZh ? '收藏本' : 'Bookmarks'}
                </h1>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                  {isZh ? `共 ${items.length} 题` : `${items.length} Saved`}
                </span>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={startBookmarkPractice}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isZh ? '刷收藏题' : 'Practice Saved'}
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
            </div>

            {loading ? (
              <div className="py-16 text-center text-slate-500">{isZh ? '加载中...' : 'Loading...'}</div>
            ) : filtered.length === 0 ? (
              <div className="py-16 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
                {isZh ? '暂无收藏题目' : 'No bookmarked items yet'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filtered.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => openDetail(idx)}
                    className="text-left p-4 rounded-xl border border-slate-200 bg-white hover:border-[#005A9C] hover:shadow-sm transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-[#005A9C]">{b.code}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 truncate">
                          {isZh ? b.client_needs_zh : b.client_needs_code}
                        </span>
                        <span className="text-slate-500 hidden sm:inline">{b.specialty}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-medium shrink-0">
                        {isZh ? b.item_type_zh : b.item_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed line-clamp-2">
                      <NursingTimeText text={b.stem_preview} />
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
