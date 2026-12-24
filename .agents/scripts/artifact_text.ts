/** Text helpers for organic Living Doc validation (YAML comments, fences, dates). */

export function stripInlineComment(value: string): string {
  let quote: string | null = null;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quote) {
      if (ch === "\\" && quote === '"') {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(value[i - 1]))) {
      return value.slice(0, i).trimEnd();
    }
  }
  return value.trimEnd();
}

export function stripQuotes(value: string): string {
  const trimmed = value.trim();
  const first = trimmed[0];
  if ((first === '"' || first === "'") && trimmed.length >= 2 && trimmed.endsWith(first)) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function normalizeHeading(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function parseInlineList(raw: string): string[] {
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return [];
  const items: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if ((ch === `"` || ch === `'`) && inner[i - 1] !== "\\") {
      quote = quote === ch ? null : (quote ?? ch);
    } else if (ch === "," && !quote) {
      const cleaned = stripQuotes(current);
      if (cleaned) items.push(cleaned);
      current = "";
      continue;
    }
    current += ch;
  }
  const last = stripQuotes(current);
  if (last) items.push(last);
  return items;
}

export function isValidIsoCalendarDate(value: string): boolean {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

interface FenceState {
  char: string;
  len: number;
}

function openFence(line: string): FenceState | null {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!match) return null;
  const marker = match[1];
  if (marker[0] === "`" && match[2].includes("`")) return null;
  return { char: marker[0], len: marker.length };
}

function closesFence(line: string, fence: FenceState): boolean {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
  return Boolean(match && match[1][0] === fence.char && match[1].length >= fence.len);
}

export function extractH2Headings(body: string): string[] {
  const headings: string[] = [];
  let fence: FenceState | null = null;
  for (const rawLine of body.split(/\r?\n/)) {
    if (fence) {
      if (closesFence(rawLine, fence)) fence = null;
      continue;
    }
    const opened = openFence(rawLine);
    if (opened) {
      fence = opened;
      continue;
    }
    const h2 = rawLine.trim().match(/^##\s+(.+?)\s*#*$/);
    if (h2) headings.push(h2[1].trim());
  }
  return headings;
}

function stripFencedBlocks(markdown: string): string {
  const kept: string[] = [];
  let fence: FenceState | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    if (fence) {
      if (closesFence(line, fence)) fence = null;
      kept.push("");
      continue;
    }
    const opened = openFence(line);
    if (opened) {
      fence = opened;
      kept.push("");
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n");
}

/** Blanks fenced code blocks and inline code spans, preserving line structure. */
export function stripCodeRegions(markdown: string): string {
  const chars = stripFencedBlocks(markdown).split("");
  const length = chars.length;
  let i = 0;
  while (i < length) {
    if (chars[i] !== "`") {
      i++;
      continue;
    }
    let run = 0;
    while (i + run < length && chars[i + run] === "`") run++;
    let j = i + run;
    let close = -1;
    while (j < length) {
      if (chars[j] === "`") {
        let closeRun = 0;
        while (j + closeRun < length && chars[j + closeRun] === "`") closeRun++;
        if (closeRun === run) {
          close = j;
          break;
        }
        j += closeRun;
      } else {
        j++;
      }
    }
    if (close === -1) {
      i += run;
      continue;
    }
    const end = close + run;
    for (let k = i; k < end; k++) {
      if (chars[k] !== "\n" && chars[k] !== "\r") chars[k] = " ";
    }
    i = end;
  }
  return chars.join("");
}
