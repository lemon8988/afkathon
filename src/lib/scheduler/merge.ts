import type { Event, Evidence, Message } from "@/lib/contract/types";
import { ms } from "./time";

/** LLM 이 메시지에서 뽑은 일정 언급 하나. ref 는 같은 일정을 가리키는 앞선 언급의 index */
export interface Mention {
  messageId: string;
  quote: string;
  kind: "event" | "change" | "cancel";
  ref: number | null;
  title: string | null;
  category: Event["category"];
  start: string | null;
  end: string | null;
  location: string | null;
  status: "confirmed" | "tentative" | null;
  flexibility: Event["flexibility"];
  attendanceUnknown: boolean;
}

const norm = (s: string | null) => (s ?? "").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
const sameTime = (a: { start: string | null; end: string | null }, b: { start: string | null; end: string | null }) =>
  !!a.start && !!a.end && !!b.start && !!b.end && ms(a.start) === ms(b.start) && ms(a.end) === ms(b.end);
const active = (s: Event["status"]) => s === "confirmed" || s === "tentative";

function compatible(ev: Event, m: Mention): boolean {
  return sameTime(ev, m) && active(ev.status) && m.status !== null
    && (!ev.location || !m.location || norm(ev.location) === norm(m.location));
}

function addEvidence(ev: Event, e: Evidence) {
  if (!ev.evidence.some((x) => x.messageId === e.messageId && x.quote === e.quote)) ev.evidence.push(e);
}

function reviewIfNeeded(ev: Event, attendanceUnknown: boolean) {
  if (active(ev.status) && (!ev.start || !ev.end || attendanceUnknown)) ev.status = "needs_review";
}

/** 근거가 확인된 언급만 일정으로 통합한다. 제목 유사도만으로는 병합하지 않는다. */
export function mergeEvents(mentions: Mention[], messages: Message[]): { events: Event[]; warnings: string[] } {
  const byId = new Map(messages.map((m) => [m.id, m]));
  const tsOf = (i: number) => {
    const t = byId.get(mentions[i].messageId)?.timestamp;
    return t ? ms(t) : Infinity;
  };
  const order = mentions.map((_, i) => i).sort((a, b) => tsOf(a) - tsOf(b) || a - b);
  const eventOf = new Map<number, Event>();
  const created: Event[] = [];
  const perMessage = new Map<string, number>();
  const warnings: string[] = [];

  const create = (m: Mention, msgTs: string | null): Event => {
    const n = perMessage.get(m.messageId) ?? 0;
    perMessage.set(m.messageId, n + 1);
    const ev: Event = {
      id: `${m.messageId}:${n}`, title: m.title?.trim() || "제목 없는 일정", category: m.category,
      start: m.start, end: m.end, location: m.location,
      status: m.kind === "cancel" ? "cancelled" : m.status ?? "needs_review",
      flexibility: m.flexibility, evidence: [], updatedAt: msgTs, proposed: false, bufferBeforeMinutes: null,
    };
    created.push(ev);
    return ev;
  };

  for (const i of order) {
    const m = mentions[i];
    const msg = byId.get(m.messageId);
    if (!msg || !m.quote || !msg.text.includes(m.quote)) {
      warnings.push("원문에서 근거 문장을 확인할 수 없는 일정 하나를 제외했습니다.");
      continue;
    }
    const evidence: Evidence = { messageId: msg.id, source: msg.source, quote: m.quote };
    const target = m.ref !== null && m.ref !== i ? eventOf.get(m.ref) : undefined;

    if (m.kind !== "event") {
      if (!target) {
        warnings.push(`'${m.title ?? "일정"}' 변경/취소 대상을 찾지 못했습니다. 확인이 필요합니다.`);
        const ev = create({ ...m, kind: "event", status: null }, msg.timestamp);
        addEvidence(ev, evidence);
        eventOf.set(i, ev);
        continue;
      }
      addEvidence(target, evidence);
      target.updatedAt = msg.timestamp ?? target.updatedAt;
      if (m.kind === "cancel") {
        target.status = "cancelled";
      } else {
        if (m.start && (!target.start || ms(m.start) !== ms(target.start))) {
          target.start = m.start;
          target.end = m.end; // 종료 시간을 임의로 유지/추정하지 않는다
        } else if (m.end) target.end = m.end;
        if (m.location) target.location = m.location;
        if (m.flexibility !== "unknown") target.flexibility = m.flexibility;
        if (m.status && target.status !== "cancelled") target.status = m.status;
        reviewIfNeeded(target, m.attendanceUnknown);
      }
      eventOf.set(i, target);
      continue;
    }

    let into = target && compatible(target, m) ? target : undefined;
    if (target && !into) warnings.push(`'${m.title ?? "일정"}'이(가) 앞선 일정과 같은지 불명확해 별개로 표시했습니다.`);
    if (!target) into = created.find((ev) => norm(ev.title) === norm(m.title) && norm(m.title) !== "" && compatible(ev, m));

    if (into) {
      addEvidence(into, evidence);
      if (!into.location) into.location = m.location;
      if (into.flexibility === "unknown") into.flexibility = m.flexibility;
      if (into.category === "unknown") into.category = m.category;
      if (m.status === "confirmed" && into.status === "tentative") into.status = "confirmed";
      into.updatedAt = msg.timestamp ?? into.updatedAt;
      eventOf.set(i, into);
      continue;
    }

    const ev = create(m, msg.timestamp);
    addEvidence(ev, evidence);
    reviewIfNeeded(ev, m.attendanceUnknown);
    eventOf.set(i, ev);
  }

  return { events: created, warnings: [...new Set(warnings)] };
}
