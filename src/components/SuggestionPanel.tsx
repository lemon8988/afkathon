"use client";
import type { Event, Suggestion } from "@/lib/contract/types";
import { dateLabel, hhmm, ymd } from "./format";

interface Props {
  target: Event;
  suggestions: Suggestion[];
  busy: boolean;
  onApply(s: Suggestion): void;
}

export function SuggestionPanel({ target, suggestions, busy, onApply }: Props) {
  if (suggestions.length === 0) {
    return (
      <div className="suggest">
        <p className="hint">
          {target.flexibility === "flexible"
            ? "3일 안에 옮길 수 있는 시간이 없어요."
            : `'${target.title}'은(는) 변경 가능 일정이 아니라서 추천 시간이 없어요. 일정을 눌러 유연성을 '변경 가능'으로 바꾸면 다시 계산해요.`}
        </p>
      </div>
    );
  }
  return (
    <div className="suggest">
      <h4>{target.title} 추천 시간</h4>
      <ul>
        {suggestions.map((s, i) => (
          <li key={s.id} className="slot">
            <span className="slot-time">
              {i === 0 && <span className="chip chip-recommend">추천</span>}
              {dateLabel(ymd(s.newStart))} {hhmm(s.newStart)}–{hhmm(s.newEnd)}
            </span>
            <span className="hint">{s.reason}</span>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onApply(s)}
              aria-label={`${hhmm(s.newStart)}–${hhmm(s.newEnd)} 적용`}>
              적용
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">상대방 동의는 따로 받아야 해요. 메시지는 자동으로 보내지 않아요.</p>
    </div>
  );
}
