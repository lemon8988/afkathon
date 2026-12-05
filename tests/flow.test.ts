import { describe, expect, it } from "vitest";
import type { Message } from "@/lib/contract/types";
import { fixtureSettings as settings, fixtureTexts } from "@/lib/contract/fixture";
import { analyze } from "@/lib/ai/analyze";
import type { Extractor } from "@/lib/ai/extract";
import type { Mention } from "@/lib/scheduler/merge";
import { importSource } from "@/lib/connectors/import";
import { applySuggestion, resolveConflict } from "@/lib/scheduler/compute";
import { POST as importRoute } from "@/app/api/import/route";
import { POST as analyzeRoute } from "@/app/api/analyze/route";

const messages: Message[] = (["kakao", "gmail", "slack"] as const).flatMap((s) => importSource(s, fixtureTexts[s]).messages);
const m = (p: Partial<Mention> & Pick<Mention, "messageId" | "quote">): Mention => ({
  kind: "event", ref: null, title: null, category: "unknown", start: null, end: null, location: null,
  status: "confirmed", flexibility: "unknown", attendanceUnknown: false, ...p,
});
const T = (d: number, hm: string) => `2026-12-0${d}T${hm}:00+09:00`;
// LLM 이 반환해야 하는 형태를 고정한 가짜 추출기 (실제 LLM 품질은 별도 확인 필요)
const fixtureMentions: Mention[] = [
  m({ messageId: "kakao-1", quote: "12월 8일 19:00~20:30 저녁 약속 확정!", title: "저녁 약속", category: "personal", start: T(8, "19:00"), end: T(8, "20:30") }),
  m({ messageId: "kakao-2", quote: "내 저녁 약속은 시간 변경 가능해", kind: "change", ref: 0, status: null, flexibility: "flexible" }),
  m({ messageId: "gmail-1", quote: "고객사 미팅: 12월 8일 18:00~20:00, 참석 필수, 변경 불가.", title: "고객사 미팅", category: "work", start: T(8, "18:00"), end: T(8, "20:00"), flexibility: "fixed" }),
  m({ messageId: "gmail-1", quote: "보안 교육: 12월 9일 10:00~11:00, 참석 필수, 변경 불가.", title: "보안 교육", category: "work", start: T(9, "10:00"), end: T(9, "11:00"), flexibility: "fixed" }),
  m({ messageId: "slack-1", quote: "Gmail로 안내한 12월 8일 18:00~20:00 고객사 미팅 재공지.", ref: 2, title: "고객사 미팅", category: "work", start: T(8, "18:00"), end: T(8, "20:00"), flexibility: "fixed" }),
];
const fake: Extractor = async () => structuredClone(fixtureMentions);

