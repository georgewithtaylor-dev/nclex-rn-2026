/**
 * 电子病历文本解析器（零 React 依赖，便于自动化脚本直接导入校验）。
 * 自动识别：
 *  1. 显式管道符表头 + 数据行（如 CASE-CHF-04 的 10 列 30-Hour Clinical Trend Table）
 *  2. 单行或多行时间点管道符生命体征/趋势记录（如 1200: BP 122/76 | HR 82 | ...）
 *  3. 实验室条目列表（- Key: Value）与普通段落
 */

export type EhrBlock =
  | { type: 'heading'; text: string }
  | { type: 'table'; title?: string; headers: string[]; rows: string[][] }
  | { type: 'bullets'; items: string[] }
  | { type: 'text'; text: string };

const KNOWN_KEY_RE =
  /^(T|Temp|Temperature|HR|RR|BP|SpO2|Weight|Net I\/O|I\/O|Urine Output|Urine|Drain|Pain|FHR|DTRs|Pediatric GCS|GCS|Pupils|Neuro|CIWA-Ar|CVP|BNP|pH|PaCO2|PaO2|HCO3-|K\+|Mg2\+|Cr|Creatinine|BUN|Na\+|Cl-|AST|ALT|MCV|Platelets|WBC|Hematocrit|Fibrinogen|PT\/INR|INR|Current BAL)\s+(.+)$/i;

const TIME_PREFIX_RE = /^((?:Day\s+\d+\s+\d{3,4}|Next\s+Day\s+\d{3,4}|\d{3,4})(?:\s+[A-Za-z]+)?):\s+(.+)$/;

function isExplicitTableHeader(line: string): boolean {
  if (!line.includes('|')) return false;
  if (TIME_PREFIX_RE.test(line)) return false;
  const cols = line.split('|').map((s) => s.trim());
  if (cols.length < 3 || cols.some((c) => !c)) return false;
  // 排除 "Admission Blood Alcohol Level (24 hr ago): 180 mg/dL | Current BAL: < 10 mg/dL" 这类带冒号数值的化验行
  if (cols.filter((c) => c.includes(':')).length >= 2) return false;
  return true;
}

function isPipeDataLine(line: string): boolean {
  const cols = line.split('|').map((s) => s.trim());
  return cols.length >= 2 && line.includes('|');
}

function parseKeyValueSegment(seg: string, fallbackIndex: number): [string, string] {
  const trimmed = seg.trim();
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 24) {
    const k = trimmed.slice(0, colonIdx).trim();
    const v = trimmed.slice(colonIdx + 1).trim();
    if (k && v && !/^\d+$/.test(k)) {
      return [k, v];
    }
  }
  const m = trimmed.match(KNOWN_KEY_RE);
  if (m) {
    return [m[1].trim(), m[2].trim()];
  }
  return [fallbackIndex === 0 ? 'Detail' : 'Findings / Notes', trimmed];
}

function parseKvPipeLines(lines: string[], title?: string): EhrBlock {
  const headers: string[] = [];
  const rowObjects: Record<string, string>[] = [];

  const ensureHeader = (h: string) => {
    if (!headers.includes(h)) headers.push(h);
  };

  for (const line of lines) {
    const rowObj: Record<string, string> = {};
    let rest = line.trim();
    const tm = rest.match(TIME_PREFIX_RE);
    if (tm) {
      ensureHeader('Time');
      rowObj['Time'] = tm[1].trim();
      rest = tm[2].trim();
    }
    const segs = rest.split('|').map((s) => s.trim()).filter(Boolean);
    segs.forEach((seg, sIdx) => {
      const [rawKey, val] = parseKeyValueSegment(seg, sIdx);
      let key = rawKey;
      if (rowObj[key] !== undefined) {
        let suffix = 2;
        while (rowObj[`${rawKey} ${suffix}`] !== undefined) suffix += 1;
        key = `${rawKey} ${suffix}`;
      }
      ensureHeader(key);
      rowObj[key] = val;
    });
    rowObjects.push(rowObj);
  }

  const rows = rowObjects.map((ro) => headers.map((h) => ro[h] ?? '—'));
  return { type: 'table', title, headers, rows };
}

