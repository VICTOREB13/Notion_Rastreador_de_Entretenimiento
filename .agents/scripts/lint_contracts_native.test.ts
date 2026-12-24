import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lintContracts, parseCliArgs } from "./lint_contracts";

describe("SDD Contract Guard (Go & Rust Native Extractors)", () => {
  let rootDir = "";

  beforeAll(() => {
    rootDir = mkdtempSync(join(tmpdir(), "lint-contracts-native-"));
  });

  afterAll(() => {
    if (rootDir && existsSync(rootDir)) {
      rmSync(rootDir, { recursive: true, force: true });
    }
  });

  test("1. Detects Go routes across net/http (with and without verb) and Laravel Go / Chi", () => {
    const goWs = join(rootDir, "go-proj");
    mkdirSync(join(goWs, "cmd", "api"), { recursive: true });
    mkdirSync(join(goWs, "internal", "users"), { recursive: true });

    const specPath = join(goWs, "api_spec.md");
    writeFileSync(
      specPath,
      [
        "## Endpoints",
        "- **GET /api/health**",
        "- **POST /api/users**",
        "- **GET /api/users/{id}**",
        "- **DELETE /api/users/{id}**",
      ].join("\n"),
      "utf-8",
    );

    writeFileSync(
      join(goWs, "cmd", "api", "main.go"),
      [
        "package main",
        "func register(mux *http.ServeMux) {",
        '  mux.HandleFunc("/api/health", healthHandler)',
        '  mux.HandleFunc("POST /api/users", createUser)',
        "}",
      ].join("\n"),
      "utf-8",
    );

    writeFileSync(
      join(goWs, "internal", "users", "routes.go"),
      [
        "package users",
        "func Register(r Router) {",
        '  r.Get("/api/users/{id}", getUser)',
        '  r.Delete("/api/users/:id", deleteUser)',
        "}",
      ].join("\n"),
      "utf-8",
    );

    const res = lintContracts({
      specFile: specPath,
      srcDirs: [join(goWs, "cmd"), join(goWs, "internal")],
    });
    expect(res.stackDetected).toBe("go");
    expect(res.valid).toBe(true);
    expect(res.missing).toEqual([]);
    expect(res.orphans).toEqual([]);
    expect(res.contracts).toEqual([
      "GET /api/health",
      "POST /api/users",
      "GET /api/users/{param}",
      "DELETE /api/users/{param}",
    ]);
  });

  test("2. Detects missing and orphan Go routes accurately", () => {
    const goDriftWs = join(rootDir, "go-drift");
    mkdirSync(join(goDriftWs, "internal"), { recursive: true });

    const specPath = join(goDriftWs, "api_spec.md");
    writeFileSync(specPath, "- **GET /api/items**\n- **POST /api/items**\n", "utf-8");
    writeFileSync(
      join(goDriftWs, "internal", "items.go"),
      'func initRoutes(r *Router) {\n  r.Get("/api/items", list)\n  r.Patch("/api/items/{id}", patch)\n}\n',
      "utf-8",
    );

    const res = lintContracts({ specFile: specPath, srcDirs: [join(goDriftWs, "internal")] });
    expect(res.stackDetected).toBe("go");
    expect(res.valid).toBe(false);
    expect(res.missing).toEqual(["POST /api/items"]);
    expect(res.orphans).toEqual(["PATCH /api/items/{param}"]);
  });

  test("3. Detects Rust routes (Axum chained/multiline, attribute macros, Route::) without false positives", () => {
    const rustWs = join(rootDir, "rust-proj");
    mkdirSync(join(rustWs, "src", "features", "jobs"), { recursive: true });

    const specPath = join(rustWs, "api_spec.md");
    writeFileSync(
      specPath,
      [
        "- **GET /api/jobs**",
        "- **POST /api/jobs**",
        "- **DELETE /api/jobs/{id}**",
        "- **GET /api/health**",
        "- **POST /api/webhooks**",
      ].join("\n"),
      "utf-8",
    );

    writeFileSync(
      join(rustWs, "src", "features", "jobs", "routes.rs"),
      [
        "use axum::{Router, routing::get};",
        "pub fn router() -> Router {",
        "  Router::new()",
        '    .route("/api/jobs", get(list_jobs).post(create_job))',
        "    .route(",
        '      "/api/jobs/:id",',
        "      routing::delete(delete_job),",
        "    )",
        "}",
        '#[get("/api/health")]',
        "async fn health() {}",
        "fn register_laravel() {",
        '  Route::post("/api/webhooks", handle_hook);',
        '  let val = map.get("clave_no_ruta");',
        "}",
      ].join("\n"),
      "utf-8",
    );

    const res = lintContracts({ specFile: specPath, srcDirs: [join(rustWs, "src")] });
    expect(res.stackDetected).toBe("rust");
    expect(res.valid).toBe(true);
    expect(res.missing).toEqual([]);
    expect(res.orphans).toEqual([]);
    expect(res.codeEndpoints).not.toContain("GET /clave_no_ruta");
  });

  test("4. Reports missing and orphan Rust routes accurately and parses CLI --stack go|rust", () => {
    const rustDriftWs = join(rootDir, "rust-drift");
    mkdirSync(join(rustDriftWs, "src"), { recursive: true });

    const specPath = join(rustDriftWs, "api_spec.md");
    writeFileSync(specPath, "- **GET /api/tasks**\n- **PUT /api/tasks/{id}**\n", "utf-8");
    writeFileSync(
      join(rustDriftWs, "src", "main.rs"),
      'fn app() -> Router { Router::new().route("/api/tasks", get(list)).route("/api/secret", post(secret)) }\n',
      "utf-8",
    );

    const res = lintContracts({ specFile: specPath, srcDirs: [join(rustDriftWs, "src")] });
    expect(res.stackDetected).toBe("rust");
    expect(res.valid).toBe(false);
    expect(res.missing).toEqual(["PUT /api/tasks/{param}"]);
    expect(res.orphans).toEqual(["POST /api/secret"]);

    expect(parseCliArgs(["--stack", "go"]).stack).toBe("go");
    expect(parseCliArgs(["--stack", "rust"]).stack).toBe("rust");
  });
});
