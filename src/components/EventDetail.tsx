"use client";
import { useState } from "react";
import type { Event } from "@/lib/contract/types";
import { CATEGORY_LABEL, FLEX_LABEL, SOURCE_LABEL, STATUS_LABEL, fromLocalInput, toLocalInput } from "./format";

const STATUSES: Event["status"][] = ["confirmed", "tentative", "needs_review", "cancelled", "excluded"];
const FLEXES: Event["flexibility"][] = ["fixed", "flexible", "unknown"];
const CATEGORIES: Event["category"][] = ["work", "personal", "unknown"];

interface Props {
  event: Event;
  defaultBuffer: number;
  busy: boolean;
  onSave(next: Event): void;
  onCancel(): void;
}

export function EventDetail({ event, defaultBuffer, busy, onSave, onCancel }: Props) {
  const [start, setStart] = useState(toLocalInput(event.start));
  const [end, setEnd] = useState(toLocalInput(event.end));
  const [status, setStatus] = useState(event.status);
  const [flex, setFlex] = useState(event.flexibility);
  const [category, setCategory] = useState(event.category);
  const [buffer, setBuffer] = useState(event.bufferBeforeMinutes === null ? "" : String(event.bufferBeforeMinutes));

  const bufferNum = buffer === "" ? null : Number(buffer);
  const bufferOk = bufferNum === null || (Number.isInteger(bufferNum) && bufferNum >= 0 && bufferNum <= 180);
  const timeOk = start ? !end || end > start : !end; // an end time needs a start time

  return (
    <div className="detail">
      <div className="detail-section">
        <h4>원문 근거</h4>
        <ul className="evidence">
          {event.evidence.map((ev, i) => (
            <li key={`${ev.messageId}-${i}`}>
              <span className={`badge badge-${ev.source}`}>{SOURCE_LABEL[ev.source]}</span>
              <q>{ev.quote}</q>
            </li>
          ))}
        </ul>
      </div>

      <div className="detail-grid">
        <label>시작
          <input type="datetime-local" value={start} placeholder="시작 시간" onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>종료
          <input type="datetime-local" value={end} placeholder="종료 시간" onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label>이 일정 전 여유 시간(분)
          <input type="number" min={0} max={180} step={1} value={buffer}
            placeholder={`비우면 기본값 ${defaultBuffer}분`} onChange={(e) => setBuffer(e.target.value)} />
        </label>
      </div>
      {!timeOk && <p className="field-error">{start ? "종료 시간은 시작 시간보다 늦어야 해요." : "종료 시간을 넣으려면 시작 시간도 입력해 주세요."}</p>}
      {!bufferOk && <p className="field-error">여유 시간은 0~180 사이 정수로 입력해 주세요.</p>}

      <div className="detail-section">
        <h4>상태</h4>
        <div className="segmented" role="group" aria-label="상태">
          {STATUSES.map((s) => (
            <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>{STATUS_LABEL[s]}</button>
          ))}
        </div>
      </div>
      <div className="detail-section">
        <h4>유연성</h4>
        <div className="segmented" role="group" aria-label="유연성">
          {FLEXES.map((f) => (
            <button key={f} type="button" aria-pressed={flex === f} onClick={() => setFlex(f)}>{FLEX_LABEL[f]}</button>
          ))}
        </div>
      </div>

      <div className="detail-section">
        <h4>카테고리</h4>
        <div className="segmented" role="group" aria-label="카테고리">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}>{CATEGORY_LABEL[c]}</button>
          ))}
        </div>
      </div>

      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>취소</button>
        <button type="button" className="btn btn-primary" disabled={busy || !timeOk || !bufferOk}
          onClick={() => onSave({
            ...event, start: fromLocalInput(start), end: fromLocalInput(end),
            status, flexibility: flex, category, bufferBeforeMinutes: bufferNum,
          })}>
          저장하고 다시 계산
        </button>
      </div>
    </div>
  );
}
