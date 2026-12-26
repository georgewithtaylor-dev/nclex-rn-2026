import { apiRequest } from '../api/client';
import type { VocabularyItem } from '../types';

export const VOCAB_UPDATED_EVENT = 'nclex-vocab-updated';

let cachedKeys: Set<string> | null = null;
let loadPromise: Promise<Set<string>> | null = null;

function notifyUpdated(): void {
  window.dispatchEvent(new CustomEvent(VOCAB_UPDATED_EVENT));
}

export async function loadVocabularyKeys(force = false): Promise<Set<string>> {
  if (cachedKeys && !force) return cachedKeys;
  if (loadPromise && !force) return loadPromise;
  loadPromise = apiRequest<string[]>('/api/vocabulary/keys')
    .then((keys) => {
      cachedKeys = new Set(keys.map((k) => k.toLowerCase()));
      return cachedKeys;
    })
    .catch(() => {
      cachedKeys = new Set();
      return cachedKeys;
    })
    .finally(() => {
      loadPromise = null;
    });
  return loadPromise;
}

export function clearVocabularyKeyCache(): void {
  cachedKeys = null;
}

export function hasVocabularyKeyCached(word: string): boolean {
  if (!cachedKeys) return false;
  return cachedKeys.has(word.trim().toLowerCase());
}

export async function saveVocabularyWord(payload: {
  word: string;
  phonetic?: string;
  zh_meaning?: string;
  en_definition?: string;
}): Promise<VocabularyItem> {
  const item = await apiRequest<VocabularyItem>('/api/vocabulary', {
    method: 'POST',
    body: JSON.stringify({
      word: payload.word,
      phonetic: payload.phonetic || '',
      zh_meaning: payload.zh_meaning || '',
      en_definition: payload.en_definition || '',
    }),
  });
  const keys = await loadVocabularyKeys();
  keys.add(item.word_key.toLowerCase());
  notifyUpdated();
  return item;
}

export async function removeVocabularyByWord(word: string): Promise<void> {
  const key = word.trim().toLowerCase();
  await apiRequest(`/api/vocabulary/by-word?word=${encodeURIComponent(word.trim())}`, {
    method: 'DELETE',
  });
  const keys = await loadVocabularyKeys();
  keys.delete(key);
  notifyUpdated();
}

export async function fetchVocabularyList(params?: {
  mastered?: boolean;
  keyword?: string;
}): Promise<VocabularyItem[]> {
  const sp = new URLSearchParams();
  if (params?.mastered !== undefined) sp.set('mastered', String(params.mastered));
  if (params?.keyword?.trim()) sp.set('keyword', params.keyword.trim());
  const qs = sp.toString();
  return apiRequest<VocabularyItem[]>(`/api/vocabulary${qs ? `?${qs}` : ''}`);
}

export async function toggleVocabularyMastered(
  id: number,
  isMastered: boolean
): Promise<VocabularyItem> {
  const item = await apiRequest<VocabularyItem>(`/api/vocabulary/${id}/mastered`, {
    method: 'PATCH',
    body: JSON.stringify({ is_mastered: isMastered }),
  });
  notifyUpdated();
  return item;
}

export async function deleteVocabularyById(id: number, wordKey?: string): Promise<void> {
  await apiRequest(`/api/vocabulary/${id}`, { method: 'DELETE' });
  if (wordKey && cachedKeys) {
    cachedKeys.delete(wordKey.toLowerCase());
  }
  notifyUpdated();
}
