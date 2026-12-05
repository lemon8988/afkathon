import { describe, expect, it } from "vitest";
import { fixtureResult, fixtureSettings as settings } from "@/lib/contract/fixture";
import { POST as recompute } from "@/app/api/recompute/route";
import { POST as apply } from "@/app/api/apply/route";
import { POST as resolve } from "@/app/api/resolve/route";

const call = async (fn: (r: Request) => Promise<Response>, body: unknown) => {
  const res = await fn(new Request("http://t/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: res.status, json: await res.json() };
};
const events = fixtureResult.events;

describe("API: recompute / apply / resolve", () => {
  it("recompute 200 + Result", async () => {
    const r = await call(recompute, { events, settings });
    expect(r.status).toBe(200);
    expect(r.json.conflicts).toEqual(fixtureResult.conflicts);
    expect(Object.keys(r.json).sort()).toEqual(["conflicts", "events", "suggestions", "warnings"]);
  });
  it("apply 첫 후보 → 충돌 0", async () => {
    const first = (await call(recompute, { events, settings })).json.suggestions[0];
    const r = await call(apply, { events, settings, suggestion: first });
    expect(r.status).toBe(200);
    expect(r.json.conflicts).toEqual([]);
    expect(r.json.events.find((e: { id: string }) => e.id === "e-dinner")).toMatchObject({ start: "2026-12-08T20:15:00+09:00", end: "2026-12-08T21:45:00+09:00", proposed: true });
  });
  it("apply 변조 후보 → 409", async () => {
    const first = (await call(recompute, { events, settings })).json.suggestions[0];
    const r = await call(apply, { events, settings, suggestion: { ...first, newStart: "2026-12-08T20:00:00+09:00" } });
    expect(r).toMatchObject({ status: 409, json: { error: { code: "STALE_SUGGESTION" } } });
  });
  it("resolve 저녁 유지 → 업무 excluded", async () => {
    const r = await call(resolve, { events, settings, conflictId: "e-dinner:e-work:overlap", keepEventId: "e-dinner", action: "exclude_other" });
    expect(r.status).toBe(200);
    expect(r.json.conflicts).toEqual([]);
  });
  it.each([
    ["JSON 아님", "{bad"],
    ["설정 범위 밖", { events, settings: { ...settings, bufferMinutes: 181 } }],
    ["소스 순위 중복", { events, settings: { ...settings, sourcePriority: ["slack", "slack", "kakao"] } }],
    ["오프셋 없는 날짜", { events, settings: { ...settings, now: "2026-12-05T12:00:00" } }],
    ["end <= start", { events: [{ ...events[0], end: events[0].start }], settings }],
    ["중복 ID", { events: [events[0], events[0]], settings }],
    ["잘못된 action", { events, settings, conflictId: "x", keepEventId: "y", action: "delete" }],
  ])("400 INVALID_INPUT: %s", async (_, body) => {
    const fn = typeof body === "object" && body && "action" in body ? resolve : recompute;
    const r = await call(fn, body);
    expect(r).toEqual({ status: 400, json: { error: { code: "INVALID_INPUT", message: expect.any(String) } } });
  });
});
