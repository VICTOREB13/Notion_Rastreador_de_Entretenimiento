import { maskStringsAndComments } from "../skills/test-craft/scripts/audit_test_suite";

function matchParen(masked: string, openIndex: number): number {
  let depth = 1;
  for (let i = openIndex + 1; i < masked.length; i++) {
    if (masked[i] === "(") depth++;
    else if (masked[i] === ")" && --depth === 0) return i;
  }
  return masked.length - 1;
}

function chainIsStrict(masked: string, closeIndex: number): boolean {
  let i = closeIndex + 1;
  while (i < masked.length) {
    while (i < masked.length && /\s/.test(masked[i])) i++;
    if (masked[i] !== ".") return false;
    i++;
    while (i < masked.length && /\s/.test(masked[i])) i++;
    const ident = masked.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/)?.[0];
    if (!ident) return false;
    i += ident.length;
    while (i < masked.length && /\s/.test(masked[i])) i++;
    if (masked[i] !== "(") return false;
    const close = matchParen(masked, i);
    if (ident === "strict" && masked.slice(i, close + 1).replace(/\s/g, "") === "()") return true;
    i = close + 1;
  }
  return false;
}

/** Counts `z.object(...)` schemas that never chain an exact `.strict()`. `z.strictObject()` is valid. */
export function findLooseZodSchemas(code: string): number {
  const masked = maskStringsAndComments(code);
  let count = 0;
  const regex = /\bz\s*\.\s*(object|strictObject)\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(masked)) !== null) {
    if (match[1] === "strictObject") continue;
    const openIndex = match.index + match[0].length - 1;
    const closeIndex = matchParen(masked, openIndex);
    if (!chainIsStrict(masked, closeIndex)) count++;
  }
  return count;
}

export function hasStrictSchema(code: string): boolean {
  const masked = maskStringsAndComments(code);
  return /\.\s*strict\s*\(\s*\)|\bz\s*\.\s*strictObject\s*\(/.test(masked);
}

export function hasBoundaryValidation(code: string): boolean {
  const masked = maskStringsAndComments(code);
  if (/\.\s*safeParse\s*\(|\bzValidator\s*\(/.test(masked)) return true;
  const parseRegex = /([A-Za-z0-9_$]*)\s*\.\s*parse\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = parseRegex.exec(masked)) !== null) {
    if (match[1] === "JSON" || match[1] === "Date" || match[1] === "path") continue;
    return true;
  }
  return false;
}