describe("전체 흐름 (fixture)", () => {
  it("T01 analyze → 일정 3개, 미팅 근거 2소스, 충돌 1, 후보 순서", async () => {
    const r = await analyze(messages, settings, fake);
    expect(r.events.map((e) => [e.title, e.start, e.end, e.flexibility, e.status, e.proposed, e.bufferBeforeMinutes])).toEqual([
      ["고객사 미팅", T(8, "18:00"), T(8, "20:00"), "fixed", "confirmed", false, null],
      ["저녁 약속", T(8, "19:00"), T(8, "20:30"), "flexible", "confirmed", false, null],
      ["보안 교육", T(9, "10:00"), T(9, "11:00"), "fixed", "confirmed", false, null],
    ]);
    const [work, dinner] = r.events;
    expect(work.evidence.map((e) => e.source)).toEqual(["gmail", "slack"]);
    for (const ev of r.events) for (const e of ev.evidence) expect(messages.find((x) => x.id === e.messageId)!.text).toContain(e.quote);
    expect(r.conflicts).toEqual([{ id: `${[dinner.id, work.id].sort().join(":")}:overlap`, eventIds: [dinner.id, work.id].sort(),
      type: "overlap", minutes: 60, gapMinutes: null, requiredMinutes: null, recommendedKeepId: work.id }]);
    expect(r.suggestions.map((s) => [s.eventId, s.newStart, s.newEnd])).toEqual([
      [dinner.id, T(8, "20:15"), T(8, "21:45")], [dinner.id, T(8, "20:30"), T(8, "22:00")], [dinner.id, T(8, "16:15"), T(8, "17:45")],
    ]);
    expect(r.warnings).toEqual([]);

    // 심사 3단계: 첫 추천 적용
    const applied = applySuggestion(r.events, settings, r.suggestions[0]);
    expect(applied.conflicts).toEqual([]);
    expect(applied.events.find((e) => e.id === dinner.id)).toMatchObject({ start: T(8, "20:15"), end: T(8, "21:45"), proposed: true });

    // T13: 저녁 유지 + 업무 제외
    const resolved = resolveConflict(r.events, settings, r.conflicts[0].id, dinner.id);
    expect(resolved.events.filter((e) => e.status === "excluded").map((e) => e.id)).toEqual([work.id]);
    expect(resolved.conflicts).toEqual([]);
  });

  it("T17 시간 초과 → 504 TIMEOUT", async () => {
    const slow: Extractor = (_, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    await expect(analyze(messages, settings, slow, 20)).rejects.toMatchObject({ status: 504, code: "TIMEOUT" });
  });

  it("T17 추출 실패 → 502 ANALYSIS_FAILED, 가짜 성공 없음", async () => {
    const broken: Extractor = async () => { throw new Error("boom"); };
    await expect(analyze(messages, settings, broken)).rejects.toMatchObject({ status: 502, code: "ANALYSIS_FAILED" });
  });

  it("키가 없으면 analyze API 는 502", async () => {
    const saved = { k: process.env.ANTHROPIC_API_KEY, t: process.env.ANTHROPIC_AUTH_TOKEN };
    delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_AUTH_TOKEN;
    try {
      const res = await analyzeRoute(new Request("http://t", { method: "POST", body: JSON.stringify({ messages, settings }) }));
      expect(res.status).toBe(502);
      expect((await res.json()).error.code).toBe("ANALYSIS_FAILED");
    } finally {
      if (saved.k !== undefined) process.env.ANTHROPIC_API_KEY = saved.k;
      if (saved.t !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = saved.t;
    }
  });
});

describe("import API", () => {
  const call = async (body: unknown) => {
    const res = await importRoute(new Request("http://t", { method: "POST", body: JSON.stringify(body) }));
    return { status: res.status, json: await res.json() };
  };
  it("kakao 텍스트 → messages", async () => {
    const r = await call({ source: "kakao", text: fixtureTexts.kakao });
    expect(r.status).toBe(200);
    expect(r.json.messages).toHaveLength(2);
  });
  it("kakao text 없음 → 400", async () => {
    expect((await call({ source: "kakao" })).status).toBe(400);
  });
  it.each(["gmail", "slack"] as const)("%s text 없음 → 가상 테스트 계정 데이터 (conversationId 로 구분)", async (source) => {
    const r = await call({ source });
    expect(r.status).toBe(200);
    expect(r.json.messages).toEqual(importSource(source, fixtureTexts[source]).messages.map((m) => ({ ...m, conversationId: `${source}-test` })));
  });
  it("동기화 데이터로도 분석 결과가 같다 (예시 흐름)", async () => {
    const synced = [...importSource("kakao", fixtureTexts.kakao).messages, ...importSource("gmail").messages, ...importSource("slack").messages];
    const r = await analyze(synced, settings, fake);
    expect([r.events.length, r.conflicts.length, r.suggestions[0].newStart]).toEqual([3, 1, T(8, "20:15")]);
  });
  it("알 수 없는 source → 400", async () => {
    expect((await call({ source: "line", text: "x" })).status).toBe(400);
  });
});
