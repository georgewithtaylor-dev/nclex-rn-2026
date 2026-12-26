import { MEDICAL_GLOSSARY } from '../data/medicalGlossary';

export interface LookupResult {
  query: string;
  zh: string;
  phonetic?: string;
  enDefinition?: string;
  source: 'glossary' | 'online' | 'glossary+online' | 'error';
}

const CACHE_KEY = 'nclex_dict_cache_v1';
const HISTORY_KEY = 'nclex_dict_history_v1';

function readCache(): Record<string, LookupResult> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LookupResult>) : {};
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, LookupResult>): void {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 300) {
      keys.slice(0, keys.length - 300).forEach((k) => delete cache[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

export function getSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function pushSearchHistory(query: string): void {
  const q = query.trim();
  if (!q) return;
  try {
    const prev = getSearchHistory().filter((x) => x.toLowerCase() !== q.toLowerCase());
    localStorage.setItem(HISTORY_KEY, JSON.stringify([q, ...prev].slice(0, 15)));
  } catch {
    // ignore
  }
}

export function normalizeQuery(raw: string): string {
  return raw
    .trim()
    .replace(/^[^A-Za-z0-9+]+|[^A-Za-z0-9+]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function lookupLocalGlossary(raw: string): string | null {
  const norm = normalizeQuery(raw).toLowerCase();
  if (!norm) return null;
  if (MEDICAL_GLOSSARY[norm]) return MEDICAL_GLOSSARY[norm];

  // 常见词尾归一化（复数 / 过去式 / 进行时）
  const candidates: string[] = [];
  if (norm.endsWith('ies') && norm.length > 4) candidates.push(`${norm.slice(0, -3)}y`);
  if (norm.endsWith('es') && norm.length > 4) candidates.push(norm.slice(0, -2));
  if (norm.endsWith('s') && norm.length > 3) candidates.push(norm.slice(0, -1));
  if (norm.endsWith('ed') && norm.length > 4) {
    candidates.push(norm.slice(0, -2));
    candidates.push(norm.slice(0, -1));
  }
  if (norm.endsWith('ing') && norm.length > 5) {
    candidates.push(norm.slice(0, -3));
    candidates.push(`${norm.slice(0, -3)}e`);
  }
  for (const c of candidates) {
    if (MEDICAL_GLOSSARY[c]) return MEDICAL_GLOSSARY[c];
  }
  return null;
}

export function suggestLocalTerms(prefix: string, limit = 8): Array<{ term: string; zh: string }> {
  const q = prefix.trim().toLowerCase();
  if (!q) return [];
  const starts: Array<{ term: string; zh: string }> = [];
  const contains: Array<{ term: string; zh: string }> = [];
  for (const [term, zh] of Object.entries(MEDICAL_GLOSSARY)) {
    if (term.startsWith(q)) {
      starts.push({ term, zh });
    } else if (term.includes(q)) {
      contains.push({ term, zh });
    }
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

async function fetchOnlineTranslation(query: string): Promise<string | null> {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(query)}&langpair=en|zh-CN`;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const data = await resp.json();
  const translated = data?.responseData?.translatedText;
  if (typeof translated === 'string' && translated.trim()) {
    return translated.trim();
  }
  return null;
}

async function fetchEnglishMeta(word: string): Promise<{ phonetic?: string; enDefinition?: string }> {
  if (word.includes(' ')) return {};
  try {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`;
    const resp = await fetch(url);
    if (!resp.ok) return {};
    const arr = await resp.json();
    const first = Array.isArray(arr) ? arr[0] : null;
    if (!first) return {};
    const phonetic =
      first.phonetic ||
      (Array.isArray(first.phonetics) ? first.phonetics.find((p: any) => p?.text)?.text : undefined);
    const enDefinition = first.meanings?.[0]?.definitions?.[0]?.definition;
    return {
      phonetic: typeof phonetic === 'string' ? phonetic : undefined,
      enDefinition: typeof enDefinition === 'string' ? enDefinition : undefined,
    };
  } catch {
    return {};
  }
}

export async function lookupWord(raw: string): Promise<LookupResult> {
  const cleaned = normalizeQuery(raw);
  if (!cleaned) {
    return { query: '', zh: '', source: 'error' };
  }
  const cacheKey = cleaned.toLowerCase();
  const cache = readCache();
  if (cache[cacheKey] && cache[cacheKey].source !== 'error') {
    pushSearchHistory(cleaned);
    return cache[cacheKey];
  }

  const localZh = lookupLocalGlossary(cleaned);
  if (localZh) {
    const result: LookupResult = { query: cleaned, zh: localZh, source: 'glossary' };
    cache[cacheKey] = result;
    writeCache(cache);
    pushSearchHistory(cleaned);
    // 后台尝试补充音标与英文释义（不阻塞瞬间结果）
    return result;
  }

  try {
    const [onlineZh, meta] = await Promise.all([
      fetchOnlineTranslation(cleaned),
      fetchEnglishMeta(cleaned),
    ]);
    if (onlineZh) {
      const result: LookupResult = {
        query: cleaned,
        zh: onlineZh,
        phonetic: meta.phonetic,
        enDefinition: meta.enDefinition,
        source: 'online',
      };
      cache[cacheKey] = result;
      writeCache(cache);
      pushSearchHistory(cleaned);
      return result;
    }
    return { query: cleaned, zh: 'No translation found', source: 'error' };
  } catch {
    return { query: cleaned, zh: 'Network unavailable', source: 'error' };
  }
}

export function speakEnglish(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const cleaned = normalizeQuery(text);
  if (!cleaned) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(cleaned);
    utter.lang = 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}
