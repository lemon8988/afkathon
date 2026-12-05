import { describe, expect, it } from "vitest";
import type { Event } from "@/lib/contract/types";
import { fixtureResult, fixtureSettings as settings } from "@/lib/contract/fixture";
import { applySuggestion, compute, resolveConflict } from "./compute";
import { detectConflicts } from "./conflicts";

const T = (hm: string, day = "2026-12-10") => `${day}T${hm}:00+09:00`;
const ev = (id: string, start: string | null, end: string | null, extra: Partial<Event> = {}): Event => ({
  id, title: id, category: "unknown", start, end, location: null, status: "confirmed", flexibility: "flexible",
  evidence: [], updatedAt: null, proposed: false, bufferBeforeMinutes: null, ...extra,
});
const fixture = () => structuredClone(fixtureResult.events);

describe("공통 fixture", () => {
  it("충돌 1개 overlap 60분, 권장 유지 e-work, 후보 순서 일치 (T01 계산 부분)", () => {
    const r = compute(fixture(), settings);
    expect(r.events.map((e) => e.id)).toEqual(["e-work", "e-dinner", "e-training"]);
    expect(r.conflicts).toEqual(fixtureResult.conflicts);
    expect(r.suggestions).toEqual(fixtureResult.suggestions.map((s) => ({ ...s, reason: expect.any(String) })));
    expect(r.warnings).toEqual([]);
  });

  it("T10 첫 후보 적용 → 20:15~21:45, 충돌 0, proposed", () => {
    const first = compute(fixture(), settings).suggestions[0];
    const r = applySuggestion(fixture(), settings, first);
    const dinner = r.events.find((e) => e.id === "e-dinner")!;
    expect([dinner.start, dinner.end, dinner.proposed]).toEqual([T("20:15", "2026-12-08"), T("21:45", "2026-12-08"), true]);
    expect(r.conflicts).toEqual([]);
    const work = r.events.find((e) => e.id === "e-work")!;
    expect(work).toEqual(fixture().find((e) => e.id === "e-work"));
  });

  it("T13 저녁 유지 + 업무 제외 → 업무만 excluded, 충돌 0", () => {
    const r = resolveConflict(fixture(), settings, "e-dinner:e-work:overlap", "e-dinner");
    expect(r.events.filter((e) => e.status === "excluded").map((e) => e.id)).toEqual(["e-work"]);
    expect(r.conflicts).toEqual([]);
  });

  it("T15 후보 생성 후 다른 일정 추가 → 409 STALE_SUGGESTION", () => {
    const first = compute(fixture(), settings).suggestions[0];
    const changed = [...fixture(), ev("new", T("20:00", "2026-12-08"), T("22:00", "2026-12-08"), { flexibility: "fixed" })];
    expect(() => applySuggestion(changed, settings, first)).toThrow(expect.objectContaining({ status: 409, code: "STALE_SUGGESTION" }));
  });

  it("없는 충돌/잘못된 keep → 409 STALE_CONFLICT", () => {
    expect(() => resolveConflict(fixture(), settings, "x:y:overlap", "x")).toThrow(expect.objectContaining({ code: "STALE_CONFLICT" }));
    expect(() => resolveConflict(fixture(), settings, "e-dinner:e-work:overlap", "e-training")).toThrow(expect.objectContaining({ code: "STALE_CONFLICT" }));
  });
});

