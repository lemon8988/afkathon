import { describe, expect, it } from "vitest";
import type { Message } from "@/lib/contract/types";
import { mergeEvents, type Mention } from "./merge";

const msg = (id: string, text: string, ts: string, source: Message["source"] = "slack"): Message =>
  ({ id, source, conversationId: "c", sender: "", text, timestamp: ts });
const mention = (p: Partial<Mention> & Pick<Mention, "messageId" | "quote">): Mention => ({
  kind: "event", ref: null, title: "회의", category: "work", start: "2026-12-10T14:00:00+09:00", end: "2026-12-10T15:00:00+09:00",
  location: null, status: "confirmed", flexibility: "unknown", attendanceUnknown: false, ...p,
});

describe("mergeEvents", () => {
  it("동일 일정 두 소스 → 1개, 근거 2개", () => {
    const msgs = [msg("gmail-1", "회의 14~15시", "2026-12-05T10:00:00+09:00", "gmail"), msg("slack-1", "같은 회의 재공지", "2026-12-05T10:10:00+09:00")];
    const r = mergeEvents([mention({ messageId: "gmail-1", quote: "회의 14~15시" }), mention({ messageId: "slack-1", quote: "같은 회의 재공지", ref: 0, title: "회의 재공지" })], msgs);
    expect(r.events).toHaveLength(1);
    expect(r.events[0].evidence.map((e) => e.source)).toEqual(["gmail", "slack"]);
  });
  it("T02 14시 → 15시 변경: 최신 일정 1개, 이전 근거 유지", () => {
    const msgs = [msg("m1", "14시 회의", "2026-12-05T10:00:00+09:00"), msg("m2", "회의 15시로 변경", "2026-12-05T11:00:00+09:00")];
    const r = mergeEvents([
      mention({ messageId: "m1", quote: "14시 회의" }),
      mention({ messageId: "m2", quote: "회의 15시로 변경", kind: "change", ref: 0, start: "2026-12-10T15:00:00+09:00", end: "2026-12-10T16:00:00+09:00" }),
    ], msgs);
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ start: "2026-12-10T15:00:00+09:00", status: "confirmed", updatedAt: "2026-12-05T11:00:00+09:00" });
    expect(r.events[0].evidence.map((e) => e.messageId)).toEqual(["m1", "m2"]);
  });
  it("T03 취소 → cancelled 보존, 종료 미상 → needs_review", () => {
    const msgs = [msg("m1", "회의", "2026-12-05T10:00:00+09:00"), msg("m2", "회의 취소", "2026-12-05T11:00:00+09:00"), msg("m3", "점심 12시", "2026-12-05T11:00:00+09:00")];
    const r = mergeEvents([
      mention({ messageId: "m1", quote: "회의" }),
      mention({ messageId: "m2", quote: "회의 취소", kind: "cancel", ref: 0 }),
      mention({ messageId: "m3", quote: "점심 12시", title: "점심", start: "2026-12-10T12:00:00+09:00", end: null }),
    ], msgs);
    expect(r.events.map((e) => e.status)).toEqual(["cancelled", "needs_review"]);
  });
  it("T04 같은 제목 다른 날짜 → 별개", () => {
    const msgs = [msg("m1", "회의 a", "2026-12-05T10:00:00+09:00"), msg("m2", "회의 b", "2026-12-05T10:00:00+09:00")];
    const r = mergeEvents([
      mention({ messageId: "m1", quote: "회의 a" }),
      mention({ messageId: "m2", quote: "회의 b", start: "2026-12-11T14:00:00+09:00", end: "2026-12-11T15:00:00+09:00" }),
    ], msgs);
    expect(r.events).toHaveLength(2);
  });
  it("원문에 없는 quote → 제외 + 경고", () => {
    const r = mergeEvents([mention({ messageId: "m1", quote: "지어낸 문장" })], [msg("m1", "원문", "2026-12-05T10:00:00+09:00")]);
    expect(r.events).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });
  it("참석 여부 불명 → needs_review", () => {
    const r = mergeEvents([mention({ messageId: "m1", quote: "원문", attendanceUnknown: true })], [msg("m1", "원문", "2026-12-05T10:00:00+09:00")]);
    expect(r.events[0].status).toBe("needs_review");
  });
});
