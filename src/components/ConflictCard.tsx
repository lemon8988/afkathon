"use client";
import type { Conflict, Event, Suggestion } from "@/lib/contract/types";
import { SuggestionPanel } from "./SuggestionPanel";
import { CONFLICT_LABEL, FLEX_LABEL, SOURCE_LABEL, dateLabel, sourcesOf, timeRange, ymd } from "./format";

interface Props {
  conflict: Conflict;
  events: Event[];
  suggestions: Suggestion[];
  keepId: string | null;
  confirmingExclude: boolean;
  busy: boolean;
  onKeep(eventId: string | null): void;
  onApply(s: Suggestion): void;
  onAskExclude(): void;
  onCancelExclude(): void;
  onConfirmExclude(): void;
}

function detail(c: Conflict) {
  if (c.type === "overlap") return `두 일정이 ${c.minutes}분 겹쳐요.`;
  if (c.type === "buffer") return `일정 사이 여유가 ${c.minutes}분 부족해요 (간격 ${c.gapMinutes}분 / 필요 ${c.requiredMinutes}분).`;
  return `미확정 일정이 확정 일정과 ${c.minutes}분 겹쳐요. 먼저 일정 상태를 확정해 주세요.`;
}

export function ConflictCard(p: Props) {
  const { conflict: c } = p;
  const pair = c.eventIds.map((id) => p.events.find((e) => e.id === id)).filter(Boolean) as Event[];
  const actionable = c.type !== "potential";
  const keep = pair.find((e) => e.id === p.keepId) ?? null;
  const other = keep ? pair.find((e) => e.id !== keep.id) ?? null : null;
  const recommended = pair.find((e) => e.id === c.recommendedKeepId);
  const reason = recommended
    ? recommended.flexibility === "fixed" && !pair.every((e) => e.flexibility === "fixed")
      ? "고정 일정이라 유지를 권장해요" : "소스 우선순위가 더 높아요"
    : null;

  return (
    <article className={`conflict conflict-${c.type}`} aria-label={`${CONFLICT_LABEL[c.type]} 충돌`}>
      <header className="conflict-head">
        <span className={`chip chip-${c.type}`}>{CONFLICT_LABEL[c.type]}</span>
        <span>{detail(c)}</span>
      </header>

      <div className="pair">
        {pair.map((e) => (
          <div key={e.id} className={`pair-item ${e.id === p.keepId ? "pair-keep" : ""}`}>
            {e.id === c.recommendedKeepId && <span className="chip chip-recommend">권장 유지</span>}
            <strong className="pair-title">{e.title}</strong>
            <span className="pair-time">{dateLabel(ymd(e.start))} {timeRange(e)}</span>
            <span className="chips">
              {sourcesOf(e).map((s) => <span key={s} className={`badge badge-${s}`}>{SOURCE_LABEL[s]}</span>)}
              <span className="chip">{e.flexibility === "fixed" ? "🔒 " : ""}{FLEX_LABEL[e.flexibility]}</span>
            </span>
            {actionable && (
              <button type="button" className={`btn ${e.id === p.keepId ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={e.id === p.keepId} disabled={p.busy} onClick={() => p.onKeep(e.id)}>
                {e.title} 유지
              </button>
            )}
          </div>
        ))}
      </div>
      {reason && <p className="hint">권장 이유: {reason}. 권장과 다르게 선택해도 돼요.</p>}
      {actionable && !keep && <p className="next-step">👉 남길 일정을 골라 주세요. 다른 일정을 옮길 시간을 추천해 드려요.</p>}

      {actionable && keep && other && (
        <SuggestionPanel target={other} suggestions={p.suggestions.filter((s) => s.conflictId === c.id && s.eventId === other.id)}
          busy={p.busy} onApply={p.onApply} />
      )}

      {actionable && other && (
        p.confirmingExclude ? (
          <div className="confirm" role="alertdialog" aria-label="제외 확인" aria-describedby={`confirm-${c.id}`}>
            <p id={`confirm-${c.id}`}><strong>{other.title}</strong>을(를) 내 일정표에서만 제외합니다. 실제 일정이 취소되거나 상대에게 알림이 가지 않아요.</p>
            <div className="actions">
              <button type="button" className="btn btn-secondary" onClick={p.onCancelExclude} autoFocus>취소</button>
              <button type="button" className="btn btn-danger" disabled={p.busy} onClick={p.onConfirmExclude}>제외</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-danger-ghost" disabled={p.busy} onClick={p.onAskExclude}>
            {other.title} 내 일정표에서 제외
          </button>
        )
      )}

      {actionable && keep && (
        <button type="button" className="btn btn-ghost" onClick={() => p.onKeep(null)}>보류 (나중에 결정)</button>
      )}
    </article>
  );
}
