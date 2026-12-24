const REGEX_PRECEDING = new Set([
  "(",
  "[",
  "{",
  "}",
  ",",
  ";",
  ":",
  "=",
  "!",
  "&",
  "|",
  "?",
  "+",
  "-",
  "*",
  "%",
  "^",
  "~",
]);
const REGEX_KEYWORDS = new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await",
]);

function isIdentifierChar(ch: string): boolean {
  return /[A-Za-z0-9_$]/.test(ch);
}

/**
 * Blanks comments, quoted strings, template literals, Dart raw strings, and JS/TS regex literals
 * while preserving line breaks and byte offsets. Regex literals with quotes (e.g. `/don't/`)
 * no longer break scanning, and Dart raw strings (`r'C:\path\'`) ignore backslash escapes.
 */
export function maskStringsAndComments(content: string): string {
  const chars = content.split("");
  const n = chars.length;
  const blank = (from: number, to: number) => {
    for (let k = from; k < to && k < n; k++) {
      if (chars[k] !== "\n" && chars[k] !== "\r") chars[k] = " ";
    }
  };
  let prevChar = "";
  let prevWord = "";
  let prevIdent = false;

  const regexAllowed = (): boolean => {
    if (!prevChar) return true;
    if (prevIdent) return REGEX_KEYWORDS.has(prevWord);
    if (prevChar === '"' || prevChar === "'" || prevChar === "`") return false;
    if (prevChar === ")" || prevChar === "]") return false;
    return REGEX_PRECEDING.has(prevChar);
  };

  const consumeQuoted = (start: number, quote: string, raw: boolean): number => {
    let j = start + 1;
    while (j < n) {
      const ch = chars[j];
      if (!raw && ch === "\\") {
        j += 2;
        continue;
      }
      if (ch === quote) return j + 1;
      j++;
    }
    return n;
  };

  let i = 0;
  while (i < n) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      let j = i + 2;
      while (j < n && chars[j] !== "\n") j++;
      blank(i, j);
      i = j;
      continue;
    }
    if (ch === "/" && next === "*") {
      let j = i + 2;
      while (j < n && !(chars[j] === "*" && chars[j + 1] === "/")) j++;
      j = Math.min(n, j + 2);
      blank(i, j);
      i = j;
      continue;
    }
    if (ch === "r" && (next === "'" || next === '"') && (i === 0 || !isIdentifierChar(chars[i - 1]))) {
      const end = consumeQuoted(i + 1, next, true);
      blank(i, end);
      prevChar = next;
      prevIdent = false;
      prevWord = "";
      i = end;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const end = consumeQuoted(i, ch, false);
      blank(i, end);
      prevChar = ch;
      prevIdent = false;
      prevWord = "";
      i = end;
      continue;
    }
    if (ch === "/" && regexAllowed()) {
      let j = i + 1;
      let inClass = false;
      let closed = -1;
      while (j < n) {
        const rc = chars[j];
        if (rc === "\\") {
          j += 2;
          continue;
        }
        if (rc === "\n" || rc === "\r") break;
        if (rc === "[") inClass = true;
        else if (rc === "]") inClass = false;
        else if (rc === "/" && !inClass) {
          closed = j;
          break;
        }
        j++;
      }
      if (closed !== -1) {
        blank(i, closed + 1);
        prevChar = ")";
        prevIdent = false;
        prevWord = "";
        i = closed + 1;
        continue;
      }
      prevChar = "/";
      prevIdent = false;
      prevWord = "";
      i++;
      continue;
    }
    if (isIdentifierChar(ch)) {
      let j = i + 1;
      while (j < n && isIdentifierChar(chars[j])) j++;
      prevWord = content.slice(i, j);
      prevChar = chars[j - 1];
      prevIdent = true;
      i = j;
      continue;
    }
    prevChar = ch;
    prevIdent = false;
    prevWord = "";
    i++;
  }
  return chars.join("");
}
