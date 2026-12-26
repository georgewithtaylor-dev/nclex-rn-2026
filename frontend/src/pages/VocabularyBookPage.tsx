import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookA,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { useLanguage } from '../context/LanguageContext';
import type { VocabularyItem } from '../types';
import { lookupWord, speakEnglish } from '../utils/dictionary';
import {
  deleteVocabularyById,
  fetchVocabularyList,
  saveVocabularyWord,
  toggleVocabularyMastered,
} from '../utils/vocabularyStore';

export const VocabularyBookPage: React.FC = () => {
  const { lang } = useLanguage();
  const isZh = lang === 'zh';

  const [items, setItems] = useState<VocabularyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'learning' | 'mastered'>('all');
  const [keyword, setKeyword] = useState('');
  const [flashcardHide, setFlashcardHide] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set());

  const [quickWord, setQuickWord] = useState('');
  const [adding, setAdding] = useState(false);

  const loadList = async () => {
    setLoading(true);
    setError('');
    try {
      const mastered =
        filter === 'mastered' ? true : filter === 'learning' ? false : undefined;
      const list = await fetchVocabularyList({ mastered, keyword });
      setItems(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : isZh ? '加载单词本失败' : 'Failed to load vocabulary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, [filter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadList();
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = quickWord.trim();
    if (!w || adding) return;
    setAdding(true);
    setError('');
    try {
      const res = await lookupWord(w);
      await saveVocabularyWord({
        word: w,
        phonetic: res.phonetic || '',
        zh_meaning: res.source !== 'error' ? res.zh : '',
        en_definition: res.enDefinition || '',
      });
      setQuickWord('');
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : isZh ? '添加失败' : 'Failed to add word');
    } finally {
      setAdding(false);
    }
  };

  const handleToggleMastered = async (item: VocabularyItem) => {
    try {
      const updated = await toggleVocabularyMastered(item.id, !item.is_mastered);
      setItems((prev) =>
        prev
          .map((x) => (x.id === item.id ? updated : x))
          .filter((x) =>
            filter === 'mastered' ? x.is_mastered : filter === 'learning' ? !x.is_mastered : true
          )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = async (item: VocabularyItem) => {
    try {
      await deleteVocabularyById(item.id, item.word_key);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  };

  const toggleReveal = (id: number) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalCount = items.length;
  const masteredCount = items.filter((i) => i.is_mastered).length;
  const learningCount = totalCount - masteredCount;

  return (
    <Layout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/student"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {isZh ? '返回首页' : 'Back'}
            </Link>
            <h1 className="text-xl font-bold text-slate-900 inline-flex items-center gap-2">
              <BookA className="w-5 h-5 text-[#005A9C]" />
              {isZh ? '单词本' : 'Vocabulary Book'}
            </h1>
            <span className="text-xs px-2.5 py-1 rounded-full bg-blue-50 text-[#005A9C] font-semibold">
              {totalCount} {isZh ? '词' : 'words'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setFlashcardHide((v) => !v);
              setRevealedIds(new Set());
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition ${
              flashcardHide
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {flashcardHide ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {flashcardHide
              ? isZh
                ? '背词模式中（隐藏释义）'
                : 'Flashcard Mode (Hidden)'
              : isZh
                ? '隐藏释义自测'
                : 'Hide Meanings'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form
            onSubmit={handleQuickAdd}
            className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-2"
          >
            <input
              type="text"
              value={quickWord}
              onChange={(e) => setQuickWord(e.target.value)}
              placeholder={isZh ? '输入英文术语并查询收藏...' : 'Add medical term...'}
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
            />
            <button
              type="submit"
              disabled={adding || !quickWord.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              {isZh ? '查询收藏' : 'Add'}
            </button>
          </form>

          <form
            onSubmit={handleSearch}
            className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-2"
          >
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={isZh ? '筛选词条或释义...' : 'Filter words...'}
              className="flex-1 text-sm focus:outline-none"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {isZh ? '搜索' : 'Filter'}
            </button>
          </form>

          <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-2 flex items-center gap-1">
            {(
              [
                ['all', isZh ? `全部 (${totalCount})` : 'All'],
                ['learning', isZh ? `待背 (${learningCount})` : 'Learning'],
                ['mastered', isZh ? `已熟 (${masteredCount})` : 'Mastered'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  filter === val
                    ? 'bg-[#005A9C] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            {isZh ? '正在加载单词本...' : 'Loading...'}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-2">
            <BookA className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-slate-600 font-semibold text-sm">
              {isZh ? '暂无收藏单词' : 'No saved words yet'}
            </div>
            <div className="text-xs text-slate-400">
              {isZh
                ? '在划词浮窗、词典弹窗或上方输入框中收藏生词'
                : 'Save words from selection popups, Dictionary, or above'}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {items.map((item) => {
              const hidden = flashcardHide && !revealedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition ${
                    item.is_mastered
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-base break-words">
                          {item.word}
                        </div>
                        {item.phonetic && (
                          <div className="text-xs font-mono text-slate-500">{item.phonetic}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.word)}
                        className="p-1.5 rounded-lg hover:bg-blue-50 text-[#005A9C] shrink-0 cursor-pointer"
                        title="Pronounce"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    {hidden ? (
                      <button
                        type="button"
                        onClick={() => toggleReveal(item.id)}
                        className="w-full py-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        {isZh ? '点击查看释义' : 'Click to reveal meaning'}
                      </button>
                    ) : (
                      <div
                        className="space-y-1 cursor-pointer"
                        onClick={() => flashcardHide && toggleReveal(item.id)}
                      >
                        <div className="text-sm font-medium text-[#003e6b]">
                          {item.zh_meaning || (isZh ? '（暂无中文释义）' : '(No translation)')}
                        </div>
                        {item.en_definition && (
                          <div className="text-xs text-slate-600 leading-snug line-clamp-3">
                            {item.en_definition}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleMastered(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition ${
                        item.is_mastered
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-slate-100 text-slate-700 hover:bg-blue-100 hover:text-[#005A9C]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {item.is_mastered
                        ? isZh
                          ? '已掌握'
                          : 'Mastered'
                        : isZh
                          ? '标为已掌握'
                          : 'Mark Mastered'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title={isZh ? '删除' : 'Remove'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
};
