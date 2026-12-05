// 실제 Claude 호출. 키가 있을 때만 실행: npm run test:llm
import { describe, expect, it } from "vitest";
import { fixtureSettings as settings, fixtureTexts } from "@/lib/contract/fixture";
import { analyze } from "@/lib/ai/analyze";
import { applySuggestion } from "@/lib/scheduler/compute";
import { importSource } from "@/lib/connectors/import";

const live = !!process.env.RUN_LLM && !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

describe.skipIf(!live)("실제 LLM: 통합 fixture", () => {
  it("일정 3개, 충돌 1, 첫 후보 20:15~21:45 적용 후 충돌 0", async () => {
    const messages = (["kakao", "gmail", "slack"] as const).flatMap((s) => importSource(s, fixtureTexts[s]).messages);
    const r = await analyze(messages, settings);
    console.log(JSON.stringify(r.events.map((e) => [e.title, e.start, e.end, e.flexibility, e.status, e.evidence.map((x) => x.source)])));
    expect(r.events.filter((e) => e.status === "confirmed")).toHaveLength(3);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toMatchObject({ type: "overlap", minutes: 60 });
    expect(r.suggestions[0]).toMatchObject({ newStart: "2026-12-08T20:15:00+09:00", newEnd: "2026-12-08T21:45:00+09:00" });
    expect(applySuggestion(r.events, settings, r.suggestions[0]).conflicts).toEqual([]);
  }, 60_000);
});
