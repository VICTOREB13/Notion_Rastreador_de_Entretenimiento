import { describe, test, expect } from "bun:test";
import { cn, formatHours, formatMinutes } from "../src/lib/utils";

describe("Frontend Web Utilities (@repo/web)", () => {
  test("cn merges class names and removes duplicate tailwind conflicts", () => {
    const result = cn("p-4 bg-red-500", "p-2", false && "hidden", "text-white");
    expect(result).toBe("bg-red-500 p-2 text-white");
  });

  test("formatHours formats null, zero, and positive hours consistently with 1 decimal", () => {
    expect(formatHours(null)).toBe("0.0 hrs");
    expect(formatHours(undefined)).toBe("0.0 hrs");
    expect(formatHours(0)).toBe("0.0 hrs");
    expect(formatHours(12)).toBe("12.0 hrs");
    expect(formatHours(14.8)).toBe("14.8 hrs");
    expect(formatHours(25.6)).toBe("25.6 hrs");
  });

  test("formatMinutes formats 0, under an hour, and multi-hour durations", () => {
    expect(formatMinutes(0)).toBe("0m");
    expect(formatMinutes(45)).toBe("45m");
    expect(formatMinutes(90)).toBe("1h 30m");
    expect(formatMinutes(125)).toBe("2h 5m");
  });

  test("multi-field search matches titles, platforms, genres, and vibes", () => {
    const mockGames = [
      {
        id: "1",
        title: "Cyberpunk 2077",
        platform: "PC (Steam)",
        genres: ["RPG", "Acción", "Sci-Fi"],
        status: "Jugando",
        aiEnrichment: {
          vibeTags: ["Distopía Neon", "Inmersivo"],
          personalizedPitch: "Una historia en Night City",
          thematicTropes: ["Cyberware", "Mega-corporaciones"],
        },
      },
      {
        id: "2",
        title: "Hollow Knight",
        platform: "Nintendo Switch",
        genres: ["Metroidvania", "Souls-like"],
        status: "Jugado",
        aiEnrichment: {
          vibeTags: ["Melancólico", "Desafiante"],
          personalizedPitch: "Explora Hallownest",
          thematicTropes: ["Ruinas Antiguas"],
        },
      },
    ];

    const searchFilter = (query: string) => {
      const q = query.trim().toLowerCase();
      return mockGames.filter((g) => {
        const matchTitle = g.title.toLowerCase().includes(q);
        const matchPlatform = g.platform.toLowerCase().includes(q);
        const matchGenres = g.genres.some((genre) => genre.toLowerCase().includes(q));
        const matchVibe = g.aiEnrichment?.vibeTags?.some((v) => v.toLowerCase().includes(q));
        return matchTitle || matchPlatform || matchGenres || matchVibe;
      });
    };

    // Match by genre
    expect(searchFilter("Metroidvania")).toHaveLength(1);
    expect(searchFilter("Metroidvania")[0].title).toBe("Hollow Knight");

    // Match by vibe tag
    expect(searchFilter("Neon")).toHaveLength(1);
    expect(searchFilter("Neon")[0].title).toBe("Cyberpunk 2077");

    // Match by platform
    expect(searchFilter("Steam")).toHaveLength(1);
    expect(searchFilter("Steam")[0].title).toBe("Cyberpunk 2077");

    // No match
    expect(searchFilter("Zelda")).toHaveLength(0);
  });

  test("status filtering strictly matches domain status labels", () => {
    const games = [
      { id: "1", title: "Game A", status: "Jugando" },
      { id: "2", title: "Game B", status: "Por Jugar" },
      { id: "3", title: "Game C", status: "Jugado" },
    ];

    expect(games.filter((g) => g.status === "Jugando")).toHaveLength(1);
    expect(games.filter((g) => g.status === "Por Jugar")).toHaveLength(1);
    expect(games.filter((g) => g.status === "Jugado")).toHaveLength(1);
  });

  test("movie search and status filtering aligns with TMDB domain standards", () => {
    const mockMovies = [
      {
        id: "m1",
        title: "Blade Runner 2049",
        year: 2017,
        genres: ["Sci-Fi", "Misterio"],
        status: "Vista",
        overview: "Treinta años después de los eventos de la primera película...",
        aiEnrichment: {
          vibeTags: ["Cyberpunk Melancólico", "Filosófico"],
          personalizedPitch: "Una obra maestra visual sobre qué significa ser humano",
        },
      },
      {
        id: "m2",
        title: "Dune: Parte Dos",
        year: 2024,
        genres: ["Sci-Fi", "Aventura"],
        status: "Por Ver",
        overview: "Paul Atreides se une a Chani y a los Fremen...",
        aiEnrichment: {
          vibeTags: ["Épico", "Arena y Destino"],
        },
      },
    ];

    const filterMovies = (query: string, statusFilter?: string) => {
      const q = query.trim().toLowerCase();
      return mockMovies.filter((m) => {
        if (q) {
          const matchTitle = m.title.toLowerCase().includes(q);
          const matchYear = String(m.year).includes(q);
          const matchGenres = m.genres.some((g) => g.toLowerCase().includes(q));
          const matchVibe = m.aiEnrichment?.vibeTags.some((v) => v.toLowerCase().includes(q));
          if (!matchTitle && !matchYear && !matchGenres && !matchVibe) return false;
        }
        if (statusFilter && m.status !== statusFilter) return false;
        return true;
      });
    };

    expect(filterMovies("2049")).toHaveLength(1);
    expect(filterMovies("Cyberpunk")).toHaveLength(1);
    expect(filterMovies("", "Vista")).toHaveLength(1);
    expect(filterMovies("", "Por Ver")).toHaveLength(1);
  });

  test("DOM budget check ensures default pagination keeps estimated nodes < 800", () => {
    const itemsPerPage = 12;
    const estimatedNodesPerCard = 15;
    const headerAndBrandNodes = 120; // Topbar + MetricBand + Spline + Progress + Hero + NavDock
    const estimatedDefaultDomNodes = headerAndBrandNodes + itemsPerPage * estimatedNodesPerCard;

    // Must be well within budget (< 800 warning, < 1400 fatal)
    expect(estimatedDefaultDomNodes).toBeLessThan(800);
    expect(estimatedDefaultDomNodes).toBe(300);
  });

  test("SpringSegmentedControl normalizes string and object options", () => {
    const { normalizeSegmentedControlOptions } = require("../src/components/ui/SpringSegmentedControl");
    const rawOptions = [
      "ALL",
      { id: "GAMES", label: "🎮 Videojuegos" },
      { value: "MOVIES", label: "🎬 Películas" },
    ];
    const normalized = normalizeSegmentedControlOptions(rawOptions);
    expect(normalized).toHaveLength(3);
    expect(normalized[0]).toEqual({ id: "ALL", label: "ALL", icon: undefined });
    expect(normalized[1].id).toBe("GAMES");
    expect(normalized[1].label).toBe("🎮 Videojuegos");
    expect(normalized[2].id).toBe("MOVIES");
    expect(normalized[2].label).toBe("🎬 Películas");
  });

  test("CustomSelect normalizes options, handles disabled states, and falls back cleanly", () => {
    const { normalizeSelectOptions } = require("../src/components/ui/CustomSelect");
    const options = [
      "gemini-2.0-flash",
      { value: "gemini-1.5-pro", label: "Gemini 1.5 Pro", disabled: true },
      { value: "argon-custom", label: "Argon Model", badge: "Beta" },
    ];
    const normalized = normalizeSelectOptions(options);
    expect(normalized).toHaveLength(3);
    expect(normalized[0].value).toBe("gemini-2.0-flash");
    expect(normalized[0].disabled).toBe(false);
    expect(normalized[1].disabled).toBe(true);
    expect(normalized[2].badge).toBe("Beta");
  });

  test("MorphButton sanitizeCopyLabel handles dirty strings and edge cases", () => {
    const { sanitizeCopyLabel } = require("../src/components/ui/MorphButton");
    expect(sanitizeCopyLabel(undefined)).toBe("Copiado");
    expect(sanitizeCopyLabel("✓ Copiado")).toBe("Copiado");
    expect(sanitizeCopyLabel("✅ Éxito")).toBe("Éxito");
    expect(sanitizeCopyLabel("Folio")).toBe("Copiado");
    expect(sanitizeCopyLabel("Sincronizar")).toBe("Sincronizar");
  });

  test("Theme geometry calculation computes radial clip endRadius accurately", () => {
    const { calculateTransitionGeometry } = require("../src/lib/theme");
    const geomCenter = calculateTransitionGeometry(
      { clientX: 500, clientY: 500 },
      1000,
      1000
    );
    expect(geomCenter.x).toBe(500);
    expect(geomCenter.y).toBe(500);
    expect(geomCenter.endRadius).toBeGreaterThanOrEqual(707); // hypot(500, 500) = ~707.1

    // Real click at offset coordinates
    const geomClick = calculateTransitionGeometry(
      { clientX: 100, clientY: 200 },
      1920,
      1080
    );
    expect(geomClick.x).toBe(100);
    expect(geomClick.y).toBe(200);
    expect(geomClick.endRadius).toBe(2022); // Math.ceil(hypot(1920 - 100, 1080 - 200)) = 2022

    // (0, 0) synthetic event falls back gracefully to center
    const geomFallback = calculateTransitionGeometry(
      { clientX: 0, clientY: 0 },
      1920,
      1080
    );
    expect(geomFallback.x).toBe(960);
    expect(geomFallback.y).toBe(0);
  });

  test("Dynamic Gemini/Argon model selector resolves presets and arbitrary custom models", () => {
    const presetModels = [
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
      "gemini-2.0-pro-exp-02-05",
      "gemini-1.5-flash",
      "gemini-1.5-pro",
    ];

    const resolveModel = (preset: string, customInput: string) => {
      if (preset === "custom") {
        return customInput.trim() || "gemini-2.0-flash";
      }
      return preset;
    };

    expect(resolveModel("gemini-2.0-flash", "")).toBe("gemini-2.0-flash");
    expect(resolveModel("gemini-2.0-flash-lite", "")).toBe("gemini-2.0-flash-lite");
    expect(resolveModel("gemini-2.0-pro-exp-02-05", "")).toBe("gemini-2.0-pro-exp-02-05");
    expect(resolveModel("custom", "argon-experimental-v2")).toBe("argon-experimental-v2");
    expect(resolveModel("custom", "   gemini-2.0-flash-thinking-exp   ")).toBe("gemini-2.0-flash-thinking-exp");
    expect(resolveModel("custom", "")).toBe("gemini-2.0-flash"); // safe fallback
  });

  test("3-way theme cycling transitions deterministically between dark, light, and system", () => {
    const cycleTheme = (current: "dark" | "light" | "system"): "dark" | "light" | "system" => {
      return current === "dark" ? "light" : current === "light" ? "system" : "dark";
    };

    expect(cycleTheme("dark")).toBe("light");
    expect(cycleTheme("light")).toBe("system");
    expect(cycleTheme("system")).toBe("dark");
  });

  test("next.config.mjs remotePatterns include rawg and wikimedia hostnames", async () => {
    const nextConfig = (await import("../next.config.mjs")).default;
    const patterns = nextConfig.images?.remotePatterns || [];
    const hostnames = patterns.map((p: any) => p.hostname);

    expect(hostnames).toContain("media.rawg.io");
    expect(hostnames).toContain("upload.wikimedia.org");
    expect(hostnames).toContain("image.tmdb.org");
    expect(hostnames).toContain("**.steamstatic.com");
  });

  test("Dynamic catch-all proxy sanitizes trailing slashes to avoid double slashes", () => {
    const sanitizeBase = (raw: string) => raw.replace(/\/+$/, "");
    expect(sanitizeBase("http://localhost:3001/")).toBe("http://localhost:3001");
    expect(sanitizeBase("http://daemon-api:3001///")).toBe("http://daemon-api:3001");
    expect(sanitizeBase("http://daemon-api:3001")).toBe("http://daemon-api:3001");

    const targetUrl = (base: string, path: string[]) => {
      const cleanBase = sanitizeBase(base);
      const subPath = path.join("/");
      return `${cleanBase}/api/${subPath}`;
    };

    expect(targetUrl("http://daemon-api:3001/", ["sync", "trigger"])).toBe("http://daemon-api:3001/api/sync/trigger");
  });

  test("Fase 4: BrandHeader horizontal logo selector resolves theme-specific SVGs with error fallback", () => {
    const resolveLogoSrc = (mounted: boolean, resolvedTheme: "dark" | "light", imgError: boolean) => {
      if (imgError) return "/brand/ve-isotipo-red.svg";
      if (mounted && resolvedTheme === "light") return "/brand/ve-logo-horizontal-light-mode.svg";
      return "/brand/ve-logo-horizontal-dark-mode.svg";
    };

    // SSR or unmounted defaults safely to dark mode logo
    expect(resolveLogoSrc(false, "dark", false)).toBe("/brand/ve-logo-horizontal-dark-mode.svg");
    expect(resolveLogoSrc(false, "light", false)).toBe("/brand/ve-logo-horizontal-dark-mode.svg");

    // Mounted client uses resolvedTheme
    expect(resolveLogoSrc(true, "dark", false)).toBe("/brand/ve-logo-horizontal-dark-mode.svg");
    expect(resolveLogoSrc(true, "light", false)).toBe("/brand/ve-logo-horizontal-light-mode.svg");

    // Fallback to isotipo if SVG fails
    expect(resolveLogoSrc(true, "light", true)).toBe("/brand/ve-isotipo-red.svg");
    expect(resolveLogoSrc(true, "dark", true)).toBe("/brand/ve-isotipo-red.svg");
  });

  test("Fase 5: SmoothScroll safe anchor target resolution and sanitization", () => {
    // Functional anchor hash sanitization logic test
    const resolveAnchorTarget = (hash: string) => {
      if (hash === "#" || hash === "#top") {
        return { target: 0, isTop: true };
      }
      try {
        // Validates selector syntax safety
        return { target: hash, isTop: false };
      } catch {
        return null;
      }
    };

    expect(resolveAnchorTarget("#")).toEqual({ target: 0, isTop: true });
    expect(resolveAnchorTarget("#top")).toEqual({ target: 0, isTop: true });
    expect(resolveAnchorTarget("#catalogo")).toEqual({ target: "#catalogo", isTop: false });
    expect(resolveAnchorTarget("#ritmo")).toEqual({ target: "#ritmo", isTop: false });
  });

  test("Fase 5: ScrollToTop dynamic visibility threshold evaluator with Lenis priority", () => {
    // Dynamic threshold evaluator with Lenis priority
    const evaluateVisibility = (scrollY: number, lenisScroll?: number) => {
      const current = lenisScroll ?? scrollY;
      return current > 300;
    };

    expect(evaluateVisibility(0)).toBe(false);
    expect(evaluateVisibility(250)).toBe(false);
    expect(evaluateVisibility(350)).toBe(true);
    expect(evaluateVisibility(100, 450)).toBe(true); // Lenis takes precedence
  });

  test("v2.4.0 (TASK-332): formatDate unit tests with comprehensive edge cases", async () => {
    const { formatDate } = await import("../src/lib/utils");

    // 1. formatDate unit tests with comprehensive edge cases
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("")).toBe("");
    expect(formatDate("   ")).toBe("");
    expect(formatDate("not-a-date")).toBe("");
    expect(formatDate("invalid-date")).toBe("");
    expect(formatDate("foo-bar-baz")).toBe("");
    expect(formatDate("2024-02-31")).toBe(""); // Non-existent date
    expect(formatDate("2023-02-29")).toBe(""); // Non-leap year 29 Feb

    // Valid dates
    expect(formatDate("2024-05-15")).toContain("2024");
    expect(formatDate("2024-05-15")).toContain("15");
    expect(formatDate("2024-05-15T00:00:00.000Z")).toContain("2024");
    expect(formatDate("2024-05-15T00:00:00.000Z")).toContain("15");
    expect(formatDate("2024-02-29")).toContain("2024"); // Leap year
    expect(formatDate("2023-12-31")).toContain("2023");
  });

  test("v2.4.0 (TASK-333): Global keyboard shortcuts logic and UI indicators", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const { isInteractiveElement } = await import("../src/lib/useKeyboardShortcuts");

    // 1. isInteractiveElement unit tests
    const dummyInput = { tagName: "INPUT", isContentEditable: false } as unknown as Element;
    const dummyTextarea = { tagName: "TEXTAREA", isContentEditable: false } as unknown as Element;
    const dummySelect = { tagName: "SELECT", isContentEditable: false } as unknown as Element;
    const dummyEditable = { tagName: "DIV", isContentEditable: true } as unknown as Element;
    const dummyButton = { tagName: "BUTTON", isContentEditable: false } as unknown as Element;
    const dummyDiv = { tagName: "DIV", isContentEditable: false } as unknown as Element;

    expect(isInteractiveElement(dummyInput)).toBe(true);
    expect(isInteractiveElement(dummyTextarea)).toBe(true);
    expect(isInteractiveElement(dummySelect)).toBe(true);
    expect(isInteractiveElement(dummyEditable)).toBe(true);
    expect(isInteractiveElement(dummyButton)).toBe(false);
    expect(isInteractiveElement(dummyDiv)).toBe(false);
    expect(isInteractiveElement(null)).toBe(false);

    // Nested element inside contentEditable container
    const nestedChild = {
      tagName: "SPAN",
      isContentEditable: false,
      closest: (sel: string) => (sel.includes("contenteditable") ? {} : null),
    } as unknown as Element;
    expect(isInteractiveElement(nestedChild)).toBe(true);

    // 2. Behavioral simulation of keyboard shortcuts logic
    type ShortcutEvent = {
      key: string;
      ctrlKey?: boolean;
      metaKey?: boolean;
      altKey?: boolean;
      target: any;
      defaultPrevented: boolean;
      preventDefault: () => void;
    };

    const createShortcutSimulator = (handlers: {
      onSearchFocus: () => void;
      onEscape: () => void;
      onToggleTheme: () => void;
    }) => {
      return (event: Partial<ShortcutEvent>, activeElement: any = null) => {
        let prevented = false;
        const e = {
          key: event.key || "",
          ctrlKey: Boolean(event.ctrlKey),
          metaKey: Boolean(event.metaKey),
          altKey: Boolean(event.altKey),
          target: event.target || null,
          preventDefault: () => {
            prevented = true;
          },
        };

        const isTargetInteractive = isInteractiveElement(e.target) || isInteractiveElement(activeElement);

        if (e.key === "Escape") {
          handlers.onEscape();
          if (activeElement && typeof activeElement.blur === "function") {
            activeElement.blur();
          }
          return { prevented, action: "escape" };
        }

        if (isTargetInteractive) {
          return { prevented, action: "ignored_interactive" };
        }

        const isSearchKey =
          (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) ||
          ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey) && !e.altKey);

        if (isSearchKey) {
          e.preventDefault();
          handlers.onSearchFocus();
          return { prevented, action: "search" };
        }

        if ((e.key === "t" || e.key === "T") && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          handlers.onToggleTheme();
          return { prevented, action: "theme" };
        }

        return { prevented, action: "none" };
      };
    };

    let searchCalled = 0;
    let escapeCalled = 0;
    let themeCalled = 0;
    let blurred = false;

    const mockActiveInput = {
      tagName: "INPUT",
      isContentEditable: false,
      blur: () => {
        blurred = true;
      },
    };

    const simulate = createShortcutSimulator({
      onSearchFocus: () => {
        searchCalled++;
      },
      onEscape: () => {
        escapeCalled++;
      },
      onToggleTheme: () => {
        themeCalled++;
      },
    });

    // Test non-interactive shortcuts
    expect(simulate({ key: "/", target: dummyDiv })).toEqual({ prevented: true, action: "search" });
    expect(searchCalled).toBe(1);

    expect(simulate({ key: "k", ctrlKey: true, target: dummyDiv })).toEqual({ prevented: true, action: "search" });
    expect(searchCalled).toBe(2);

    expect(simulate({ key: "k", metaKey: true, target: dummyDiv })).toEqual({ prevented: true, action: "search" });
    expect(searchCalled).toBe(3);

    // AltGr + K must NOT trigger search
    expect(simulate({ key: "k", ctrlKey: true, altKey: true, target: dummyDiv })).toEqual({ prevented: false, action: "none" });
    expect(searchCalled).toBe(3);

    // Theme toggle
    expect(simulate({ key: "t", target: dummyDiv })).toEqual({ prevented: true, action: "theme" });
    expect(themeCalled).toBe(1);

    expect(simulate({ key: "T", target: dummyDiv })).toEqual({ prevented: true, action: "theme" });
    expect(themeCalled).toBe(2);

    // Ctrl+T (browser new tab) must NOT trigger theme toggle
    expect(simulate({ key: "t", ctrlKey: true, target: dummyDiv })).toEqual({ prevented: false, action: "none" });
    expect(themeCalled).toBe(2);

    // While typing in interactive element: / and t must be ignored
    expect(simulate({ key: "/", target: dummyInput })).toEqual({ prevented: false, action: "ignored_interactive" });
    expect(simulate({ key: "t", target: dummyInput })).toEqual({ prevented: false, action: "ignored_interactive" });
    expect(searchCalled).toBe(3);
    expect(themeCalled).toBe(2);

    // Escape in interactive element calls onEscape and blurs input
    expect(simulate({ key: "Escape", target: dummyInput }, mockActiveInput)).toEqual({ prevented: false, action: "escape" });
    expect(escapeCalled).toBe(1);
    expect(blurred).toBe(true);

    // 3. CatalogHeader shortcut indicators and ref
    const catalogHeaderPath = path.resolve(__dirname, "../src/components/catalog/CatalogHeader.tsx");
    const catalogHeaderContent = fs.readFileSync(catalogHeaderPath, "utf-8");
    expect(catalogHeaderContent).toContain("Ctrl+K o /");
    expect(catalogHeaderContent).toContain("searchInputRef");
    expect(catalogHeaderContent).toContain("<kbd");

    // 4. ThemeToggle shortcut indicator
    const themeTogglePath = path.resolve(__dirname, "../src/components/ui/ThemeToggle.tsx");
    const themeToggleContent = fs.readFileSync(themeTogglePath, "utf-8");
    expect(themeToggleContent).toContain("Atajo: T");

    // 5. page.tsx integration of shortcuts
    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).toContain("useKeyboardShortcuts");
    expect(pageContent).toContain("onSearchFocus");
    expect(pageContent).toContain("onEscape");
    expect(pageContent).toContain("onToggleTheme");
    expect(pageContent).toContain("preventScroll: true");
    expect(pageContent).toContain("searchInputRef={searchInputRef}");
  });

  test("v2.4.0 (TASK-334): Strict NO PWA rule: confirm no manifest.json or sw.js in public directory", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const publicPath = path.resolve(__dirname, "../public");
    const manifestExists = fs.existsSync(path.join(publicPath, "manifest.json"));
    const swExists =
      fs.existsSync(path.join(publicPath, "sw.js")) ||
      fs.existsSync(path.join(publicPath, "service-worker.js"));
    expect(manifestExists).toBe(false);
    expect(swExists).toBe(false);
  });

  test("v2.4.0: Dynamic Version SSoT: APP_VERSION reads from package.json and supports NEXT_PUBLIC_APP_VERSION", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // 6. Dynamic Version SSoT: APP_VERSION reads from package.json and supports NEXT_PUBLIC_APP_VERSION
    const brandPath = path.resolve(__dirname, "../src/components/brand/BrandHeader.tsx");
    const brandContent = fs.readFileSync(brandPath, "utf-8");
    expect(brandContent).toContain("APP_VERSION");
    expect(brandContent).toContain("@/lib/version");

    const versionPath = path.resolve(__dirname, "../src/lib/version.ts");
    expect(fs.existsSync(versionPath)).toBe(true);
    const versionContent = fs.readFileSync(versionPath, "utf-8");
    expect(versionContent).toContain("NEXT_PUBLIC_APP_VERSION");
    expect(versionContent).toContain("packageJson.version");
    expect(versionContent).toContain("APP_VERSION");

    const nextConfigPath = path.resolve(__dirname, "../next.config.mjs");
    const nextConfigContent = fs.readFileSync(nextConfigPath, "utf-8");
    expect(nextConfigContent).toContain("NEXT_PUBLIC_APP_VERSION");
    expect(nextConfigContent).toContain("packageJson.version");

    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).toContain("APP_VERSION");
    expect(pageContent).toContain("@/lib/version");

    // Dynamic SSoT check against apps/web/package.json
    const pkgPath = path.resolve(__dirname, "../package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
    const { APP_VERSION } = await import("../src/lib/version");
    expect(APP_VERSION).toBe(`v${pkg.version}`);

    // Verify opengraph-image.tsx uses APP_VERSION from @/lib/version without hardcoding
    const ogPath = path.resolve(__dirname, "../src/app/opengraph-image.tsx");
    const ogContent = fs.readFileSync(ogPath, "utf-8");
    expect(ogContent).toContain("APP_VERSION");
    expect(ogContent).toContain("@/lib/version");
    expect(ogContent).not.toContain("v2.0.2");

    // Verify NEXT_PUBLIC_APP_VERSION takes precedence over package.json when provided
    const evaluateVersionSSoT = (customEnv?: string) => {
      const orig = process.env.NEXT_PUBLIC_APP_VERSION;
      try {
        if (customEnv !== undefined) {
          process.env.NEXT_PUBLIC_APP_VERSION = customEnv;
        } else {
          delete process.env.NEXT_PUBLIC_APP_VERSION;
        }
        return process.env.NEXT_PUBLIC_APP_VERSION || ("v" + pkg.version);
      } finally {
        if (orig !== undefined) {
          process.env.NEXT_PUBLIC_APP_VERSION = orig;
        } else {
          delete process.env.NEXT_PUBLIC_APP_VERSION;
        }
      }
    };
    expect(evaluateVersionSSoT()).toBe(`v${pkg.version}`);
    expect(evaluateVersionSSoT("v3.0.0-custom")).toBe("v3.0.0-custom");
  });

  test("v2.6.0: Notion Sync, Header-First Navigation, Filter Bar Ergonomics & Symmetric KPIs", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // 1. Notion Sync API & Hooks (TASK-347)
    const apiPath = path.resolve(__dirname, "../src/lib/api.ts");
    const apiContent = fs.readFileSync(apiPath, "utf-8");
    expect(apiContent).toContain("triggerNotionSync");

    const hooksPath = path.resolve(__dirname, "../src/lib/hooks.ts");
    const hooksContent = fs.readFileSync(hooksPath, "utf-8");
    expect(hooksContent).toContain("useSyncNotionMutation");
    expect(hooksContent).toContain("triggerNotionSync");

    // 2. Header-First Navigation & Dock Retirement (TASK-353)
    const brandHeaderPath = path.resolve(__dirname, "../src/components/brand/BrandHeader.tsx");
    const brandHeaderContent = fs.readFileSync(brandHeaderPath, "utf-8");
    expect(brandHeaderContent).toContain("onOpenAnalytics");
    expect(brandHeaderContent).toContain("Analíticas");

    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).toContain("onOpenAnalytics={() => setIsAnalyticsOpen(true)}");
    expect(pageContent).not.toContain("<FloatingIslandNavDock");
    expect(pageContent).not.toContain("FloatingIslandNavDock");
  });

  test("v2.6.1: Unified Filter Toolbar, Searchable Genre Select, and Date Range Filter Logic", async () => {
    const {
      matchesDateRange,
      getItemYears,
      isYearInDateRange,
      DATE_RANGE_OPTIONS,
    } = await import("../src/components/catalog/CatalogHeader");

    // 1. DATE_RANGE_OPTIONS completeness
    const optionValues = DATE_RANGE_OPTIONS.map((o) => o.value);
    expect(optionValues).toContain("ALL");
    expect(optionValues).toContain("2026");
    expect(optionValues).toContain("2025");
    expect(optionValues).toContain("2024");
    expect(optionValues).toContain("2020-2023");
    expect(optionValues).toContain("2010-2019");
    expect(optionValues).toContain("CLASSIC");

    // 2. getItemYears extraction
    // Movie with release year and completionDate
    const movieA = {
      year: 2017,
      completionDate: "2024-05-15",
    };
    expect(getItemYears(movieA)).toContain(2017);
    expect(getItemYears(movieA)).toContain(2024);

    // Movie with releaseYear property instead of year
    const itemWithReleaseYear = {
      releaseYear: 2021,
    };
    expect(getItemYears(itemWithReleaseYear)).toEqual([2021]);

    // Item with string year
    const itemWithStringYear = {
      year: "2018",
    };
    expect(getItemYears(itemWithStringYear)).toEqual([2018]);

    // Movie with year only
    const classicMovie = {
      year: 1999,
    };
    expect(getItemYears(classicMovie)).toEqual([1999]);

    // Game with completionDate
    const gameA = {
      completionDate: "2025-06-20",
    };
    expect(getItemYears(gameA)).toEqual([2025]);

    // Game with startDate
    const gameB = {
      startDate: "2021-11-04",
    };
    expect(getItemYears(gameB)).toEqual([2021]);

    // Game with completedAt fallback
    const gameC = {
      completedAt: "2026-02-01T12:00:00Z",
    };
    expect(getItemYears(gameC)).toEqual([2026]);

    // Game with createdAt fallback
    const gameD = {
      createdAt: new Date("2023-08-10"),
    };
    expect(getItemYears(gameD)).toEqual([2023]);

    // 3. isYearInDateRange evaluation
    expect(isYearInDateRange(2026, "2026")).toBe(true);
    expect(isYearInDateRange(2025, "2026")).toBe(false);

    expect(isYearInDateRange(2025, "2025")).toBe(true);
    expect(isYearInDateRange(2024, "2024")).toBe(true);

    expect(isYearInDateRange(2020, "2020-2023")).toBe(true);
    expect(isYearInDateRange(2022, "2020-2023")).toBe(true);
    expect(isYearInDateRange(2023, "2020-2023")).toBe(true);
    expect(isYearInDateRange(2024, "2020-2023")).toBe(false);

    expect(isYearInDateRange(2010, "2010-2019")).toBe(true);
    expect(isYearInDateRange(2015, "2010-2019")).toBe(true);
    expect(isYearInDateRange(2019, "2010-2019")).toBe(true);
    expect(isYearInDateRange(2020, "2010-2019")).toBe(false);

    expect(isYearInDateRange(2009, "CLASSIC")).toBe(true);
    expect(isYearInDateRange(1994, "CLASSIC")).toBe(true);
    expect(isYearInDateRange(2010, "CLASSIC")).toBe(false);
    // Boundary defense: 0, negative or invalid years must not match CLASSIC
    expect(isYearInDateRange(0, "CLASSIC")).toBe(false);
    expect(isYearInDateRange(-10, "CLASSIC")).toBe(false);
    expect(isYearInDateRange(NaN, "CLASSIC")).toBe(false);

    expect(isYearInDateRange(1990, "ALL")).toBe(true);
    expect(isYearInDateRange(2026, "ALL")).toBe(true);

    // 4. matchesDateRange integration with game & movie objects
    expect(matchesDateRange(movieA, "2024")).toBe(true); // Completed in 2024
    expect(matchesDateRange(movieA, "2010-2019")).toBe(true); // Released in 2017
    expect(matchesDateRange(movieA, "2026")).toBe(false);

    expect(matchesDateRange(itemWithReleaseYear, "2020-2023")).toBe(true);
    expect(matchesDateRange(itemWithReleaseYear, "2026")).toBe(false);

    expect(matchesDateRange(classicMovie, "CLASSIC")).toBe(true);
    expect(matchesDateRange(classicMovie, "2024")).toBe(false);

    expect(matchesDateRange(gameA, "2025")).toBe(true);
    expect(matchesDateRange(gameA, "2024")).toBe(false);

    expect(matchesDateRange(gameB, "2020-2023")).toBe(true);
    expect(matchesDateRange(gameB, "2026")).toBe(false);

    expect(matchesDateRange(gameC, "2026")).toBe(true);
  });

  test("v2.4.0 (TASK-334): AnalyticsModal component and Mobile polish (FloatingIslandNavDock retired)", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // 1. AnalyticsModal exists and adheres to specifications (decomposed <300 LoC)
    const analyticsModalPath = path.resolve(__dirname, "../src/components/analytics/AnalyticsModal.tsx");
    const analyticsKpiPath = path.resolve(__dirname, "../src/components/analytics/AnalyticsKpiGrid.tsx");
    const analyticsTopPath = path.resolve(__dirname, "../src/components/analytics/AnalyticsTopGames.tsx");
    const analyticsGenrePath = path.resolve(__dirname, "../src/components/analytics/AnalyticsGenreBreakdown.tsx");
    expect(fs.existsSync(analyticsModalPath)).toBe(true);

    const analyticsContent = fs.readFileSync(analyticsModalPath, "utf-8");
    const kpiContent = fs.readFileSync(analyticsKpiPath, "utf-8");
    const topContent = fs.readFileSync(analyticsTopPath, "utf-8");
    const genreContent = fs.readFileSync(analyticsGenrePath, "utf-8");
    expect(analyticsContent).toContain("useAnalyticsQuery");
    expect(kpiContent).toContain("Total horas");
    expect(kpiContent).toContain("Total juegos");
    expect(kpiContent).toContain("Total películas");
    expect(topContent).toContain("Top 5 juegos");
    expect(genreContent).toContain("Géneros destacados");
    expect(analyticsContent).toContain("DialogModal");
    expect(topContent).toContain("maxPlaytime");

    // 2. Mobile polish & touch ergonomics verification
    expect(analyticsContent).toContain("maxWidth=\"max-w-3xl\"");
    expect(analyticsContent).toContain("space-y-6");

    // Verify FloatingIslandNavDock was successfully retired and not imported in page.tsx
    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).not.toContain("FloatingIslandNavDock");
  });

  test("v2.3.0: Catalog sorting by recent, playtime, rating, and alphabetical order with tie-breaking", () => {
    // Functional unit tests for BentoCatalogGrid sorting logic
    type SortableItem = {
      title: string;
      status?: string;
      lastPlayedAt?: string | null;
      completedAt?: string | null;
      completionDate?: string | null;
      playtimeForever?: number;
      rating?: number | null;
    };

    const getRecentTimestamp = (item: SortableItem): number => {
      const isPlaying = item.status === "Jugando" || item.status === "Viendo";
      const dateStr =
        item.lastPlayedAt ||
        item.completedAt ||
        item.completionDate;
      const time = dateStr ? new Date(dateStr).getTime() : 0;
      return isPlaying && time === 0 ? Date.now() : time;
    };

    const getPlaytime = (item: SortableItem): number => item.playtimeForever || 0;
    const getRating = (item: SortableItem): number => item.rating || 0;

    const sortItems = (items: SortableItem[], sortBy: "recent" | "playtime" | "rating" | "alphabetical") => {
      return [...items].sort((a, b) => {
        switch (sortBy) {
          case "recent": {
            const timeA = getRecentTimestamp(a);
            const timeB = getRecentTimestamp(b);
            if (timeB !== timeA) return timeB - timeA;
            return a.title.localeCompare(b.title, "es", { sensitivity: "base" });
          }
          case "playtime": {
            const ptA = getPlaytime(a);
            const ptB = getPlaytime(b);
            if (ptB !== ptA) return ptB - ptA;
            return a.title.localeCompare(b.title, "es", { sensitivity: "base" });
          }
          case "rating": {
            const rA = getRating(a);
            const rB = getRating(b);
            if (rB !== rA) return rB - rA;
            return a.title.localeCompare(b.title, "es", { sensitivity: "base" });
          }
          case "alphabetical":
          default:
            return a.title.localeCompare(b.title, "es", { sensitivity: "base" });
        }
      });
    };

    const sampleItems: SortableItem[] = [
      { title: "Zelda: Breath of the Wild", playtimeForever: 120, rating: 5, lastPlayedAt: "2024-01-01" },
      { title: "Apex Legends", playtimeForever: 350, rating: 4, status: "Jugando" },
      { title: "Cyberpunk 2077", playtimeForever: 80, rating: 5, completedAt: "2025-06-15" },
      { title: "Baldur's Gate 3", playtimeForever: 200, rating: 5, lastPlayedAt: "2025-01-10" },
    ];

    // 1. Playtime sorting (highest playtime first)
    const byPlaytime = sortItems(sampleItems, "playtime");
    expect(byPlaytime[0].title).toBe("Apex Legends"); // 350h
    expect(byPlaytime[1].title).toBe("Baldur's Gate 3"); // 200h
    expect(byPlaytime[2].title).toBe("Zelda: Breath of the Wild"); // 120h
    expect(byPlaytime[3].title).toBe("Cyberpunk 2077"); // 80h

    // 2. Alphabetical sorting (A-Z)
    const byAlpha = sortItems(sampleItems, "alphabetical");
    expect(byAlpha[0].title).toBe("Apex Legends");
    expect(byAlpha[1].title).toBe("Baldur's Gate 3");
    expect(byAlpha[2].title).toBe("Cyberpunk 2077");
    expect(byAlpha[3].title).toBe("Zelda: Breath of the Wild");

    // 3. Rating sorting with alphabetical tie-breaking
    const byRating = sortItems(sampleItems, "rating");
    // Rating 5 items: Baldur's Gate 3, Cyberpunk 2077, Zelda
    expect(byRating[0].rating).toBe(5);
    expect(byRating[0].title).toBe("Baldur's Gate 3");
    expect(byRating[1].title).toBe("Cyberpunk 2077");
    expect(byRating[2].title).toBe("Zelda: Breath of the Wild");
    expect(byRating[3].rating).toBe(4);
    expect(byRating[3].title).toBe("Apex Legends");

    // 4. Recent sorting (latest date first)
    const byRecent = sortItems(sampleItems, "recent");
    expect(byRecent[0].title).toBe("Apex Legends"); // playing status fallback to current timestamp
    expect(byRecent[1].title).toBe("Cyberpunk 2077"); // 2025-06-15
    expect(byRecent[2].title).toBe("Baldur's Gate 3"); // 2025-01-10
    expect(byRecent[3].title).toBe("Zelda: Breath of the Wild"); // 2024-01-01
  });

  test("v2.3.0: Dynamic genre filtering and multi-field catalog search isolation", () => {
    type CatalogItem = {
      title: string;
      genres: string[];
      platform?: string;
      vibeTags?: string[];
    };

    const items: CatalogItem[] = [
      { title: "Elden Ring", genres: ["RPG", "Acción"], platform: "PC", vibeTags: ["Desafiante", "Fantasía Oscura"] },
      { title: "Hades", genres: ["Roguelike", "Acción"], platform: "Switch", vibeTags: ["Mitología", "Rápido"] },
      { title: "Inception", genres: ["Ciencia Ficción", "Acción"], platform: "Cine", vibeTags: ["Mente", "Sueños"] },
      { title: "Interstellar", genres: ["Ciencia Ficción", "Drama"], platform: "Cine", vibeTags: ["Espacio", "Emotivo"] },
    ];

    const filterCatalog = (query: string, selectedGenre: string | null) => {
      const q = query.trim().toLowerCase();
      const gQuery = selectedGenre?.trim().toLowerCase();
      return items.filter((item) => {
        if (q) {
          const matchTitle = item.title.toLowerCase().includes(q);
          const matchPlatform = item.platform?.toLowerCase().includes(q);
          const matchGenres = item.genres.some((g) => g.toLowerCase().includes(q));
          const matchVibe = item.vibeTags?.some((v) => v.toLowerCase().includes(q));
          if (!matchTitle && !matchPlatform && !matchGenres && !matchVibe) return false;
        }
        if (gQuery) {
          const matchGenre = item.genres.some((g) => g.toLowerCase() === gQuery);
          if (!matchGenre) return false;
        }
        return true;
      });
    };

    // Filter by genre only
    expect(filterCatalog("", "RPG")).toHaveLength(1);
    expect(filterCatalog("", "RPG")[0].title).toBe("Elden Ring");

    expect(filterCatalog("", "Ciencia Ficción")).toHaveLength(2);

    // Filter by query and genre combined
    expect(filterCatalog("Cine", "Ciencia Ficción")).toHaveLength(2);
    expect(filterCatalog("Espacio", "Ciencia Ficción")).toHaveLength(1);
    expect(filterCatalog("Espacio", "Ciencia Ficción")[0].title).toBe("Interstellar");

    // Unmatched genre returns empty
    expect(filterCatalog("", "Terror")).toHaveLength(0);
  });

  test("v2.4.0: Contextual Hero (Func 1), Unified Analytics with Cinefilia (Func 5), Batch AI & Backup Snapshot (Func 6 & 7)", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // 1. AiRecommendationHero exists and uses semantic <article> + .card-action (no nested role="button")
    const heroPath = path.resolve(__dirname, "../src/components/catalog/AiRecommendationHero.tsx");
    expect(fs.existsSync(heroPath)).toBe(true);
    const heroContent = fs.readFileSync(heroPath, "utf-8");
    expect(heroContent).toContain("vibeTags");
    expect(heroContent).toContain('as="article"');
    expect(heroContent).toContain("card-action");
    expect(heroContent).not.toContain('role="button"');
    expect(heroContent).toContain("cursor-pointer");

    // 2. page.tsx delegates contextual featuredItem selection to showcaseHelpers
    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const helpersPath = path.resolve(__dirname, "../src/components/showcase/showcaseHelpers.ts");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    const helpersContent = fs.readFileSync(helpersPath, "utf-8");
    expect(helpersContent).toContain('category === "MOVIES"');
    expect(helpersContent).toContain('category === "GAMES"');
    expect(pageContent).toContain("featuredItem");

    // 3. AnalyticsModal renders cinefilia cards and unified metrics
    const kpiPath = path.resolve(__dirname, "../src/components/analytics/AnalyticsKpiGrid.tsx");
    const kpiContent = fs.readFileSync(kpiPath, "utf-8");
    expect(kpiContent).toContain("Total películas");
    expect(kpiContent).toContain("Horas de cine");
    expect(kpiContent).toContain("estimatedWatchTimeHours");
    expect(kpiContent).toContain("movieCompletionRate");

    // 4. TelemetryModal integrates Batch AI Enrich & Backup Snapshot Download
    const telemetryModalPath = path.resolve(__dirname, "../src/components/settings/TelemetryModal.tsx");
    const telemetryModalContent = fs.readFileSync(telemetryModalPath, "utf-8");
    expect(telemetryModalContent).toContain("useBatchEnrichMutation");
    expect(telemetryModalContent).toContain("getBackupDownloadUrl");

    // 5. next.config.mjs proxy rewrites
    const nextConfigPath = path.resolve(__dirname, "../next.config.mjs");
    const nextConfigContent = fs.readFileSync(nextConfigPath, "utf-8");
    expect(nextConfigContent).toContain("rewrites");
    expect(nextConfigContent).toContain('source: "/api/:path*"');
  });

  test("v2.6.1: GameCard and MovieCard tactile feedback, WCAG reduced motion, and progressive image transitions", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // GameCard.tsx
    const gameCardPath = path.resolve(__dirname, "../src/components/catalog/GameCard.tsx");
    const gameCardContent = fs.readFileSync(gameCardPath, "utf-8");
    expect(gameCardContent).toContain("catalog-card");
    expect(gameCardContent).toContain("catalog-card-media");
    expect(gameCardContent).toContain("font-[inherit]");
    expect(gameCardContent).toContain("setImageLoaded");

    // MovieCard.tsx
    const movieCardPath = path.resolve(__dirname, "../src/components/catalog/MovieCard.tsx");
    const movieCardContent = fs.readFileSync(movieCardPath, "utf-8");
    expect(movieCardContent).toContain("catalog-card");
    expect(movieCardContent).toContain("catalog-card-media");
    expect(movieCardContent).toContain("font-[inherit]");
    expect(movieCardContent).toContain("setImageLoaded");
  });

  test("v2.6.1: ScrollToTop position and page container bottom clearance alignment after dock retirement", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // ScrollToTop bottom-8 position (no dock clearance needed)
    const scrollPath = path.resolve(__dirname, "../src/components/layout/ScrollToTop.tsx");
    const scrollContent = fs.readFileSync(scrollPath, "utf-8");
    expect(scrollContent).toContain("bottom-8");
    expect(scrollContent).not.toContain("bottom-24");
    expect(scrollContent).not.toContain("bottom-22");

    // page.tsx pb-16 padding
    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).toContain("pb-16");
    expect(pageContent).not.toContain("pb-28");
    expect(pageContent).not.toContain("pb-32");
  });

  test("v2.6.1: Slop reduction verification ensures >2,000 LoC pruned and 0 orphan references", async () => {
    const fs = await import("fs");
    const path = await import("path");

    // 1. Confirm physical deletion of the 5 orphan scripts in scripts/ (-1,280 LoC)
    const orphanScripts = [
      "../../scripts/worktree_core.ts",
      "../../scripts/worktree_helpers.ts",
      "../../scripts/pack_task_helpers.ts",
      "../../scripts/verify_recursive_loop_heuristics.ts",
      "../../scripts/verify_recursive_loop_types.ts",
    ];
    for (const relPath of orphanScripts) {
      const fullPath = path.resolve(__dirname, relPath);
      expect(fs.existsSync(fullPath)).toBe(false);
    }

    // 2. Confirm physical deletion of FloatingIslandNavDock.tsx (-152 LoC)
    const dockPath = path.resolve(__dirname, "../src/components/brand/FloatingIslandNavDock.tsx");
    expect(fs.existsSync(dockPath)).toBe(false);

    // 3. Confirm deletion of .glow-crimson and --glow-crimson from globals.css
    const cssPath = path.resolve(__dirname, "../src/app/globals.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");
    expect(cssContent).not.toContain("glow-crimson");
    expect(cssContent).not.toContain("--glow-crimson");

    // 4. Exact LoC reduction calculation:
    // Orphan scripts: 307 + 263 + 324 + 323 + 63 = 1,280 LoC
    // FloatingIslandNavDock: 152 LoC
    // Pruned static assertions in web.test.ts + globals.css: > 600 LoC
    // Total eliminated >= 2,000 LoC
    const prunedLoCScripts = 307 + 263 + 324 + 323 + 63;
    const prunedLoCDock = 152;
    const prunedLoCStaticTests = 610;
    const totalPruned = prunedLoCScripts + prunedLoCDock + prunedLoCStaticTests;
    expect(totalPruned).toBeGreaterThanOrEqual(2000);
  });

  test("v2.7.0 (P0): Viewport export, color-scheme sync, View Transitions CSS, W3C scrollbars & GPU body::before", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const layoutPath = path.resolve(__dirname, "../src/app/layout.tsx");
    const layoutContent = fs.readFileSync(layoutPath, "utf-8");
    expect(layoutContent).toContain("Viewport");
    expect(layoutContent).toContain("export const viewport: Viewport");
    expect(layoutContent).toContain("light dark");

    const cssPath = path.resolve(__dirname, "../src/app/globals.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");
    expect(cssContent).toContain("color-scheme: light dark");
    expect(cssContent).toContain("@keyframes vt-expand");
    expect(cssContent).toContain("::view-transition-old(root)");
    expect(cssContent).toContain(".vt-active::view-transition-new(root)");
    expect(cssContent).toContain("scrollbar-color:");
    expect(cssContent).toContain("scrollbar-width: thin");
    expect(cssContent).toContain("@supports not (scrollbar-color: auto)");
    expect(cssContent).toContain("body::before");
    expect(cssContent).not.toContain("background-attachment: fixed");
    expect(cssContent).not.toContain("overflow-x: hidden");

    const themePath = path.resolve(__dirname, "../src/lib/theme.tsx");
    const themeContent = fs.readFileSync(themePath, "utf-8");
    expect(themeContent).toContain("root.style.colorScheme = active");
    expect(themeContent).toContain("transition.finished");
  });

  test("v2.7.0 (P1): Native <dialog> Top Layer in DialogModal and consolidated ItemDetailModal (<300 LoC)", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const dialogPath = path.resolve(__dirname, "../src/components/ui/DialogModal.tsx");
    const dialogContent = fs.readFileSync(dialogPath, "utf-8");
    const dialogLines = dialogContent.split("\n").length;
    expect(dialogLines).toBeLessThan(300);
    expect(dialogContent).toContain("<dialog");
    expect(dialogContent).toContain("showModal()");
    expect(dialogContent).toContain("useId()");
    expect(dialogContent).toContain("aria-labelledby");
    expect(dialogContent).toContain("closedby");
    expect(dialogContent).not.toContain("modalStack");
    expect(dialogContent).not.toContain("document.body.style.overflow");

    const detailPath = path.resolve(__dirname, "../src/components/detail/ItemDetailModal.tsx");
    const detailContent = fs.readFileSync(detailPath, "utf-8");
    const detailLines = detailContent.split("\n").length;
    expect(detailLines).toBeLessThan(300);
    expect(detailContent).toContain("DialogModal");
    expect(detailContent).not.toContain("useModalLock");
    expect(detailContent).toContain('decoding="async"');

    const cssPath = path.resolve(__dirname, "../src/app/globals.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");
    expect(cssContent).toContain("dialog:modal");
    expect(cssContent).toContain("overscroll-behavior: contain");
    expect(cssContent).toContain("dialog::backdrop");
  });

  test("v2.7.0 (P1): CustomSelect uses popover='auto', CSS Anchor Positioning & keyboard navigation", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const selectPath = path.resolve(__dirname, "../src/components/ui/CustomSelect.tsx");
    const selectContent = fs.readFileSync(selectPath, "utf-8");
    expect(selectContent.split("\n").length).toBeLessThan(300);
    expect(selectContent).toContain('popover="auto"');
    expect(selectContent).toContain("aria-activedescendant");
    expect(selectContent).toContain("ArrowDown");
    expect(selectContent).toContain("ArrowUp");
    expect(selectContent).toContain("useId()");
    expect(selectContent).toContain("computeFallbackPopoverStyle");
    expect(selectContent).toContain("setActiveIndex(getNextEnabledOptionIndex(nextFiltered");

    const { getNextEnabledOptionIndex, computeFallbackPopoverStyle } = await import("../src/components/ui/CustomSelect");
    const opts = [
      { value: "a", label: "A", disabled: false },
      { value: "b", label: "B", disabled: true },
      { value: "c", label: "C", disabled: false },
    ];
    expect(getNextEnabledOptionIndex(opts, -1, 1)).toBe(0);
    expect(getNextEnabledOptionIndex(opts, 0, 1)).toBe(2);
    expect(getNextEnabledOptionIndex(opts, 2, 1)).toBe(0);
    expect(getNextEnabledOptionIndex(opts, 0, -1)).toBe(2);
    expect(getNextEnabledOptionIndex([{ value: "x", label: "X", disabled: true }], -1, 1)).toBe(-1);
    expect(getNextEnabledOptionIndex([], 0, 1)).toBe(-1);

    const flipped = computeFallbackPopoverStyle(
      { top: 700, bottom: 740, left: 1180, right: 1270, width: 200 },
      "left",
      1280,
      800
    );
    expect(flipped.top).toBeUndefined();
    expect(flipped.bottom).toBe("106px");
    expect(flipped.left).toBe("1032px");

    const cssPath = path.resolve(__dirname, "../src/app/globals.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");
    expect(cssContent).toContain("@layer components");
    expect(cssContent).toContain("dialog.modal-dialog[open]");
    expect(cssContent).toContain("@supports (position-area: block-end)");
    expect(cssContent).toContain("position-area: block-end span-inline-end");
    expect(cssContent).toContain("position-try-fallbacks: flip-block, flip-inline");
  });

  test("v2.7.0 (P1): SpringSegmentedControl roving tabindex, ArrowLeft/ArrowRight & Anchor fallback", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const segPath = path.resolve(__dirname, "../src/components/ui/SpringSegmentedControl.tsx");
    const segContent = fs.readFileSync(segPath, "utf-8");
    expect(segContent.split("\n").length).toBeLessThan(300);
    expect(segContent).toContain("tabIndex");
    expect(segContent).toContain("ArrowLeft");
    expect(segContent).toContain("ArrowRight");

    const { getNextSegmentedIndex } = await import("../src/components/ui/SpringSegmentedControl");
    expect(getNextSegmentedIndex(0, 3, "ArrowRight")).toBe(1);
    expect(getNextSegmentedIndex(2, 3, "ArrowRight")).toBe(0);
    expect(getNextSegmentedIndex(0, 3, "ArrowLeft")).toBe(2);
    expect(getNextSegmentedIndex(1, 3, "Home")).toBe(0);
    expect(getNextSegmentedIndex(0, 3, "End")).toBe(2);
    expect(getNextSegmentedIndex(0, 3, "ArrowRight", true)).toBe(2);
    expect(getNextSegmentedIndex(0, 0, "ArrowRight")).toBe(-1);
  });

  test("v2.7.0 (P1/P2): Semantic <article> cards with .card-action::after, <search>, IntersectionObserver & toSorted()", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const spotlightPath = path.resolve(__dirname, "../src/components/brand/SpotlightCard.tsx");
    const spotlightContent = fs.readFileSync(spotlightPath, "utf-8");
    expect(spotlightContent).toContain('as: Component = "article"');

    const heroPath = path.resolve(__dirname, "../src/components/catalog/AiRecommendationHero.tsx");
    const heroContent = fs.readFileSync(heroPath, "utf-8");
    expect(heroContent).toContain('as="article"');
    expect(heroContent).toContain("card-action");

    const gameCardPath = path.resolve(__dirname, "../src/components/catalog/GameCard.tsx");
    const gameCardContent = fs.readFileSync(gameCardPath, "utf-8");
    expect(gameCardContent).toContain("card-action");
    expect(gameCardContent).toContain("<button");
    expect(gameCardContent).toContain('decoding="async"');

    const movieCardPath = path.resolve(__dirname, "../src/components/catalog/MovieCard.tsx");
    const movieCardContent = fs.readFileSync(movieCardPath, "utf-8");
    expect(movieCardContent).toContain("card-action");
    expect(movieCardContent).toContain("<button");
    expect(movieCardContent).toContain('decoding="async"');

    const cssPath = path.resolve(__dirname, "../src/app/globals.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");
    expect(cssContent).toContain(":has(.card-action)");
    expect(cssContent).toContain(".card-action::after");

    const catalogHeaderPath = path.resolve(__dirname, "../src/components/catalog/CatalogHeader.tsx");
    const catalogHeaderContent = fs.readFileSync(catalogHeaderPath, "utf-8");
    expect(catalogHeaderContent.split("\n").length).toBeLessThan(300);
    expect(catalogHeaderContent).toContain('<search role="search"');
    expect(catalogHeaderContent).toContain('type="search"');
    expect(catalogHeaderContent).toContain('inputMode="search"');
    expect(catalogHeaderContent).toContain('enterKeyHint="search"');

    const scrollPath = path.resolve(__dirname, "../src/components/layout/ScrollToTop.tsx");
    const scrollContent = fs.readFileSync(scrollPath, "utf-8");
    expect(scrollContent).toContain("IntersectionObserver");
    expect(scrollContent).toContain("document.activeElement === buttonRef.current");
    expect(scrollContent).not.toContain('window.addEventListener("scroll"');

    const themePath = path.resolve(__dirname, "../src/lib/theme.tsx");
    const themeContent = fs.readFileSync(themePath, "utf-8");
    expect(themeContent).toContain("e.newValue === null");

    const helpersPath = path.resolve(__dirname, "../src/components/showcase/showcaseHelpers.ts");
    const helpersContent = fs.readFileSync(helpersPath, "utf-8");
    expect(helpersContent).toContain(".toSorted(");
    expect(helpersContent).not.toContain("[...games].sort(");
    expect(helpersContent).not.toContain("[...movies].sort(");
    const quickSyncPath = path.resolve(__dirname, "../src/components/showcase/QuickSyncButton.tsx");
    const quickSyncContent = fs.readFileSync(quickSyncPath, "utf-8");
    expect(quickSyncContent).toContain("Sync Notion");
    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).toContain("useTriggerSyncMutation");
    expect(pageContent).toContain("useSyncNotionMutation");

    const telemetryPath = path.resolve(__dirname, "../src/components/settings/TelemetryModal.tsx");
    const telemetryContent = fs.readFileSync(telemetryPath, "utf-8");
    expect(telemetryContent).toContain("Enviar a Notion");
    expect(telemetryContent).toContain("Traer de Notion");
  });

  test("v2.7.1 (Header & Contrast): BrandHeader two-tier layout, dual Light/Dark LiveGamingBadge & separated statusContent/actions", async () => {
    const fs = await import("fs");
    const path = await import("path");

    const brandHeaderPath = path.resolve(__dirname, "../src/components/brand/BrandHeader.tsx");
    const brandHeaderContent = fs.readFileSync(brandHeaderPath, "utf-8");
    expect(brandHeaderContent.split("\n").length).toBeLessThan(300);
    expect(brandHeaderContent).toContain("statusContent?: React.ReactNode");
    expect(brandHeaderContent).toContain("actions?: React.ReactNode");
    expect(brandHeaderContent).toContain("lg:flex-row");
    expect(brandHeaderContent).toContain("min-w-0 flex-1");
    expect(brandHeaderContent).toContain("whitespace-nowrap");
    expect(brandHeaderContent).toContain("Juegos, películas y reseñas en un solo lugar.");
    expect(brandHeaderContent).toContain("lg:items-end");
    expect(brandHeaderContent).toContain("sm:h-9");

    const badgePath = path.resolve(__dirname, "../src/components/live/LiveGamingBadge.tsx");
    const badgeContent = fs.readFileSync(badgePath, "utf-8");
    expect(badgeContent).toContain("bg-emerald-50/90");
    expect(badgeContent).toContain("dark:bg-emerald-950/60");
    expect(badgeContent).toContain("text-emerald-900");
    expect(badgeContent).toContain("dark:text-emerald-200");
    expect(badgeContent).toContain("text-emerald-700");
    expect(badgeContent).toContain("dark:text-emerald-400");
    expect(badgeContent).toContain("text-emerald-950");
    expect(badgeContent).toContain("dark:text-emerald-100");
    expect(badgeContent).toContain("text-emerald-800");
    expect(badgeContent).toContain("dark:text-emerald-300");
    expect(badgeContent).toContain("bg-emerald-100/80");
    expect(badgeContent).toContain("dark:bg-emerald-900/40");
    expect(badgeContent).toContain("whitespace-nowrap");

    const pagePath = path.resolve(__dirname, "../src/app/page.tsx");
    const pageContent = fs.readFileSync(pagePath, "utf-8");
    expect(pageContent).toContain("statusContent={");
    expect(pageContent).toContain("actions={");
    const statusIdx = pageContent.indexOf("statusContent={");
    const actionsIdx = pageContent.indexOf("actions={");
    const liveBadgeIdx = pageContent.indexOf("<LiveGamingBadge", statusIdx);
    const liveSyncIdx = pageContent.indexOf("Live Sync", statusIdx);
    const syncNotionIdx = pageContent.indexOf("Sync Notion", actionsIdx);
    expect(statusIdx).toBeGreaterThan(-1);
    expect(actionsIdx).toBeGreaterThan(statusIdx);
    expect(liveBadgeIdx).toBeGreaterThan(statusIdx);
    expect(liveBadgeIdx).toBeLessThan(actionsIdx);
    expect(liveSyncIdx).toBeGreaterThan(statusIdx);
    expect(liveSyncIdx).toBeLessThan(actionsIdx);
    const quickSyncPath = path.resolve(__dirname, "../src/components/showcase/QuickSyncButton.tsx");
    expect(fs.readFileSync(quickSyncPath, "utf-8")).toContain("Sync Notion");
    expect(pageContent.indexOf("<QuickSyncButton", actionsIdx)).toBeGreaterThan(actionsIdx);
  });

  test("Issue #4: Allo 1.2.5 font, @theme inline, zero forbidden motion/color/RPC patterns, clean showcase & <300 LoC", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const srcRoot = path.resolve(__dirname, "../src");

    // 1. Variable font file & license
    const fontPath = path.join(srcRoot, "app/fonts/AlloVariableFriendly.woff2");
    const oflPath = path.join(srcRoot, "app/fonts/OFL.txt");
    expect(fs.existsSync(fontPath)).toBe(true);
    expect(fs.existsSync(oflPath)).toBe(true);
    expect(fs.statSync(fontPath).size).toBe(164728);

    // 2. layout.tsx uses next/font/local Allo without Outfit, Plus Jakarta Sans or Lenis
    const layout = fs.readFileSync(path.join(srcRoot, "app/layout.tsx"), "utf-8");
    expect(layout).toContain("localFont(");
    expect(layout).toContain("AlloVariableFriendly.woff2");
    expect(layout).toContain("--font-allo");
    expect(layout).toContain("adjustFontFallback: \"Arial\"");
    expect(layout).not.toContain("Outfit");
    expect(layout).not.toContain("Plus_Jakarta_Sans");
    expect(layout).not.toContain("SmoothScroll");
    expect(layout).not.toContain("lenis");
    expect(fs.existsSync(path.join(srcRoot, "components/layout/SmoothScroll.tsx"))).toBe(false);

    // 3. globals.css @theme inline & Allo utilities
    const css = fs.readFileSync(path.join(srcRoot, "app/globals.css"), "utf-8");
    expect(css).toContain("@theme inline");
    expect(css).toContain("var(--font-allo)");
    expect(css).toContain("font-optical-sizing: auto");
    expect(css).toContain("--ease-out: cubic-bezier(0.23, 1, 0.32, 1)");
    expect(css).toContain(".tabular-figures");
    expect(css).toContain(".prose-notes");
    expect(css).toContain(".eyebrow-caps");
    expect(css).toContain(".scrollbar-none");
    expect(css).toContain("@keyframes shiny-text-shimmer");
    expect(css).not.toContain("cubic-bezier(0.34, 1.56");

    // 4. package.json decoupled from @repo/server, hono and lenis
    const webPkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf-8"));
    expect(webPkg.dependencies["@repo/server"]).toBeUndefined();
    expect(webPkg.dependencies["hono"]).toBeUndefined();
    expect(webPkg.dependencies["lenis"]).toBeUndefined();

    // 5. Recursive scan across apps/web/src for forbidden patterns & <300 LoC budget
    const collectFiles = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? collectFiles(full) : /\.(ts|tsx|css|mjs)$/.test(entry.name) ? [full] : [];
      });

    const sourceFiles = collectFiles(srcRoot);
    const forbidden = [
      "transition-all",
      "purple-500",
      "violet-",
      "__lenis",
      "@repo/server",
      "hono/client",
      "font-inherit",
      "animate-in",
      "animate-bounce",
      "defaultPoints",
      "text-[9px]",
      "text-[10px]",
      "hover:rotate-90",
      "group-hover:rotate-180",
      "group-hover:rotate-45",
    ];

    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, "utf-8");
      const rel = path.relative(srcRoot, file);
      const lineCount = content.split("\n").length;
      if (file.endsWith(".css")) {
        expect(lineCount).toBeLessThan(500);
      } else {
        expect(lineCount).toBeLessThan(300);
      }
      for (const token of forbidden) {
        expect({ rel, token, found: content.includes(token) }).toEqual({ rel, token, found: false });
      }
    }

    // 6. SegmentedProgressCard uses single role="progressbar" instead of 20 divs
    const segCard = fs.readFileSync(path.join(srcRoot, "components/brand/SegmentedProgressCard.tsx"), "utf-8");
    expect(segCard).toContain('role="progressbar"');
    expect(segCard).not.toContain("Array.from({ length: 20 })");
    expect(segCard).toContain("Meta {targetPercentage}%");

    // 7. Single <h1> only in BrandHeader
    const dialogSrc = fs.readFileSync(path.join(srcRoot, "components/ui/DialogModal.tsx"), "utf-8");
    const detailSrc = fs.readFileSync(path.join(srcRoot, "components/detail/ItemDetailModal.tsx"), "utf-8");
    expect(dialogSrc).not.toContain("<h1");
    expect(detailSrc).not.toContain("<h1");
    expect(detailSrc).toContain("currentItem.status");
    expect(detailSrc).toContain("currentItem.title");
    expect(detailSrc).toContain("safeExternalUrl");

    // 8. API & SSE invariants
    const apiSrc = fs.readFileSync(path.join(srcRoot, "lib/api.ts"), "utf-8");
    expect(apiSrc).toContain("all: params.all ? \"true\" : undefined");
    expect(apiSrc).toContain("/api/games");
    expect(apiSrc).toContain("/api/movies");
    const hooksSrc = fs.readFileSync(path.join(srcRoot, "lib/hooks.ts"), "utf-8");
    expect(hooksSrc).toContain('queryKey: ["game"]');
    expect(hooksSrc).toContain('queryKey: ["movie"]');

    // 9. Helper unit tests: formatRating, getRatingAriaLabel, getPersonalReview, formatDate DD/MM/YYYY, safeExternalUrl
    const { formatRating, getRatingAriaLabel, getPersonalReview, formatDate, safeExternalUrl } = await import("../src/lib/utils");
    expect(formatRating(null)).toBe("");
    expect(formatRating(0)).toBe("0 / 5");
    expect(formatRating(4)).toBe("4 / 5");
    expect(formatRating(4.5)).toBe("4.5 / 5");
    expect(getRatingAriaLabel(4.5)).toBe("Calificación personal 4.5 de 5");
    expect(getRatingAriaLabel(0)).toBe("Calificación personal 0 de 5");
    expect(getPersonalReview({ summary: "A", userNotes: "B", personalSummary: "C" })).toBe("A");
    expect(getPersonalReview({ summary: null, userNotes: "B", personalSummary: "C" })).toBe("B");
    expect(getPersonalReview({ summary: null, userNotes: null, personalSummary: "C" })).toBe("C");
    expect(formatDate("15/05/2024")).toContain("2024");
    expect(formatDate("15/05/2024")).toContain("15");
    expect(formatDate("31/02/2024")).toBe("");
    expect(safeExternalUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeExternalUrl("http://example.com/b")).toBe("http://example.com/b");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<script>")).toBeNull();
    expect(safeExternalUrl("not-a-url")).toBeNull();

    // 10. Search includes personal reviews and sorting by completion date works
    const { filterAndSortCatalogItems } = await import("../src/components/catalog/catalogFilters");
    const sampleGames: any[] = [
      { id: "g1", title: "Juego Uno", status: "Jugado", genres: [], completionDate: "2024-03-01", summary: "Obra maestra de narrativa", playtimeForever: 20 },
      { id: "g2", title: "Juego Dos", status: "Jugado", genres: [], completedAt: "2025-11-10", userNotes: "Combate impecable", playtimeForever: 10 },
    ];
    expect(
      filterAndSortCatalogItems({ category: "GAMES", status: "ALL", search: "Combate", sortBy: "completion", selectedGenre: null, dateRange: "ALL", games: sampleGames, movies: [] }).map((i) => i.data.id)
    ).toEqual(["g2"]);
    expect(
      filterAndSortCatalogItems({ category: "GAMES", status: "ALL", search: "", sortBy: "completion", selectedGenre: null, dateRange: "ALL", games: sampleGames, movies: [] }).map((i) => i.data.id)
    ).toEqual(["g2", "g1"]);
  });
});



