"use client";
import { useEffect, useState } from "react";
import type { Conflict, Event } from "@/lib/contract/types";
import { EventDetail } from "./EventDetail";
import { addDays, layoutDay, minutesOf, weekStart } from "./calendar";
import {
  CATEGORY_LABEL, CONFLICT_LABEL, FLEX_LABEL, SOURCE_LABEL, STATUS_LABEL,
  dateLabel, isActive, sourcesOf, timeRange, ymd,
} from "./format";

interface Props {
  events: Event[];
  conflicts: Conflict[];
  edited: Set<string>;
  defaultBuffer: number;
  busy: boolean;
  today: string;
  onSave(next: Event): Promise<boolean>;
}

type Category = Event["category"] | "all";
const CATEGORIES: Category[] = ["all", "work", "personal", "unknown"];
const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
const PX = 0.8; // pixels per minute: 48px per hour
const PX_NARROW = 1.1; // phones: taller hours so titles can wrap
const NARROW = "(max-width: 600px)";

/** true on phone-width screens. Starts false so server and client render the same HTML. */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return narrow;
}

export function ScheduleList({ events, conflicts, edited, defaultBuffer, busy, today, onSave }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [selDay, setSelDay] = useState<string | null>(null);
  const [shift, setShift] = useState(0);
  const [category, setCategory] = useState<Category>("all");
  const [allDays, setAllDays] = useState(false);
  const narrow = useNarrow();
  const px = narrow ? PX_NARROW : PX;

  const conflictType = new Map<string, Conflict["type"]>();
  const rank: Record<Conflict["type"], number> = { overlap: 0, buffer: 1, potential: 2 };
  for (const c of conflicts) for (const id of c.eventIds) {
    const prev = conflictType.get(id);
    if (!prev || rank[c.type] < rank[prev]) conflictType.set(id, c.type); // show the most severe
  }

  const inCategory = (e: Event) => category === "all" || e.category === category;
  const active = events.filter(isActive);
  const shown = active.filter(inCategory);
  const inactive = events.filter((e) => !isActive(e) && inCategory(e));
  const undated = shown.filter((e) => !e.start);
  const countOf = (c: Category) => (c === "all" ? active.length : active.filter((e) => e.category === c).length);

  // Open on the week of the earliest event so the analysis result is visible without navigating.
  const first = active.map((e) => ymd(e.start)).filter((d): d is string => !!d).sort()[0] ?? today;
  const week = addDays(weekStart(first), shift * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));

  const span = (e: Event) => {
    const s = minutesOf(e.start!);
    const sameDay = e.end && ymd(e.end) === ymd(e.start);
    const end = !e.end ? s + 60 : sameDay ? minutesOf(e.end) : 24 * 60; // cross-midnight: clip at day end
    return { id: e.id, s, e: Math.min(24 * 60, Math.max(end, s + 30)) };
  };
  const weekEvents = shown.filter((e) => e.start && days.includes(ymd(e.start)!));
  const spans = weekEvents.map(span);
  // Phones: show only days with events so each column is wide enough to read; the time axis already gives the time.
  const busyDays = days.filter((d) => weekEvents.some((e) => ymd(e.start) === d));
  const compact = narrow && !allDays && busyDays.length > 0;
  const visible = compact ? busyDays : days;
  const lo = Math.min(9, ...spans.map((x) => Math.floor(x.s / 60)));
  const hi = Math.max(18, ...spans.map((x) => Math.ceil(x.e / 60)));
  const hours = Array.from({ length: hi - lo }, (_, i) => lo + i);

  const chips = (e: Event, full: boolean) => {
    const ct = conflictType.get(e.id);
    return (
      <span className="chips">
        {ct && <span className={`chip chip-${ct}`}>{CONFLICT_LABEL[ct]}</span>}
        {e.proposed && <span className="chip chip-proposed">변경안</span>}
        {e.status !== "confirmed" && <span className={`chip chip-status-${e.status}`}>{STATUS_LABEL[e.status]}</span>}
        {full && <span className={`chip chip-cat-${e.category}`}>{CATEGORY_LABEL[e.category]}</span>}
        {full && sourcesOf(e).map((s) => <span key={s} className={`badge badge-${s}`}>{SOURCE_LABEL[s]}</span>)}
        {full && e.flexibility === "fixed" && <span className="chip">🔒 {FLEX_LABEL.fixed}</span>}
        {edited.has(e.id) && <span className="chip">직접 수정</span>}
      </span>
    );
  };

  const cls = (e: Event) => {
    const ct = conflictType.get(e.id);
    return `cat-${e.category} ${ct ? `event-${ct}` : ""} ${e.proposed ? "event-proposed" : ""}`;
  };

  const select = (e: Event) => {
    setSelDay(ymd(e.start));
    setOpenId(e.id);
  };

  // List row used for the selected day, undated and inactive events: click to expand the editor.
  const row = (e: Event) => (
    <li key={e.id} className={`event ${cls(e)}`}>
      <button type="button" className="event-main" aria-expanded={openId === e.id}
        onClick={() => setOpenId(openId === e.id ? null : e.id)}>
        <span className="event-time">{timeRange(e)}</span>
        <span className="event-title">{e.title}{e.location ? <span className="event-loc"> · {e.location}</span> : null}</span>
        {chips(e, true)}
      </button>
      {openId === e.id && (
        <EventDetail event={e} defaultBuffer={defaultBuffer} busy={busy}
          onSave={async (next) => { if (await onSave(next)) setOpenId(null); }} // keep the form open on failure
          onCancel={() => setOpenId(null)} />
      )}
    </li>
  );

  const dayList = selDay ? shown.filter((e) => ymd(e.start) === selDay) : [];

  return (
    <section className="card" aria-labelledby="schedule-title">
      <div className="card-head">
        <h2 id="schedule-title">통합 캘린더</h2>
        <div className="week-nav">
          <button type="button" className="btn btn-ghost" onClick={() => setShift(shift - 1)} aria-label="이전 주">◀</button>
          <span className="week-label">{dateLabel(days[0])} – {dateLabel(days[6])}</span>
          <button type="button" className="btn btn-ghost" onClick={() => setShift(shift + 1)} aria-label="다음 주">▶</button>
          {shift !== 0 && <button type="button" className="btn btn-ghost" onClick={() => setShift(0)}>처음으로</button>}
          {narrow && busyDays.length > 0 && busyDays.length < 7 && (
            <button type="button" className="btn btn-ghost" aria-pressed={allDays} onClick={() => setAllDays(!allDays)}>
              {allDays ? "일정 있는 날만" : "빈 날짜도 보기"}
            </button>
          )}
        </div>
      </div>

      <div className="segmented cat-filter" role="group" aria-label="카테고리">
        {CATEGORIES.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c !== "all" && <span className={`dot cat-${c}`} aria-hidden />}
            {c === "all" ? "전체" : CATEGORY_LABEL[c]} {countOf(c)}
          </button>
        ))}
      </div>

      <div className="cal-scroll">
        <div className="cal" style={{ "--hours": hours.length, "--days": visible.length, "--hour": `${60 * px}px` } as React.CSSProperties}>
          <div className="cal-corner" />
          {visible.map((d) => {
            const n = weekEvents.filter((e) => ymd(e.start) === d).length;
            return (
              <button key={d} type="button" className={`cal-day-head ${d === today ? "is-today" : ""} ${d === selDay ? "is-sel" : ""}`}
                aria-pressed={d === selDay} onClick={() => { setSelDay(d === selDay ? null : d); setOpenId(null); }}
                aria-label={`${dateLabel(d)} 일정 ${n}개 보기`}>
                <span className="cal-wd">{WEEKDAYS[days.indexOf(d)]}</span>
                <span className="cal-date">{Number(d.slice(8))}</span>
                {n > 0 && <span className="cal-count">{n}</span>}
              </button>
            );
          })}

          <div className="cal-hours">
            {hours.map((h) => <span key={h} style={{ top: (h - lo) * 60 * px }}>{String(h).padStart(2, "0")}:00</span>)}
          </div>
          {visible.map((d) => {
            const list = weekEvents.filter((e) => ymd(e.start) === d);
            const lanes = layoutDay(list.map(span));
            return (
              <ul key={d} className={`cal-col ${d === today ? "is-today" : ""} ${d === selDay ? "is-sel" : ""}`}>
                {list.map((e) => {
                  const sp = span(e);
                  const { lane, cols } = lanes.get(e.id)!;
                  return (
                    <li key={e.id} className={`cal-event ${cls(e)} ${openId === e.id ? "is-open" : ""}`}
                      style={{ top: (sp.s - lo * 60) * px, height: (sp.e - sp.s) * px - 2,
                        // desktop: overlaps cascade like a paper calendar. phones: side by side so every title stays readable
                        ...(narrow
                          ? { left: `${(lane * 100) / cols}%`, right: `${100 - ((lane + 1) * 100) / cols}%` }
                          : { left: `${cols > 1 ? (lane * 45) / (cols - 1) : 0}%`, right: 0 }),
                        zIndex: lane + 1 }}>
                      <button type="button" onClick={() => select(e)} aria-label={`${e.title} ${timeRange(e)} 자세히`}>
                        <span className="cal-time">{timeRange(e)}</span>
                        <span className="cal-title">{e.title}</span>
                        {chips(e, false)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            );
          })}
        </div>
      </div>

      <div className="legend" aria-hidden>
        <span><i className="dot cat-work" />업무</span>
        <span><i className="dot cat-personal" />개인</span>
        <span><i className="dot cat-unknown" />미분류</span>
        <span><i className="dot dot-overlap" />충돌</span>
        <span><i className="dot dot-proposed" />변경안</span>
      </div>

      <div className="day-panel" aria-live="polite">
        {selDay ? (
          <>
            <h3>{dateLabel(selDay)}{selDay === today ? " · 오늘" : ""} 일정 {dayList.length}개</h3>
            {dayList.length === 0 ? <p className="empty">이 날은 일정이 없어요.</p> : <ul className="events">{dayList.map(row)}</ul>}
          </>
        ) : (
          <p className="hint">날짜나 일정을 누르면 그날 일정을 자세히 보여드려요.</p>
        )}
      </div>

      {undated.length > 0 && (
        <div className="day-panel">
          <h3>시간 미정 {undated.length}개</h3>
          <ul className="events">{undated.map(row)}</ul>
        </div>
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
