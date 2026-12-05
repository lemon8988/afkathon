import type { Conflict, Event, Source } from "@/lib/contract/types";

// Contract times are ISO 8601 with +09:00, so KST wall-clock parts can be read directly.
export const hhmm = (iso: string | null) => (iso ? iso.slice(11, 16) : "--:--");
export const ymd = (iso: string | null) => (iso ? iso.slice(0, 10) : null);

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
export function dateLabel(day: string | null): string {
  if (!day) return "날짜 미정";
  const [y, m, d] = day.split("-").map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일 (${wd})`;
}

export const timeRange = (e: Pick<Event, "start" | "end">) =>
  e.start ? `${hhmm(e.start)}–${e.end ? hhmm(e.end) : "?"}` : "시간 미정";

export const SOURCE_LABEL: Record<Source, string> = { kakao: "카카오톡", gmail: "Gmail", slack: "Slack" };

export const STATUS_LABEL: Record<Event["status"], string> = {
  confirmed: "확정", tentative: "미확정", cancelled: "취소됨", needs_review: "확인 필요", excluded: "제외됨",
};

export const FLEX_LABEL: Record<Event["flexibility"], string> = {
  fixed: "고정", flexible: "변경 가능", unknown: "미정",
};

export const CATEGORY_LABEL: Record<Event["category"], string> = {
  work: "업무", personal: "개인", unknown: "미분류",
};

export const CONFLICT_LABEL: Record<Conflict["type"], string> = {
  overlap: "시간 겹침", buffer: "여유 부족", potential: "잠재 충돌",
};

export const sourcesOf = (e: Event): Source[] => [...new Set(e.evidence.map((x) => x.source))];

export const isActive = (e: Event) => e.status !== "excluded" && e.status !== "cancelled";

// "2026-12-08T18:00:00+09:00" <-> "2026-12-08T18:00" for <input type="datetime-local">.
export const toLocalInput = (iso: string | null) => (iso ? iso.slice(0, 16) : "");
export const fromLocalInput = (v: string) => (v ? `${v}:00+09:00` : null);

export function nowKst(): string {
  const kst = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 19);
  return `${kst}+09:00`;
}
