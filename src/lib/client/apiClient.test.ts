import { afterEach, describe, expect, it, vi } from "vitest";
import { fixtureResult, fixtureSettings } from "@/lib/contract/fixture";
import { ApiError, httpApi, takeLatest } from "./apiClient";
import { mockApi } from "./mock";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("httpApi", () => {
  it("POSTs JSON to the contract path and returns the body", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(200, fixtureResult));
    vi.stubGlobal("fetch", fetchMock);
    const res = await httpApi.analyze({ messages: [], settings: fixtureSettings });
    expect(res).toEqual(fixtureResult);
    const [path, init] = fetchMock.mock.calls[0];
    expect(path).toBe("/api/analyze");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ messages: [], settings: fixtureSettings });
  });

  it("maps the contract error body to ApiError (409 STALE_SUGGESTION)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      jsonResponse(409, { error: { code: "STALE_SUGGESTION", message: "후보가 만료됐어요." } }),
    ));
    const err = await httpApi.apply({ events: [], settings: fixtureSettings, suggestion: fixtureResult.suggestions[0] })
      .catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect([err.code, err.status, err.message]).toEqual(["STALE_SUGGESTION", 409, "후보가 만료됐어요."]);
  });

  it("network failure -> NETWORK", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
    const err = await httpApi.recompute({ events: [], settings: fixtureSettings }).catch((e) => e);
    expect(err.code).toBe("NETWORK");
  });

  it("non-JSON error body -> BAD_RESPONSE", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 500 })));
    const err = await httpApi.recompute({ events: [], settings: fixtureSettings }).catch((e) => e);
    expect([err.code, err.status]).toEqual(["BAD_RESPONSE", 500]);
  });
});

describe("takeLatest", () => {
  it("marks an older call stale when a newer one finishes later", async () => {
    const run = takeLatest();
    let releaseFirst!: (v: string) => void;
    const first = run(() => new Promise<string>((r) => { releaseFirst = r; }));
    const second = run(async () => "new");
    releaseFirst("old");
    expect(await first).toEqual({ stale: true });
    expect(await second).toEqual({ stale: false, value: "new" });
  });
});

describe("mockApi replays the fixture (robot 3 steps)", () => {
  it("analyze -> 3 events, 1 conflict; apply first suggestion -> 0 conflicts, dinner proposed", async () => {
    const r1 = await mockApi.analyze({ messages: [], settings: fixtureSettings });
    expect([r1.events.length, r1.conflicts.length]).toEqual([3, 1]);
    const r2 = await mockApi.apply({ events: r1.events, settings: fixtureSettings, suggestion: r1.suggestions[0] });
    const dinner = r2.events.find((e) => e.id === "e-dinner")!;
    expect([dinner.start, dinner.end, dinner.proposed]).toEqual([
      "2026-12-08T20:15:00+09:00", "2026-12-08T21:45:00+09:00", true,
    ]);
    expect(r2.conflicts).toEqual([]);
  });

  it("resolve keeping dinner -> only work meeting excluded", async () => {
    const r1 = await mockApi.analyze({ messages: [], settings: fixtureSettings });
    const r2 = await mockApi.resolve({
      events: r1.events, settings: fixtureSettings, conflictId: r1.conflicts[0].id, keepEventId: "e-dinner", action: "exclude_other",
    });
    expect(r2.events.filter((e) => e.status === "excluded").map((e) => e.id)).toEqual(["e-work"]);
    expect(r2.conflicts).toEqual([]);
  });

  it("does not mutate the shared fixture", () => {
    expect(fixtureResult.events.find((e) => e.id === "e-dinner")!.proposed).toBe(false);
  });
});