function isMarkdownSeparator(line: string): boolean {
  const cleaned = line.replace(/\|/g, '').trim();
  return cleaned.length > 0 && /^[-:\s]+$/.test(cleaned);
}

function isSeparatorLine(line: string): boolean {
  return line.trim().length > 0 && isMarkdownSeparator(line) && line.includes('-');
}

function splitMarkdownRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((s) => s.trim());
}

export function parseEhrBlocks(content: string): EhrBlock[] {
  if (!content || !content.trim()) return [];
  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: EhrBlock[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }

    // 1. 检查是否为“小标题行 + 紧跟显式管道符表头 + 数据行”
    if (
      line.endsWith(':') &&
      i + 2 < rawLines.length &&
      isExplicitTableHeader(rawLines[i + 1].trim()) &&
      isPipeDataLine(rawLines[i + 2].trim())
    ) {
      const title = line.slice(0, -1).trim();
      const headerCols = splitMarkdownRow(rawLines[i + 1]);
      i += 2;
      if (i < rawLines.length && isSeparatorLine(rawLines[i])) i += 1;
      const rows: string[][] = [];
      while (i < rawLines.length && isPipeDataLine(rawLines[i].trim())) {
        const cols = splitMarkdownRow(rawLines[i]);
        while (cols.length < headerCols.length) cols.push('—');
        rows.push(cols.slice(0, Math.max(cols.length, headerCols.length)));
        i += 1;
      }
      blocks.push({ type: 'table', title, headers: headerCols, rows });
      continue;
    }

    // 2. 无标题的显式管道符表头 + 数据行
    if (
      isExplicitTableHeader(line) &&
      i + 1 < rawLines.length &&
      (isSeparatorLine(rawLines[i + 1]) || isPipeDataLine(rawLines[i + 1].trim()))
    ) {
      const headerCols = splitMarkdownRow(line);
      i += 1;
      if (i < rawLines.length && isSeparatorLine(rawLines[i])) i += 1;
      const rows: string[][] = [];
      while (i < rawLines.length && isPipeDataLine(rawLines[i].trim())) {
        const cols = splitMarkdownRow(rawLines[i]);
        while (cols.length < headerCols.length) cols.push('—');
        rows.push(cols.slice(0, Math.max(cols.length, headerCols.length)));
        i += 1;
      }
      if (rows.length > 0) {
        blocks.push({ type: 'table', headers: headerCols, rows });
        continue;
      }
    }

    // 3. 连续的时间点管道符记录（如生命体征 / 趋势表，不包含 "- " 开头的化验条目）
    if (!line.startsWith('- ') && line.includes('|') && (TIME_PREFIX_RE.test(line) || line.split('|').length >= 3)) {
      const kvLines: string[] = [];
      while (
        i < rawLines.length &&
        rawLines[i].trim() &&
        !rawLines[i].trim().startsWith('- ') &&
        rawLines[i].includes('|')
      ) {
        kvLines.push(rawLines[i].trim());
        i += 1;
      }
      blocks.push(parseKvPipeLines(kvLines));
      continue;
    }

    // 4. 化验列表条目（"- ..."）
    if (line.startsWith('- ')) {
      const items: string[] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('- ')) {
        items.push(rawLines[i].trim().slice(2).trim());
        i += 1;
      }
      blocks.push({ type: 'bullets', items });
      continue;
    }

    // 5. 普通小标题（以冒号结尾且长度较短）
    if (line.endsWith(':') && line.length <= 64) {
      blocks.push({ type: 'heading', text: line });
      i += 1;
      continue;
    }

    // 6. 普通叙述段落（合并紧邻的纯文本行）
    const paraLines: string[] = [line];
    i += 1;
    while (i < rawLines.length) {
      const nxt = rawLines[i].trim();
      if (!nxt || nxt.startsWith('- ') || nxt.includes('|') || (nxt.endsWith(':') && nxt.length <= 64)) {
        break;
      }
      paraLines.push(nxt);
      i += 1;
    }
    blocks.push({ type: 'text', text: paraLines.join(' ') });
  }

  return blocks;
}
