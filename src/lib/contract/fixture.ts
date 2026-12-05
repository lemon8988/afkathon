// 공통 계약 v1.1 통합 fixture (가상 데이터)
import type { Event, Result, Settings, Source } from "./types";

export const fixtureTexts: Record<Source, string> = {
  kakao: `--------------- 2026년 12월 5일 토요일 ---------------
[민수] [오전 10:00] 12월 8일 19:00~20:30 저녁 약속 확정!
[나] [오전 10:01] 좋아. 내 저녁 약속은 시간 변경 가능해.`,
  gmail: `(2026-12-05 10:10 +09:00)
고객사 미팅: 12월 8일 18:00~20:00, 참석 필수, 변경 불가.
보안 교육: 12월 9일 10:00~11:00, 참석 필수, 변경 불가.`,
  slack: `(2026-12-05 10:20 +09:00)
Gmail로 안내한 12월 8일 18:00~20:00 고객사 미팅 재공지.
동일 미팅이며 시간 변경 불가.`,
};

export const fixtureSettings: Settings = {
  now: "2026-12-05T12:00:00+09:00", bufferMinutes: 10, sourcePriority: ["slack", "gmail", "kakao"],
};

const base = { location: null, status: "confirmed", proposed: false, bufferBeforeMinutes: null } as const;
const events: Event[] = [
  { ...base, id: "e-work", title: "고객사 미팅", category: "work", flexibility: "fixed",
    start: "2026-12-08T18:00:00+09:00", end: "2026-12-08T20:00:00+09:00", updatedAt: "2026-12-05T10:20:00+09:00",
    evidence: [
      { messageId: "gmail-1", source: "gmail", quote: "고객사 미팅: 12월 8일 18:00~20:00, 참석 필수, 변경 불가." },
      { messageId: "slack-1", source: "slack", quote: "동일 미팅이며 시간 변경 불가." },
    ] },
  { ...base, id: "e-dinner", title: "저녁 약속", category: "personal", flexibility: "flexible",
    start: "2026-12-08T19:00:00+09:00", end: "2026-12-08T20:30:00+09:00", updatedAt: "2026-12-05T10:01:00+09:00",
    evidence: [{ messageId: "kakao-1", source: "kakao", quote: "12월 8일 19:00~20:30 저녁 약속 확정!" }] },
  { ...base, id: "e-training", title: "보안 교육", category: "work", flexibility: "fixed",
    start: "2026-12-09T10:00:00+09:00", end: "2026-12-09T11:00:00+09:00", updatedAt: "2026-12-05T10:10:00+09:00",
    evidence: [{ messageId: "gmail-1", source: "gmail", quote: "보안 교육: 12월 9일 10:00~11:00, 참석 필수, 변경 불가." }] },
];

const conflictId = "e-dinner:e-work:overlap";
const slot = (from: string, to: string) => {
  const newStart = `2026-12-08T${from}:00+09:00`;
  return { id: `${conflictId}:e-dinner:${newStart}`, conflictId, eventId: "e-dinner",
    newStart, newEnd: `2026-12-08T${to}:00+09:00`, reason: "확정 일정과 겹치지 않는 시간" };
};

export const fixtureResult: Result = {
  events,
  conflicts: [{ id: conflictId, eventIds: ["e-dinner", "e-work"], type: "overlap", minutes: 60,
    gapMinutes: null, requiredMinutes: null, recommendedKeepId: "e-work" }],
  suggestions: [slot("20:15", "21:45"), slot("20:30", "22:00"), slot("16:15", "17:45")],
  warnings: [],
};