describe("충돌 감지", () => {
  it("T05 overlap 30분", () => {
    const [c] = detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("14:30"), T("16:00"))], settings);
    expect(c).toMatchObject({ type: "overlap", minutes: 30, gapMinutes: null, requiredMinutes: null });
  });
  it("T06 buffer 1분 부족", () => {
    const [c] = detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("15:09"), T("16:00"))], settings);
    expect(c).toMatchObject({ id: "a:b:buffer", type: "buffer", minutes: 1, gapMinutes: 9, requiredMinutes: 10 });
  });
  it("T07 정확히 10분은 충돌 없음", () => {
    expect(detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("15:10"), T("16:00"))], settings)).toEqual([]);
  });
  it("T08 후자 30분 지정 → buffer 20분 부족", () => {
    const [c] = detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("15:10"), T("16:00"), { bufferBeforeMinutes: 30 })], settings);
    expect(c).toMatchObject({ type: "buffer", minutes: 20, gapMinutes: 10, requiredMinutes: 30 });
  });
  it("종료=시작이면 buffer 10분 부족", () => {
    const [c] = detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("15:00"), T("16:00"))], settings);
    expect(c).toMatchObject({ type: "buffer", minutes: 10, gapMinutes: 0 });
  });
  it("buffer 는 바로 인접한 쌍에만", () => {
    const list = detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("15:05"), T("15:30")), ev("c", T("15:35"), T("16:00"))], settings);
    expect(list.map((c) => c.id)).toEqual(["a:b:buffer", "b:c:buffer"]);
  });
  it("자정을 넘겨도 실제 간격", () => {
    const [c] = detectConflicts([ev("a", T("23:00"), T("23:58")), ev("b", "2026-12-11T00:03:00+09:00", "2026-12-11T01:00:00+09:00")], settings);
    expect(c).toMatchObject({ type: "buffer", gapMinutes: 5, minutes: 5 });
  });
  it("T09 확정과 미확정 30분 중복 → potential, 후보 없음", () => {
    const r = compute([ev("a", T("14:00"), T("15:00")), ev("b", T("14:30"), T("16:00"), { status: "tentative" })], settings);
    expect(r.conflicts).toEqual([{ id: "a:b:potential", eventIds: ["a", "b"], type: "potential", minutes: 30, gapMinutes: null, requiredMinutes: null, recommendedKeepId: null }]);
    expect(r.suggestions).toEqual([]);
    expect(r.warnings.length).toBe(1);
  });
  it("T03 cancelled / needs_review / 시간 누락은 계산 제외", () => {
    const r = compute([
      ev("a", T("14:00"), T("15:00")),
      ev("b", T("14:00"), T("15:00"), { status: "cancelled" }),
      ev("c", T("14:00"), null),
      ev("d", T("14:00"), T("15:00"), { status: "excluded" }),
    ], settings);
    expect(r.conflicts).toEqual([]);
    expect(r.events.find((e) => e.id === "c")!.status).toBe("needs_review");
  });
  it("T12 소스 순위 변경 → 권장 유지 ID 변경, 시간 불변", () => {
    const events = [
      ev("a", T("14:00"), T("15:00"), { evidence: [{ messageId: "m1", source: "slack", quote: "q" }] }),
      ev("b", T("14:30"), T("16:00"), { evidence: [{ messageId: "m2", source: "kakao", quote: "q" }] }),
    ];
    const r1 = compute(events, settings);
    const r2 = compute(events, { ...settings, sourcePriority: ["kakao", "gmail", "slack"] });
    expect(r1.conflicts[0].recommendedKeepId).toBe("a");
    expect(r2.conflicts[0].recommendedKeepId).toBe("b");
    expect(r2.events.map((e) => [e.start, e.end])).toEqual(r1.events.map((e) => [e.start, e.end]));
  });
  it("소스 동률/근거 없음 → 권장 null", () => {
    const [c] = detectConflicts([ev("a", T("14:00"), T("15:00")), ev("b", T("14:30"), T("16:00"))], settings);
    expect(c.recommendedKeepId).toBeNull();
  });
});

describe("대체 후보", () => {
  it("T11 둘 다 fixed → 후보 없음, 수정 안내", () => {
    const r = compute([ev("a", T("14:00"), T("15:00"), { flexibility: "fixed" }), ev("b", T("14:30"), T("16:00"), { flexibility: "fixed" })], settings);
    expect(r.suggestions).toEqual([]);
    expect(r.warnings[0]).toContain("변경 가능");
  });
  it("T16 3일 전체 점유 → 후보 없음", () => {
    const busy = [0, 1, 2].map((d) => ev(`busy${d}`, `2026-12-1${d}T08:00:00+09:00`, `2026-12-1${d}T23:00:00+09:00`, { flexibility: "fixed" }));
    const r = compute([...busy, ev("x", T("14:00"), T("15:00"))], settings);
    expect(r.conflicts.length).toBe(1);
    expect(r.suggestions).toEqual([]);
    expect(r.warnings.some((w) => w.includes("대체 시간이 없습니다"))).toBe(true);
  });
  it("now 이전 시작은 제외", () => {
    const r = compute([ev("a", T("10:00", "2026-12-05"), T("13:00", "2026-12-05"), { flexibility: "fixed" }), ev("b", T("12:30", "2026-12-05"), T("13:00", "2026-12-05"))], settings);
    for (const s of r.suggestions) expect(Date.parse(s.newStart)).toBeGreaterThanOrEqual(Date.parse(settings.now));
  });
});
