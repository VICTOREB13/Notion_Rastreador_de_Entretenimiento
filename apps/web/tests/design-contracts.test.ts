import { describe, test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const WEB_ROOT = path.resolve(__dirname, "..");
const SRC_ROOT = path.join(WEB_ROOT, "src");
const TESTS_ROOT = path.join(WEB_ROOT, "tests");

function collectFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return collectFiles(full);
    return /\.(ts|tsx|css|mjs)$/.test(entry.name) ? [full] : [];
  });
}

describe("apps/web design & architecture contracts", () => {
  test("Allo 1.2.5 variable font and SIL OFL license are present and loaded via next/font/local", () => {
    const fontPath = path.join(SRC_ROOT, "app/fonts/AlloVariableFriendly.woff2");
    const oflPath = path.join(SRC_ROOT, "app/fonts/OFL.txt");
    expect(fs.existsSync(fontPath)).toBe(true);
    expect(fs.existsSync(oflPath)).toBe(true);
    expect(fs.statSync(fontPath).size).toBe(164728);

    const layout = fs.readFileSync(path.join(SRC_ROOT, "app/layout.tsx"), "utf-8");
    expect(layout).toContain("localFont(");
    expect(layout).toContain("AlloVariableFriendly.woff2");
    expect(layout).toContain("--font-allo");
    expect(layout).not.toContain("Outfit");
    expect(layout).not.toContain("Plus_Jakarta_Sans");
    expect(layout).not.toContain("SmoothScroll");
    expect(fs.existsSync(path.join(SRC_ROOT, "components/layout/SmoothScroll.tsx"))).toBe(false);
  });

  test("package.json has zero RPC or Lenis runtime coupling", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(WEB_ROOT, "package.json"), "utf-8"));
    expect(pkg.dependencies["@repo/server"]).toBeUndefined();
    expect(pkg.dependencies["hono"]).toBeUndefined();
    expect(pkg.dependencies["lenis"]).toBeUndefined();
  });

  test("enforces <300 LoC across src and tests and rejects forbidden patterns", () => {
    const forbidden = [
      "@repo/server",
      "hono/client",
      "transition-all",
      "purple-",
      "violet-",
      "SmoothScroll",
      "__lenis",
      "defaultPoints",
      "font-inherit",
      "animate-in",
      "animate-bounce",
      "text-[9px]",
      "text-[10px]",
    ];

    let h1Count = 0;
    for (const file of collectFiles(SRC_ROOT)) {
      const content = fs.readFileSync(file, "utf-8");
      const rel = path.relative(SRC_ROOT, file);
      const lines = content.split("\n").length;
      expect({ rel, ok: file.endsWith(".css") ? lines < 500 : lines < 300 }).toEqual({ rel, ok: true });
      for (const token of forbidden) {
        expect({ rel, token, found: content.includes(token) }).toEqual({ rel, token, found: false });
      }
      if (!file.endsWith("opengraph-image.tsx")) {
        h1Count += (content.match(/<h1\b/g) || []).length;
      }
    }

    expect(h1Count).toBe(1);

    for (const testFile of collectFiles(TESTS_ROOT)) {
      const lines = fs.readFileSync(testFile, "utf-8").split("\n").length;
      expect({ file: path.basename(testFile), ok: lines < 300 }).toEqual({
        file: path.basename(testFile),
        ok: true,
      });
    }
  });

  test("enforces ARIA group on spline chart, lazy popover options, and reduced-motion shimmers", () => {
    const spline = fs.readFileSync(path.join(SRC_ROOT, "components/brand/DarkIslandSplineCard.tsx"), "utf-8");
    expect(spline).toContain('role="group"');
    expect(spline).toContain('e.key === "Escape"');
    expect(spline).toContain("motion-reduce:animate-none");

    const select = fs.readFileSync(path.join(SRC_ROOT, "components/ui/CustomSelect.tsx"), "utf-8");
    expect(select).toContain("{isOpen && (");
    expect(select).toContain('role="combobox"');
    expect(select).toContain("aria-expanded={isOpen}");

    for (const rel of [
      "components/catalog/GameCard.tsx",
      "components/catalog/MovieCard.tsx",
      "components/catalog/BentoCatalogSkeleton.tsx",
      "app/loading.tsx",
    ]) {
      expect(fs.readFileSync(path.join(SRC_ROOT, rel), "utf-8")).toContain("motion-reduce:animate-none");
    }

    const css = fs.readFileSync(path.join(SRC_ROOT, "app/globals.css"), "utf-8");
    expect(css).toContain("@theme inline");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".spring-segmented-pill[data-anchored=\"true\"]");
  });
});
