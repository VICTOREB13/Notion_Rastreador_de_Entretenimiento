export interface StringSpan {
  start: number;
  end: number;
}

function isQuote(ch: string): boolean {
  return ch === '"' || ch === "'" || ch === "`";
}

/** Ranges of quoted literals (including delimiters) so scanners can reject matches inside strings. */
export function stringSpans(content: string): StringSpan[] {
  const spans: StringSpan[] = [];
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    if (!isQuote(ch)) {
      i++;
      continue;
    }
    const start = i;
    i++;
    while (i < content.length) {
      const current = content[i];
      if (current === "\\") {
        i += 2;
        continue;
      }
      if (current === ch) {
        i++;
        break;
      }
      i++;
    }
    spans.push({ start, end: i });
  }
  return spans;
}

export function isInsideSpan(index: number, spans: StringSpan[]): boolean {
  return spans.some((span) => index >= span.start && index < span.end);
}

/**
 * Blanks `//`, `/* *\/` (and optional `#`) comments while preserving string literals
 * and every byte offset. Used before regex route extraction so commented code is inert.
 */
export function maskComments(content: string, options: { hash?: boolean } = {}): string {
  const chars = content.split("");
  const length = chars.length;
  const blank = (from: number, to: number) => {
    for (let k = from; k < to && k < length; k++) {
      if (chars[k] !== "\n" && chars[k] !== "\r") chars[k] = " ";
    }
  };
  let i = 0;
  while (i < length) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (ch === "/" && next === "/") {
      const start = i;
      while (i < length && chars[i] !== "\n") i++;
      blank(start, i);
      continue;
    }
    if (ch === "/" && next === "*") {
      const start = i;
      i += 2;
      while (i < length && !(chars[i] === "*" && chars[i + 1] === "/")) i++;
      i = Math.min(length, i + 2);
      blank(start, i);
      continue;
    }
    if (options.hash && ch === "#") {
      const start = i;
      while (i < length && chars[i] !== "\n") i++;
      blank(start, i);
      continue;
    }
    if (isQuote(ch)) {
      i++;
      while (i < length) {
        if (chars[i] === "\\") {
          i += 2;
          continue;
        }
        if (chars[i] === ch) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    i++;
  }
  return chars.join("");
}

/** Returns the balanced `(...)` payload starting at the first char after an opening paren. */
export function readBalancedCall(content: string, startIndex: number): string {
  let depth = 1;
  let quote: string | null = null;
  for (let i = startIndex; i < content.length; i++) {
    const ch = content[i];
    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")" && --depth === 0) return content.slice(startIndex, i);
  }
  return content.slice(startIndex);
}
