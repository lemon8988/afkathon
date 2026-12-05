import type { Event, Result, Settings, Suggestion } from "@/lib/contract/types";
import { ApiError, invalid } from "@/lib/server/errors";
import { detectConflicts } from "./conflicts";
import { recommendSlots } from "./slots";
import { ms } from "./time";

/** start 오름차순(null 마지막), 같으면 ID 순 */
export function sortEvents(events: Event[]): Event[] {
  return [...events].sort((a, b) => {
    const as = a.start ? ms(a.start) : Infinity;
    const bs = b.start ? ms(b.start) : Infinity;
    if (as !== bs) return as - bs;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** 확정/미확정인데 시간이 빠진 일정은 needs_review */
export function normalizeEvents(events: Event[]): Event[] {
  return events.map((ev) =>
    (ev.status === "confirmed" || ev.status === "tentative") && (!ev.start || !ev.end)
      ? { ...ev, status: "needs_review" as const }
      : ev);
}

export function compute(events: Event[], settings: Settings, extraWarnings: string[] = []): Result {
  const sorted = sortEvents(normalizeEvents(events));
  const conflicts = detectConflicts(sorted, settings);
  const { suggestions, warnings } = recommendSlots(sorted, conflicts, settings);
  const title = (id: string) => sorted.find((e) => e.id === id)?.title ?? id;
  const potential = conflicts
    .filter((c) => c.type === "potential")
    .map((c) => `미확정 일정과 확정 일정이 ${c.minutes}분 겹칩니다: '${title(c.eventIds[0])}', '${title(c.eventIds[1])}'. 먼저 일정 상태를 확정해 주세요.`);
  const low = settings.bufferMinutes < 10 ? ["기본 여유 시간이 10분 미만입니다."] : [];
  return { events: sorted, conflicts, suggestions, warnings: [...extraWarnings, ...low, ...warnings, ...potential] };
}

/** 현재 상태로 후보를 다시 계산해 일치할 때만 대상 일정 시간 변경 */
export function applySuggestion(events: Event[], settings: Settings, suggestion: Suggestion): Result {
  const current = compute(events, settings);
  const match = current.suggestions.find((s) =>
    s.id === suggestion.id && s.eventId === suggestion.eventId && s.conflictId === suggestion.conflictId &&
    ms(s.newStart) === ms(suggestion.newStart) && ms(s.newEnd) === ms(suggestion.newEnd));
  if (!match) throw new ApiError(409, "STALE_SUGGESTION", "추천 시간이 현재 일정과 맞지 않습니다. 결과를 새로 고친 뒤 다시 선택해 주세요.");
  const next = current.events.map((ev) =>
    ev.id === match.eventId ? { ...ev, start: match.newStart, end: match.newEnd, proposed: true } : ev);
  return compute(next, settings);
}

/** 실제 overlap/buffer 충돌에서 keepEventId 가 아닌 쪽만 excluded (외부 취소 아님) */
export function resolveConflict(events: Event[], settings: Settings, conflictId: string, keepEventId: string): Result {
  const current = compute(events, settings);
  const c = current.conflicts.find((x) => x.id === conflictId);
  if (!c || !c.eventIds.includes(keepEventId)) {
    throw new ApiError(409, "STALE_CONFLICT", "충돌 정보가 현재 일정과 맞지 않습니다. 결과를 새로 고친 뒤 다시 선택해 주세요.");
  }
  if (c.type === "potential") throw invalid("잠재 충돌은 제외할 수 없습니다. 먼저 일정 상태를 확정해 주세요.");
  const other = c.eventIds.find((id) => id !== keepEventId)!;
  const next = current.events.map((ev) => (ev.id === other ? { ...ev, status: "excluded" as const } : ev));
  return compute(next, settings);
}
