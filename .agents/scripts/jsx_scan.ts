import { isInsideSpan, maskComments, stringSpans } from "./code_scan";

function skipQuoted(content: string, start: number): number {
  const quote = content[start];
  let i = start + 1;
  while (i < content.length) {
    const ch = content[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    i++;
  }
  return content.length;
}

function findTagEnd(content: string, start: number): number {
  let braceDepth = 0;
  let i = start;
  while (i < content.length) {
    const ch = content[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipQuoted(content, i);
      continue;
    }
    if (ch === "{") {
      braceDepth++;
    } else if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
    } else if (ch === ">" && braceDepth === 0) {
      return i;
    }
    i++;
  }
  return -1;
}

function skipBraces(content: string, start: number): number {
  let depth = 1;
  let i = start + 1;
  while (i < content.length) {
    const ch = content[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i = skipQuoted(content, i);
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return i + 1;
    i++;
  }
  return content.length;
}

/** Keeps only static text nodes: JSX `{...}` expressions, comments, and nested tags are skipped. */
export function extractStaticJsxText(inner: string): string {
  let out = "";
  let i = 0;
  while (i < inner.length) {
    const ch = inner[i];
    if (ch === "{") {
      i = skipBraces(inner, i);
      out += " ";
      continue;
    }
    if (ch === "<") {
      const end = inner.startsWith("<!--", i) ? inner.indexOf("-->", i + 4) : findTagEnd(inner, i + 1);
      i = end === -1 ? inner.length : inner.startsWith("<!--", i) ? end + 3 : end + 1;
      out += " ";
      continue;
    }
    out += ch;
    i++;
  }
  return out.replace(/\s+/g, " ").trim();
}

function findCloseTag(content: string, start: number, tagName: string): number {
  const regex = new RegExp(`</${tagName}\\s*>`, "gi");
  regex.lastIndex = start;
  const match = regex.exec(content);
  return match ? match.index : -1;
}

function matchesTag(tagName: string, filter: "heading" | "button"): boolean {
  return filter === "heading" ? /^h[1-6]$/i.test(tagName) : tagName.toLowerCase() === "button";
}

/** Extracts static text from `<h1..6>` headings or `<button>` elements without choking on JSX expressions. */
export function extractElementTexts(content: string, filter: "heading" | "button"): string[] {
  const masked = maskComments(content);
  const spans = stringSpans(masked);
  const texts: string[] = [];
  let cursor = 0;
  while (cursor < masked.length) {
    const lt = masked.indexOf("<", cursor);
    if (lt === -1) break;
    if (isInsideSpan(lt, spans)) {
      cursor = lt + 1;
      continue;
    }
    const open = masked.slice(lt).match(/^<([A-Za-z][A-Za-z0-9]*)(?=[\s/>])/);
    if (!open || !matchesTag(open[1], filter)) {
      cursor = lt + 1;
      continue;
    }
    const tagName = open[1].toLowerCase();
    const openEnd = findTagEnd(masked, lt + open[0].length);
    if (openEnd === -1) break;
    if (masked[openEnd - 1] === "/") {
      cursor = openEnd + 1;
      continue;
    }
    const closeStart = findCloseTag(masked, openEnd + 1, tagName);
    if (closeStart === -1) {
      cursor = openEnd + 1;
      continue;
    }
    const inner = masked.slice(openEnd + 1, closeStart);
    const text = extractStaticJsxText(inner);
    if (text) texts.push(text);
    cursor = masked.indexOf(">", closeStart) + 1 || closeStart + tagName.length + 3;
  }
  return texts;
}

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
