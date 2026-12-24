import { describe, test, expect, afterEach } from "bun:test";
import {
  fetchGames,
  fetchMovies,
  fetchGameDetail,
  enrichGame,
  getNotionMediaUrl,
} from "../src/lib/api";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetchQueue(responses: Array<Response | (() => Response)>) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  let idx = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    const entry = responses[idx++];
    return typeof entry === "function" ? entry() : entry;
  }) as typeof fetch;
  return calls;
}

describe("apps/web native fetch API client", () => {
  test("getNotionMediaUrl builds encoded media route", () => {
    expect(getNotionMediaUrl("game", "abc/123")).toEndWith("/api/media/notion/game/abc%2F123");
    expect(getNotionMediaUrl("movie", "film 1")).toEndWith("/api/media/notion/movie/film%201");
  });

  test("fetchJson rejects empty or non-JSON 200 responses", async () => {
    mockFetchQueue([new Response("", { status: 200 })]);
    await expect(fetchGameDetail("g1")).rejects.toThrow("No se pudo cargar la ficha del videojuego.");

    mockFetchQueue([new Response("not-json", { status: 200 })]);
    await expect(fetchGameDetail("g1")).rejects.toThrow("No se pudo cargar la ficha del videojuego.");
  });

  test("fetchJson rejects success: false on 200 and surfaces string or nested error messages", async () => {
    mockFetchQueue([
      new Response(JSON.stringify({ success: false, error: "Sin cuota IA" }), { status: 200 }),
    ]);
    await expect(enrichGame("g1")).rejects.toThrow("Sin cuota IA");

    mockFetchQueue([
      new Response(JSON.stringify({ success: false, error: { message: "Fallo interno" } }), { status: 500 }),
    ]);
    await expect(fetchGameDetail("g1")).rejects.toThrow("Fallo interno");
  });

  test("fetchGames and fetchMovies encode all=true and paginate if server caps response", async () => {
    const calls = mockFetchQueue([
      new Response(
        JSON.stringify({
          success: true,
          data: [{ id: "g1" }],
          pagination: { total: 2, limit: 1, offset: 0 },
        }),
        { status: 200 }
      ),
      new Response(
        JSON.stringify({
          success: true,
          data: [{ id: "g2" }],
          pagination: { total: 2, limit: 1, offset: 1 },
        }),
        { status: 200 }
      ),
    ]);

    const res = await fetchGames({ all: true });
    expect(res.data.map((g) => g.id)).toEqual(["g1", "g2"]);
    expect(calls[0].url).toContain("/api/games?all=true");
    expect(calls[1].url).toContain("offset=1");

    const movieCalls = mockFetchQueue([
      new Response(
        JSON.stringify({
          success: true,
          data: [{ id: "m1" }],
          pagination: { total: 1, limit: 1, offset: 0 },
        }),
        { status: 200 }
      ),
    ]);
    const movieRes = await fetchMovies({ all: true });
    expect(movieRes.data.map((m) => m.id)).toEqual(["m1"]);
    expect(movieCalls[0].url).toContain("/api/movies?all=true");
  });

  test("fetchGameDetail encodes path ids safely", async () => {
    const calls = mockFetchQueue([
      new Response(JSON.stringify({ success: true, data: { id: "a/b c" } }), { status: 200 }),
    ]);
    await fetchGameDetail("a/b c");
    expect(calls[0].url).toEndWith("/api/games/a%2Fb%20c");
  });
});
