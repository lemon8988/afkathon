"use client";
import { useState } from "react";
import type { Settings, Source } from "@/lib/contract/types";
import { SOURCE_LABEL } from "./format";

interface Props {
  settings: Settings;
  busy: boolean;
  onApply(next: Settings): void;
}

export function SettingsPanel({ settings, busy, onApply }: Props) {
  const [buffer, setBuffer] = useState(String(settings.bufferMinutes));
  const [order, setOrder] = useState<Source[]>(settings.sourcePriority);
  const n = Number(buffer);
  const ok = buffer !== "" && Number.isInteger(n) && n >= 0 && n <= 180;

  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setOrder(next);
  };

  return (
    <section className="card" aria-labelledby="settings-title">
      <div className="card-head"><h2 id="settings-title">설정</h2></div>
      <label className="field">기본 여유 시간(분, 이동·준비)
        <input type="number" min={0} max={180} step={1} value={buffer} placeholder="기본 10분"
          onChange={(e) => setBuffer(e.target.value)} />
      </label>
      {!ok && <p className="field-error">0~180 사이 정수로 입력해 주세요.</p>}
      <p className="field-label">유지 권장 소스 순위 <span className="hint">(권장 표시에만 쓰여요)</span></p>
      <ol className="priority">
        {order.map((s, i) => (
          <li key={s}>
            <span className={`badge badge-${s}`}>{i + 1}. {SOURCE_LABEL[s]}</span>
            <button type="button" className="btn btn-ghost" disabled={i === 0} onClick={() => move(i, -1)}
              aria-label={`${SOURCE_LABEL[s]} 위로`}>▲</button>
            <button type="button" className="btn btn-ghost" disabled={i === order.length - 1} onClick={() => move(i, 1)}
              aria-label={`${SOURCE_LABEL[s]} 아래로`}>▼</button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-primary" disabled={busy || !ok}
        onClick={() => onApply({ ...settings, bufferMinutes: n, sourcePriority: order })}>
        설정 적용
      </button>
    </section>
  );
}
