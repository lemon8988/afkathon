"use client";
import { useRef } from "react";
import type { Message, Source } from "@/lib/contract/types";
import { SOURCE_LABEL } from "./format";

const SOURCES: Source[] = ["kakao", "gmail", "slack"];
const PLACEHOLDER: Record<Source, string> = {
  kakao: "카카오톡 PC에서 내보낸 대화 TXT 내용을 붙여넣으세요.\n예) [민수] [오전 10:00] 12월 8일 19:00~20:30 저녁 약속 확정!",
  gmail: "일정이 담긴 메일 제목과 본문을 붙여넣으세요.",
  slack: "일정이 담긴 Slack 메시지를 붙여넣으세요.",
};

interface Props {
  texts: Record<Source, string>;
  synced: Partial<Record<Source, Message[]>>;
  exampleMode: boolean;
  consent: boolean;
  busy: boolean;
  onText(source: Source, text: string): void;
  onSync(source: Source): void;
  onConsent(v: boolean): void;
  onExample(): void;
  onAnalyze(): void;
}

export function SourcePanel(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const hasInput = SOURCES.some((s) => p.texts[s].trim() || p.synced[s]?.length);
  const needsConsent = !p.exampleMode;

  async function readTxt(file: File | undefined) {
    if (file) p.onText("kakao", await file.text());
  }

  return (
    <section className="card" aria-labelledby="source-title">
      <div className="card-head">
        <h2 id="source-title">메시지 입력</h2>
        <button type="button" className="btn btn-secondary" onClick={p.onExample} disabled={p.busy}>
          예시 데이터로 체험하기
        </button>
      </div>

      <div className="sources">
        {SOURCES.map((s) => (
          <div key={s} className="source">
            <div className="source-head">
              <label htmlFor={`src-${s}`} className={`badge badge-${s}`}>{SOURCE_LABEL[s]}</label>
              {s === "kakao" ? (
                <>
                  <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()} disabled={p.busy}>
                    TXT 파일 읽기
                  </button>
                  <input ref={fileRef} type="file" accept=".txt,text/plain" hidden
                    onChange={(e) => { readTxt(e.target.files?.[0]); e.target.value = ""; }} />
                </>
              ) : (
                <button type="button" className="btn btn-ghost" onClick={() => p.onSync(s)} disabled={p.busy}>
                  {SOURCE_LABEL[s]} 동기화
                </button>
              )}
            </div>
            {p.synced[s]?.length ? (
              <p className="hint synced-note">✓ {SOURCE_LABEL[s]} 테스트 계정에서 메시지 {p.synced[s]!.length}개를 동기화했어요 (가상 데이터). 직접 입력하면 입력한 내용을 씁니다.</p>
            ) : null}
            <textarea id={`src-${s}`} rows={4} value={p.texts[s]} placeholder={PLACEHOLDER[s]} readOnly={p.busy}
              onChange={(e) => p.onText(s, e.target.value)} />
          </div>
        ))}
      </div>

      {needsConsent && hasInput && (
        <div className="consent">
          <details>
            <summary>전송 미리보기</summary>
            <ul>
              {SOURCES.filter((s) => p.texts[s].trim() || p.synced[s]?.length).map((s) => (
                <li key={s}>{SOURCE_LABEL[s]}: {p.texts[s].trim()
                  ? `${p.texts[s].trim().length}자` : `동기화 메시지 ${p.synced[s]!.length}개`}</li>
              ))}
            </ul>
          </details>
          <label className="check">
            <input type="checkbox" checked={p.consent} onChange={(e) => p.onConsent(e.target.checked)} />
            입력한 내용이 일정 추출을 위해 외부 AI로 전송되는 것에 동의합니다. 회사 기밀이나 민감한 정보는 넣지 마세요.
          </label>
        </div>
      )}

      <button type="button" className="btn btn-primary btn-wide" onClick={p.onAnalyze}
        disabled={p.busy || !hasInput || (needsConsent && !p.consent)}>
        {p.busy ? "분석 중…" : "통합 일정 분석하기"}
      </button>
      {!p.busy && (!hasInput || (needsConsent && !p.consent)) && (
        <p className="hint center">{!hasInput ? "메시지를 하나 이상 넣거나 예시 데이터로 시작해 보세요." : "위의 전송 동의에 체크하면 분석할 수 있어요."}</p>
      )}
    </section>
  );
}
