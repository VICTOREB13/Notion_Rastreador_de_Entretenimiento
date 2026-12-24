import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  extractEndpointsFromFlutter,
  extractEndpointsFromLaravel,
  extractEndpointsFromNode,
  extractEndpointsFromPython,
  findSourceFiles,
  lintContracts,
  matchContractLine,
  parseCliArgs,
  parseSpecContracts,
} from "./lint_contracts";

const LINT_SCRIPT = join(import.meta.dir, "lint_contracts.ts");

function writeTree(root: string, files: Record<string, string>): void {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, "utf-8");
  }
}

describe("lint_contracts.ts regressions", () => {
  let root = "";

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "lint-contracts-reg-"));
  });

  afterAll(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it("routes polyglot Go + React files by extension when stack is auto", () => {
    const ws = join(root, "polyglot");
    writeTree(ws, {
      "artifacts/architecture/api_spec.md": "- **GET /api/go-health**\n- **GET /api/react-users**\n",
      "cmd/api/main.go": 'package main\nfunc routes(r *Router) {\n  r.Get("/api/go-health", health)\n}\n',
      "src/routes/users.ts": 'app.get("/api/react-users", (c) => c.json({}));\n',
    });
    const res = lintContracts({ cwd: ws });
    expect(res.valid).toBe(true);
    expect(res.codeEndpoints).toContain("GET /api/go-health");
    expect(res.codeEndpoints).toContain("GET /api/react-users");

    const explicitGo = lintContracts({ cwd: ws, stack: "go" });
    expect(explicitGo.codeEndpoints).toEqual(["GET /api/go-health"]);
    expect(explicitGo.valid).toBe(false);
  });

  it("skips test files when scanning routes", () => {
    const ws = join(root, "skip-tests");
    writeTree(ws, {
      "artifacts/architecture/api_spec.md": "- **GET /api/real**\n",
      "src/users.ts": 'app.get("/api/real", h);\n',
      "src/users.test.ts": 'app.get("/api/leak-ts", h);\n',
      "src/users.spec.js": 'app.get("/api/leak-spec", h);\n',
      "cmd/users_test.go": 'package cmd\nfunc t() { r.Get("/api/leak-go", h) }\n',
      "lib/users_test.dart": 'void t() { dio.get("/api/leak-dart"); }\n',
      "app/test_users.py": '@app.get("/api/leak-py")\n',
    });
    const res = lintContracts({ cwd: ws });
    expect(res.valid).toBe(true);
    expect(res.codeEndpoints).toEqual(["GET /api/real"]);
    const files = findSourceFiles([ws], [".ts", ".js", ".go", ".dart", ".py"]);
    expect(files.map((f) => f.replace(/\\/g, "/").split("/").pop())).toEqual(["users.ts"]);
  });

  it("filters slice routes with segment boundaries and reports codeEndpoints in --slice --json", () => {
    const ws = join(root, "slice-segments");
    writeTree(ws, {
      "artifacts/architecture/api_spec.md": "- **GET /api/users**\n- **GET /api/resources**\n",
      "src/features/users/users.route.ts": 'app.get("/api/users", h);\n',
      "src/features/resources/resources.route.ts": 'app.get("/api/resources", h);\n',
    });
    const users = lintContracts({ cwd: ws, slice: "users" });
    expect(users.valid).toBe(true);
    expect(users.codeEndpoints).toEqual(["GET /api/users"]);

    const user = lintContracts({ cwd: ws, slice: "user" });
    expect(user.codeEndpoints).toEqual([]);

    const proc = Bun.spawnSync(["bun", LINT_SCRIPT, "--slice", "users", "--json"], {
      cwd: ws,
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(proc.exitCode).toBe(0);
    const parsed = JSON.parse(proc.stdout.toString());
    expect(parsed.codeEndpoints).toEqual(["GET /api/users"]);
    expect(parsed.valid).toBe(true);
  });

  it("only accepts allowEmpty when the spec is empty or allowMissing is set", () => {
    const ws = join(root, "allow-empty");
    writeTree(ws, {
      "artifacts/architecture/api_spec.md": "- **GET /api/missing**\n",
      "README.md": "no source dirs",
    });
    const strict = lintContracts({ cwd: ws, allowEmpty: true });
    expect(strict.valid).toBe(false);
    expect(strict.missing).toEqual(["GET /api/missing"]);

    const permissive = lintContracts({ cwd: ws, allowEmpty: true, allowMissing: true });
    expect(permissive.valid).toBe(true);

    const emptySpecWs = join(root, "empty-spec");
    writeTree(emptySpecWs, { "artifacts/architecture/api_spec.md": "# API\n" });
    expect(lintContracts({ cwd: emptySpecWs, allowEmpty: true }).valid).toBe(true);
  });

  it("validates CLI flags for stack, spec, src, and slice values", () => {
    expect(parseCliArgs(["--stack", "auto"]).stack).toBe("auto");
    expect(() => parseCliArgs(["--stack", "bogus"])).toThrow("Unknown --stack");
    expect(() => parseCliArgs(["--src"])).toThrow("Missing value for --src");
    expect(() => parseCliArgs(["--spec"])).toThrow("Missing value for --spec");
    expect(() => parseCliArgs(["--slice"])).toThrow("Missing value for --slice");
    expect(() => parseCliArgs(["--slice", "--json"])).toThrow("Missing value for --slice");
    expect(() => parseCliArgs(["--unknown"])).toThrow("Unknown option");

    for (const args of [["--stack", "bogus"], ["--src"], ["--spec"], ["--slice"]]) {
      const proc = Bun.spawnSync(["bun", LINT_SCRIPT, ...args], {
        cwd: root,
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(proc.exitCode).toBe(1);
    }
  });

  it("extracts Node routes from Express, Hono generics, Next.js exports, and ignores non-routes", () => {
    const express = extractEndpointsFromNode(
      "src/app.ts",
      `app.get("port", handler);\nconst s = "app.get('/api/in-string', h)";\n// app.get("/api/commented", h)\napp.get("/api/users", h);\n`,
    );
    expect(express.map((e) => e.canonical)).toEqual(["GET /api/users"]);

    const hono = extractEndpointsFromNode(
      "src/hono.ts",
      `new Hono<{ Variables: { user: string } }>().get("/api/items", (c) => {\n  const nested = other.post("/api/nested-not-route", h);\n  return c.json({ ok: true });\n}).post("/api/items", createItem);\n`,
    );
    expect(hono.map((e) => e.canonical)).toEqual(["GET /api/items", "POST /api/items"]);

    const next = extractEndpointsFromNode(
      "src/app/api/(v1)/users/route.ts",
      `export async function GET() {}\nexport const POST = async () => {};\nexport { PUT as PATCH };\n`,
    );
    expect(next.map((e) => e.canonical).sort()).toEqual(["GET /api/users", "PATCH /api/users", "POST /api/users"]);
  });

  it("extracts Laravel PATCH, FastAPI Depends with prefixes, and Flutter interpolated params", () => {
    const laravel = extractEndpointsFromLaravel(
      "routes/api.php",
      `Route::apiResource("photos", PhotoController::class);\nRoute::patch("/photos/{photo}", [PhotoController::class, "update"]);\n`,
    );
    const laravelPaths = laravel.map((e) => e.canonical);
    expect(laravelPaths).toContain("GET /api/photos");
    expect(laravelPaths).toContain("POST /api/photos");
    expect(laravelPaths).toContain("PATCH /api/photos/{param}");
    expect(laravelPaths).toContain("DELETE /api/photos/{param}");

    const python = extractEndpointsFromPython(
      "app/main.py",
      `router = APIRouter(prefix="/api/v1")\n@router.get("", list_items)\n@router.get("/items/{item_id}")\nasync def get_item(item_id: int, user=Depends(get_current_user)): ...\n`,
    );
    expect(python.map((e) => e.canonical)).toEqual(["GET /api/v1", "GET /api/v1/items/{param}"]);

    const flutter = extractEndpointsFromFlutter(
      "lib/api.dart",
      'await dio.get("/api/users/${id}/posts");\nawait client.delete("/api/items/$itemId");\n',
    );
    expect(flutter.map((e) => e.canonical)).toEqual(["GET /api/users/{param}/posts", "DELETE /api/items/{param}"]);
  });

  it("parses spec backticks, HTML comment endings, and fenced blocks in contract_spec.ts", () => {
    const ws = join(root, "spec-fences");
    writeTree(ws, {
      "artifacts/architecture/api_spec.md": [
        "## Endpoints",
        "- `GET /api/backtick`",
        "<!-- @spec-contract PUT /api/html -->",
        "```md",
        "- **GET /api/fenced**",
        "```js",
        "- **GET /api/inner-not-closing**",
        "```",
        "- **GET /api/after-fence**",
        "~~~",
        "- **DELETE /api/tilde-fenced**",
        "~~~",
        "- **GET /api/after-tilde**",
        "| POST | /api/table |",
      ].join("\n"),
    });
    expect(matchContractLine("<!-- @spec-contract GET /api/resource-->")).toEqual({
      method: "GET",
      rawPath: "/api/resource",
    });
    const contracts = parseSpecContracts(join(ws, "artifacts/architecture/api_spec.md")).map((e) => e.canonical);
    expect(contracts).toEqual([
      "GET /api/backtick",
      "PUT /api/html",
      "GET /api/after-fence",
      "GET /api/after-tilde",
      "POST /api/table",
    ]);
  });

  it("only auto-scans sibling api/ files for default api_spec.md and supports slice by file segment", () => {
    const ws = join(root, "spec-sibling");
    writeTree(ws, {
      "artifacts/architecture/api_spec.md": "## Endpoints\n- **GET /api/root**\n",
      "artifacts/architecture/custom_spec.md": "## Endpoints\n- **GET /api/custom**\n",
      "artifacts/architecture/api/auth.md": "## Endpoints\n- **GET /api/me**\n",
    });
    const defaultSpec = join(ws, "artifacts/architecture/api_spec.md");
    expect(parseSpecContracts(defaultSpec).map((e) => e.canonical)).toEqual(["GET /api/root", "GET /api/me"]);

    const customSpec = join(ws, "artifacts/architecture/custom_spec.md");
    expect(parseSpecContracts(customSpec).map((e) => e.canonical)).toEqual(["GET /api/custom"]);

    const explicitAuth = join(ws, "artifacts/architecture/api/auth.md");
    expect(parseSpecContracts(explicitAuth).map((e) => e.canonical)).toEqual(["GET /api/me"]);

    expect(parseSpecContracts(defaultSpec, "auth").map((e) => e.canonical)).toEqual(["GET /api/me"]);
    expect(parseSpecContracts(defaultSpec, "other")).toEqual([]);
  });

  it("prefixes cross-file Hono .basePath().route() mounts without affecting earlier routes", () => {
    const ws = mkdtempSync(join(tmpdir(), "lint-contracts-hono-mount-"));
    try {
      writeTree(ws, {
        "artifacts/architecture/api_spec.md": [
          "## Endpoints",
          "- **GET /healthz**",
          "- **GET /api/games**",
          "- **POST /api/games/sync**",
          "- **GET /api/games/:id**",
        ].join("\n"),
        "packages/server/src/controllers/games.controller.ts": [
          'import { Hono } from "hono";',
          "export const gamesController = new Hono()",
          '  .get("/", (c) => c.json([]))',
          '  .post("/sync", (c) => c.json({ ok: true }))',
          '  .get("/:id", (c) => c.json({ id: c.req.param("id") }));',
        ].join("\n"),
        "packages/server/src/app.ts": [
          'import { Hono } from "hono";',
          'import { gamesController } from "./controllers/games.controller";',
          "export const app = new Hono()",
          '  .get("/healthz", (c) => c.json({ status: "ok" }))',
          '  .basePath("/api")',
          '  .route("/games", gamesController);',
        ].join("\n"),
      });

      const res = lintContracts({ cwd: ws });
      expect(res.valid).toBe(true);
      expect(res.missing).toEqual([]);
      expect(res.orphans).toEqual([]);
      expect(res.codeEndpoints.sort()).toEqual([
        "GET /api/games",
        "GET /api/games/{param}",
        "GET /healthz",
        "POST /api/games/sync",
      ]);
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  });
});
