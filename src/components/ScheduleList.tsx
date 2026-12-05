"use client";
import { useState } from "react";
import type { Conflict, Event } from "@/lib/contract/types";
import { EventDetail } from "./EventDetail";
import { CONFLICT_LABEL, FLEX_LABEL, SOURCE_LABEL, STATUS_LABEL, dateLabel, isActive, sourcesOf, timeRange, ymd } from "./format";

interface Props {
  events: Event[];
  conflicts: Conflict[];
  edited: Set<string>;
  defaultBuffer: number;
  busy: boolean;
  onSave(next: Event): void;
}

function groupByDay(events: Event[]) {
  const groups = new Map<string | null, Event[]>();
  for (const e of events) {
    const key = ymd(e.start);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.entries()];
}

export function ScheduleList({ events, conflicts, edited, defaultBuffer, busy, onSave }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const conflictType = new Map<string, Conflict["type"]>();
  const rank: Record<Conflict["type"], number> = { overlap: 0, buffer: 1, potential: 2 };
  for (const c of conflicts) for (const id of c.eventIds) {
    const prev = conflictType.get(id);
    if (!prev || rank[c.type] < rank[prev]) conflictType.set(id, c.type); // show the most severe
  }

  const active = events.filter(isActive);
  const inactive = events.filter((e) => !isActive(e));

  const row = (e: Event) => {
    const ct = conflictType.get(e.id);
    return (
      <li key={e.id} className={`event ${ct ? `event-${ct}` : ""} ${e.proposed ? "event-proposed" : ""}`}>
        <button type="button" className="event-main" aria-expanded={openId === e.id}
          onClick={() => setOpenId(openId === e.id ? null : e.id)}>
          <span className="event-time">{timeRange(e)}</span>
          <span className="event-title">{e.title}</span>
          <span className="chips">
            {sourcesOf(e).map((s) => <span key={s} className={`badge badge-${s}`}>{SOURCE_LABEL[s]}</span>)}
            <span className={`chip chip-status-${e.status}`}>{STATUS_LABEL[e.status]}</span>
            <span className="chip">{e.flexibility === "fixed" ? "🔒 " : ""}{FLEX_LABEL[e.flexibility]}</span>
            {ct && <span className={`chip chip-${ct}`}>{CONFLICT_LABEL[ct]}</span>}
            {e.proposed && <span className="chip chip-proposed">변경안</span>}
            {edited.has(e.id) && <span className="chip">직접 수정</span>}
          </span>
        </button>
        {openId === e.id && (
          <EventDetail event={e} defaultBuffer={defaultBuffer} busy={busy}
            onSave={(next) => { onSave(next); setOpenId(null); }} onCancel={() => setOpenId(null)} />
        )}
      </li>
    );
  };

  return (
    <section className="card" aria-labelledby="schedule-title">
      <div className="card-head"><h2 id="schedule-title">② 통합 일정</h2></div>
      {active.length === 0 ? (
        <p className="empty">표시할 일정이 없어요.</p>
      ) : (
        groupByDay(active).map(([day, list]) => (
          <div key={day ?? "none"} className="day">
            <h3 className="day-label">{dateLabel(day)}</h3>
            <ul className="events">{list.map(row)}</ul>
          </div>
        ))
      )}
      {inactive.length > 0 && (
        <details className="inactive">
          <summary>제외·취소된 일정 {inactive.length}개</summary>
          <ul className="events">{inactive.map(row)}</ul>
        </details>
      )}
    </section>
  );
}
