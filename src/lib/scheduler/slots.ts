import type { Conflict, Event, Settings, Suggestion } from "@/lib/contract/types";
import { overlapMs, requiredBefore, timed, type Timed } from "./conflicts";
import { DAY, MIN, kstDayStart, ms, toKst } from "./time";

const STEP = 15 * MIN;
const OPEN = 9 * 60 * MIN;
const CLOSE = 22 * 60 * MIN;
const DAYS = 3;
const MAX = 3;

/** 대상 일정 하나의 대체 시간 후보 (최대 3개) */
export function candidatesFor(target: Timed, confirmed: Timed[], settings: Settings): { s: number; e: number }[] {
  const now = ms(settings.now);
  const dur = target.e - target.s;
  const others = confirmed.filter((o) => o.ev.id !== target.ev.id);
  const firstDay = kstDayStart(target.s);
  const found: { s: number; e: number; sameDay: boolean; diff: number }[] = [];

  for (let d = 0; d < DAYS; d++) {
    const day = firstDay + d * DAY;
    for (let s = day + OPEN; s + dur <= day + CLOSE; s += STEP) {
      const e = s + dur;
      if (s < now || s === target.s) continue;
      if (others.some((o) => overlapMs(o, { s, e }) > 0)) continue;
      const prev = others.filter((o) => o.e <= s);
      if (prev.length && (s - Math.max(...prev.map((o) => o.e))) / MIN < requiredBefore(target.ev, settings)) continue;
      const next = others.filter((o) => o.s >= e);
      if (next.length) {
        const ns = Math.min(...next.map((o) => o.s));
        if (next.some((o) => o.s === ns && (ns - e) / MIN < requiredBefore(o.ev, settings))) continue;
      }
      found.push({ s, e, sameDay: d === 0, diff: Math.abs(s - target.s) });
    }
  }

  return found
    .sort((a, b) => Number(b.sameDay) - Number(a.sameDay) || a.diff - b.diff || a.s - b.s)
    .slice(0, MAX)
    .map(({ s, e }) => ({ s, e }));
}

export function recommendSlots(events: Event[], conflicts: Conflict[], settings: Settings) {
  const confirmed = timed(events, "confirmed");
  const suggestions: Suggestion[] = [];
  const warnings: string[] = [];

  for (const c of conflicts) {
    if (c.type === "potential") continue;
    const pair = c.eventIds.map((id) => confirmed.find((t) => t.ev.id === id)).filter((t): t is Timed => !!t);
    const flexible = pair.filter((t) => t.ev.flexibility === "flexible");
    if (!flexible.length) {
      warnings.push(`'${pair.map((t) => t.ev.title).join("', '")}' 충돌: 두 일정 모두 변경 가능 상태가 아니어서 대체 시간을 만들지 않았습니다. 일정의 유연성을 '변경 가능'으로 직접 수정하면 후보를 계산합니다.`);
      continue;
    }
    for (const target of flexible) {
      const slots = candidatesFor(target, confirmed, settings);
      if (!slots.length) {
        warnings.push(`'${target.ev.title}': 3일 안에 가능한 대체 시간이 없습니다.`);
        continue;
      }
      for (const { s, e } of slots) {
        const newStart = toKst(s);
        suggestions.push({
          id: `${c.id}:${target.ev.id}:${newStart}`, conflictId: c.id, eventId: target.ev.id,
          newStart, newEnd: toKst(e),
          reason: "확정 일정과 겹치지 않고 필요한 여유 시간을 지키는 시간입니다. 상대방 동의는 별도로 필요합니다.",
        });
      }
    }
  }
  return { suggestions, warnings };
}
