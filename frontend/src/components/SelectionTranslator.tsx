import React, { useEffect, useState } from 'react';
import { BookmarkCheck, BookmarkPlus, Loader2, Volume2, X } from 'lucide-react';
import { lookupWord, normalizeQuery, speakEnglish, type LookupResult } from '../utils/dictionary';
import {
  VOCAB_UPDATED_EVENT,
  loadVocabularyKeys,
  removeVocabularyByWord,
  saveVocabularyWord,
} from '../utils/vocabularyStore';

interface SelectionTranslatorProps {
  enabled: boolean;
}

interface PopupState {
  x: number;
  y: number;
  text: string;
  loading: boolean;
  result: LookupResult | null;
}

/**
 * 划词翻译浮窗：在页面选中任意英文单词或短语时弹出中文医学释义与发音按钮。
 */
export const SelectionTranslator: React.FC<SelectionTranslatorProps> = ({ enabled }) => {
  const [popup, setPopup] = useState<PopupState | null>(null);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const syncKeys = () => {
      loadVocabularyKeys(true).then((keys) => setSavedKeys(new Set(keys)));
    };
    loadVocabularyKeys().then((keys) => setSavedKeys(new Set(keys)));
    window.addEventListener(VOCAB_UPDATED_EVENT, syncKeys);
    return () => window.removeEventListener(VOCAB_UPDATED_EVENT, syncKeys);
  }, []);

  const isSaved = popup ? savedKeys.has(popup.text.toLowerCase()) : false;

  const handleToggleSave = async () => {
    if (!popup || saving) return;
    setSaving(true);
    try {
      if (isSaved) {
        await removeVocabularyByWord(popup.text);
        setSavedKeys((prev) => {
          const next = new Set(prev);
          next.delete(popup.text.toLowerCase());
          return next;
        });
      } else {
        await saveVocabularyWord({
          word: popup.text,
          phonetic: popup.result?.phonetic || '',
          zh_meaning: popup.result && popup.result.source !== 'error' ? popup.result.zh : '',
          en_definition: popup.result?.enDefinition || '',
        });
        setSavedKeys((prev) => new Set(prev).add(popup.text.toLowerCase()));
      }
    } catch {
      // 忽略未登录状态下的保存错误
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!enabled) {
      setPopup(null);
      return;
    }

    const triggerLookup = (fallbackX?: number, fallbackY?: number) => {
      const sel = window.getSelection();
      const raw = sel ? sel.toString() : '';
      const cleaned = normalizeQuery(raw);
      if (!cleaned || cleaned.length < 2 || cleaned.length > 160) return;
      if (!/[A-Za-z]/.test(cleaned)) return;

      const activeNode = sel?.anchorNode;
      const el =
        activeNode?.nodeType === Node.ELEMENT_NODE
          ? (activeNode as HTMLElement)
          : activeNode?.parentElement;
      if (el?.closest('[data-dict-popup="true"]') || el?.closest('input, textarea, select')) return;

      let rect: DOMRect | null = null;
      if (sel && sel.rangeCount > 0) {
        rect = sel.getRangeAt(0).getBoundingClientRect();
      }
      const popupW = Math.min(288, window.innerWidth - 24);
      const rawX = rect ? rect.left + rect.width / 2 : (fallbackX ?? window.innerWidth / 2);
      const rawY = rect ? rect.bottom + 8 : (fallbackY ?? window.innerHeight / 2);
      const x = Math.max(12, Math.min(window.innerWidth - popupW - 12, rawX - popupW / 2));
      const y = Math.max(12, Math.min(window.innerHeight - 170, rawY));

      setPopup({ x, y, text: cleaned, loading: true, result: null });
      lookupWord(cleaned).then((res) => {
        setPopup((cur) =>
          cur && cur.text === cleaned ? { ...cur, loading: false, result: res } : cur
        );
      });
    };

    const handleMouseUp = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-dict-popup="true"]')) return;
      if (target?.closest('input, textarea, select')) return;
      window.setTimeout(() => triggerLookup(e.clientX, e.clientY + 12), 15);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-dict-popup="true"]')) return;
      if (target?.closest('input, textarea, select')) return;
      const touch = e.changedTouches?.[0];
      window.setTimeout(() => triggerLookup(touch?.clientX, touch ? touch.clientY + 16 : undefined), 180);
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-dict-popup="true"]')) {
        setPopup(null);
      }
    };

    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [enabled]);

  if (!enabled || !popup) return null;

  return (
    <div
      data-dict-popup="true"
      style={{ left: popup.x, top: popup.y, width: 'min(18rem, calc(100vw - 24px))' }}
      className="fixed z-[80] rounded-xl border border-[#005A9C]/30 bg-white shadow-2xl p-3 text-sm no-print"
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="font-bold text-slate-900 break-words leading-snug">{popup.text}</div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleToggleSave}
            disabled={saving || popup.loading}
            className={`p-1 rounded cursor-pointer transition ${
              isSaved
                ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                : 'hover:bg-blue-50 text-[#005A9C]'
            }`}
            title={isSaved ? 'Saved in Vocabulary Book (click to remove)' : 'Save to Vocabulary Book'}
          >
            {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => speakEnglish(popup.text)}
            className="p-1 rounded hover:bg-blue-50 text-[#005A9C] cursor-pointer"
            title="Pronounce"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPopup(null)}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {popup.loading ? (
        <div className="flex items-center gap-1.5 text-xs text-slate-500 py-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Translating...
        </div>
      ) : popup.result ? (
        <div className="space-y-1">
          {popup.result.phonetic && (
            <div className="text-[11px] font-mono text-slate-500">{popup.result.phonetic}</div>
          )}
          <div className={`text-sm font-medium ${popup.result.source === 'error' ? 'text-rose-600' : 'text-[#003e6b]'}`}>
            {popup.result.zh}
          </div>
          {popup.result.enDefinition && (
            <div className="text-xs text-slate-600 pt-1 border-t border-slate-100 leading-snug">
              {popup.result.enDefinition}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
