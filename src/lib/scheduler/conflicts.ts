import type { Conflict, Event, Settings } from "@/lib/contract/types";
import { MIN, ms } from "./time";

export interface Timed { ev: Event; s: number; e: number }

/** 시간이 유효한(start, end 존재, end > start) 특정 상태의 일정 */
export function timed(events: Event[], status: Event["status"]): Timed[] {
  return events
    .filter((ev) => ev.status === status && ev.start && ev.end)
    .map((ev) => ({ ev, s: ms(ev.start!), e: ms(ev.end!) }))
    .filter((t) => t.e > t.s);
}

export const requiredBefore = (ev: Event, settings: Settings) => ev.bufferBeforeMinutes ?? settings.bufferMinutes;

export const overlapMs = (a: { s: number; e: number }, b: { s: number; e: number }) =>
  Math.min(a.e, b.e) - Math.max(a.s, b.s);

function bestRank(ev: Event, settings: Settings): number {
  const ranks = ev.evidence.map((x) => settings.sourcePriority.indexOf(x.source)).filter((i) => i >= 0);
  return ranks.length ? Math.min(...ranks) : Infinity;
}

/** 권장 유지 대상: fixed 하나면 그 일정, 아니면 근거 소스 순위. 동률/근거 없음은 null */
export function recommendKeep(a: Event, b: Event, settings: Settings): string | null {
  const af = a.flexibility === "fixed";
  const bf = b.flexibility === "fixed";
  if (af !== bf) return af ? a.id : b.id;
  const ra = bestRank(a, settings);
  const rb = bestRank(b, settings);
  if (ra === rb) return null;
  return ra < rb ? a.id : b.id;
}

function conflict(a: Event, b: Event, type: Conflict["type"], minutes: number,
  gapMinutes: number | null, requiredMinutes: number | null, keep: string | null): Conflict {
  const eventIds = [a.id, b.id].sort() as [string, string];
  return { id: `${eventIds[0]}:${eventIds[1]}:${type}`, eventIds, type, minutes, gapMinutes, requiredMinutes, recommendedKeepId: keep };
}

const TYPE_ORDER: Record<Conflict["type"], number> = { overlap: 0, buffer: 1, potential: 2 };

export function sortConflicts(list: Conflict[]): Conflict[] {
  return [...list].sort((x, y) =>
    TYPE_ORDER[x.type] - TYPE_ORDER[y.type] || y.minutes - x.minutes || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

export function detectConflicts(events: Event[], settings: Settings): Conflict[] {
  const conf = timed(events, "confirmed");
  const out: Conflict[] = [];

  for (let i = 0; i < conf.length; i++) {
    for (let j = i + 1; j < conf.length; j++) {
      const ov = overlapMs(conf[i], conf[j]);
      if (ov > 0) out.push(conflict(conf[i].ev, conf[j].ev, "overlap", ov / MIN, null, null,
        recommendKeep(conf[i].ev, conf[j].ev, settings)));
    }
  }

  // buffer: 시간순으로 바로 앞에 있는(겹치지 않는) 확정 일정과의 간격만 검사
  for (const later of conf) {
    const before = conf.filter((o) => o !== later && o.e <= later.s);
    if (!before.length) continue;
    const blocked = conf.some((x) => x !== later && x.s < later.s && x.e > later.s);
    if (blocked) continue;
    const maxEnd = Math.max(...before.map((o) => o.e));
    const required = requiredBefore(later.ev, settings);
    const gap = (later.s - maxEnd) / MIN;
    if (gap >= required) continue;
    for (const earlier of before.filter((o) => o.e === maxEnd)) {
      out.push(conflict(earlier.ev, later.ev, "buffer", required - gap, gap, required,
        recommendKeep(earlier.ev, later.ev, settings)));
    }
  }

  for (const t of timed(events, "tentative")) {
    for (const c of conf) {
      const ov = overlapMs(t, c);
      if (ov > 0) out.push(conflict(t.ev, c.ev, "potential", ov / MIN, null, null, null));
    }
  }

  return sortConflicts(out);
}
