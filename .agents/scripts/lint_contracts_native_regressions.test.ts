import { describe, expect, it } from "bun:test";
import { extractEndpointsFromGo, extractEndpointsFromRust } from "./contract_extractors_native";

describe("contract_extractors_native.ts regressions", () => {
  it("handles Go groups, Chi Route blocks, HandleFunc verbs, and ignores non-routes", () => {
    const go = extractEndpointsFromGo(
      "internal/server.go",
      [
        "package server",
        "func register(r *chi.Mux) {",
        '  r.Get("key", h)',
        '  r.Get("/api/health", health)',
        '  api := r.Group("/api")',
        '  api.Get("/users", listUsers)',
        '  api.Post("/users", createUser)',
        '  r.Route("/admin", func(r chi.Router) {',
        '    r.Get("/stats", stats)',
        "    r.Patch(`/settings`, patchSettings)",
        "  })",
        '  r.HandleFunc("POST /api/books", createBook)',
        '  r.HandleFunc("/api/ping", ping)',
        '  // r.HandleFunc("GET /api/commented", h)',
        '  // r.Get("/api/commented-get", h)',
        '  const s = "r.Get(\\"/api/in-string\\", h)"',
        "}",
      ].join("\n"),
    );
    expect(go.map((e) => e.canonical)).toEqual([
      "GET /api/health",
      "GET /api/users",
      "POST /api/users",
      "GET /admin/stats",
      "PATCH /admin/settings",
      "POST /api/books",
      "GET /api/ping",
    ]);
  });

  it("handles Rust Axum chains, actix macros, char literals, and raw/comment/string guards", () => {
    const rust = extractEndpointsFromRust(
      "src/features/editor/router.rs",
      [
        "pub fn router() -> Router {",
        "  Router::new()",
        '    .route("/api/editor", get(open_editor).post(save_editor))',
        "    .route(\"/api/char\", get(handler('(')))",
        '    .route("/api/raw", get(h).layer(raw(r#"post("/api/raw-fake")"#)))',
        "}",
        "let c = '(';",
        'let other = map.get("/api/keys", value);',
        'let client = http.get("/api/client");',
        '// .route("/api/commented", get(h))',
        '// map.get("/api/commented-map", value);',
        'let s = "client.get(\\"/api/not-route\\")";',
        '#[actix_web::get("/api/actix")]',
        "async fn index() {}",
        '#[get("/api/health")]',
        "async fn health() {}",
      ].join("\n"),
    );
    const canonical = rust.map((e) => e.canonical);
    expect(canonical).toContain("GET /api/editor");
    expect(canonical).toContain("POST /api/editor");
    expect(canonical).toContain("GET /api/char");
    expect(canonical).toContain("GET /api/raw");
    expect(canonical).toContain("GET /api/actix");
    expect(canonical).toContain("GET /api/health");
    for (const forbidden of [
      "GET /api/keys",
      "POST /api/raw-fake",
      "GET /api/client",
      "GET /api/commented",
      "GET /api/commented-map",
      "GET /api/not-route",
    ]) {
      expect(canonical).not.toContain(forbidden);
    }
  });
});
