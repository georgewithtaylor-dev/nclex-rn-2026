import React, { useEffect, useState } from 'react';
import { BookA, BookmarkCheck, BookmarkPlus, Loader2, Search, Volume2, X } from 'lucide-react';
import {
  getSearchHistory,
  lookupWord,
  speakEnglish,
  suggestLocalTerms,
  type LookupResult,
} from '../utils/dictionary';
import {
  VOCAB_UPDATED_EVENT,
  loadVocabularyKeys,
  removeVocabularyByWord,
  saveVocabularyWord,
} from '../utils/vocabularyStore';

interface DictionaryModalProps {
  open: boolean;
  onClose: () => void;
  lang?: 'en' | 'zh';
}

export const DictionaryModal: React.FC<DictionaryModalProps> = ({ open, onClose, lang = 'en' }) => {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setHistory(getSearchHistory());
      loadVocabularyKeys(true).then((keys) => setSavedKeys(new Set(keys)));
    }
  }, [open]);

  useEffect(() => {
    const syncKeys = () => {
      loadVocabularyKeys(true).then((keys) => setSavedKeys(new Set(keys)));
    };
    window.addEventListener(VOCAB_UPDATED_EVENT, syncKeys);
    return () => window.removeEventListener(VOCAB_UPDATED_EVENT, syncKeys);
  }, []);

  if (!open) return null;

  const currentSaved = result ? savedKeys.has(result.query.toLowerCase()) : false;

  const handleToggleSave = async () => {
    if (!result || saving) return;
    setSaving(true);
    try {
      if (currentSaved) {
        await removeVocabularyByWord(result.query);
        setSavedKeys((prev) => {
          const next = new Set(prev);
          next.delete(result.query.toLowerCase());
          return next;
        });
      } else {
        await saveVocabularyWord({
          word: result.query,
          phonetic: result.phonetic || '',
          zh_meaning: result.source !== 'error' ? result.zh : '',
          en_definition: result.enDefinition || '',
        });
        setSavedKeys((prev) => new Set(prev).add(result.query.toLowerCase()));
      }
    } finally {
      setSaving(false);
    }
  };

  const suggestions = input.trim().length >= 2 ? suggestLocalTerms(input, 6) : [];

  const runLookup = async (word: string) => {
    const q = word.trim();
    if (!q) return;
    setInput(q);
    setLoading(true);
    try {
      const res = await lookupWord(q);
      setResult(res);
      setHistory(getSearchHistory());
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(input);
  };

  return (
    <div className="fixed top-16 left-2 right-2 sm:left-auto sm:right-5 z-[75] sm:w-80 max-h-[75dvh] flex flex-col rounded-xl border border-slate-300 bg-white shadow-2xl overflow-hidden">
      <div className="shrink-0 bg-[#005A9C] text-white px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5">
          <BookA className="w-4 h-4" />
          {lang === 'zh' ? '词典' : 'Dictionary'}
        </span>
        <button type="button" onClick={onClose} className="hover:bg-white/20 rounded p-0.5 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        <form onSubmit={handleSubmit} className="flex gap-1.5">
          <input
            autoFocus
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={lang === 'zh' ? '输入英文单词或短语...' : 'Search word or phrase...'}
            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>
        </form>

        {suggestions.length > 0 && !loading && (!result || result.query.toLowerCase() !== input.trim().toLowerCase()) && (
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-40 overflow-y-auto">
            {suggestions.map((s) => (
              <button
                key={s.term}
                type="button"
                onClick={() => runLookup(s.term)}
                className="w-full px-2.5 py-1.5 text-left hover:bg-blue-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
              >
                <span className="font-semibold text-slate-800 shrink-0">{s.term}</span>
                <span className="text-slate-500 truncate">{s.zh}</span>
              </button>
            ))}
          </div>
        )}

        {result && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-900 text-sm break-words">{result.query}</div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleSave}
                  disabled={saving}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium cursor-pointer transition ${
                    currentSaved
                      ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                      : 'bg-blue-50 text-[#005A9C] hover:bg-blue-100'
                  }`}
                  title={lang === 'zh' ? '加入单词本' : 'Save to Vocabulary Book'}
                >
                  {currentSaved ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      {lang === 'zh' ? '已收藏' : 'Saved'}
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      {lang === 'zh' ? '收藏' : 'Save'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => speakEnglish(result.query)}
                  className="p-1 rounded hover:bg-slate-200 text-[#005A9C] shrink-0 cursor-pointer"
                  title="Pronounce"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            {result.phonetic && <div className="text-xs font-mono text-slate-500">{result.phonetic}</div>}
            <div className={`text-sm font-medium ${result.source === 'error' ? 'text-rose-600' : 'text-[#003e6b]'}`}>
              {result.zh}
            </div>
            {result.enDefinition && (
              <div className="text-xs text-slate-600 pt-1 border-t border-slate-200 leading-relaxed">
                {result.enDefinition}
              </div>
            )}
          </div>
        )}

        {history.length > 0 && (
          <div className="pt-1 border-t border-slate-100">
            <div className="text-[11px] text-slate-500 mb-1.5">
              {lang === 'zh' ? '最近查询' : 'Recent'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {history.slice(0, 8).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => runLookup(item)}
                  className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-100 text-slate-700 text-xs cursor-pointer"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
