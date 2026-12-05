"use client";
import { useRef, useState } from "react";
import { fixtureSettings, fixtureTexts } from "@/lib/contract/fixture";
import type { Event, Message, Result, Settings, Source, Suggestion } from "@/lib/contract/types";
import { ApiError, api, takeLatest, useMock } from "@/lib/client/apiClient";
import { ConflictCard } from "./ConflictCard";
import { ScheduleList } from "./ScheduleList";
import { SettingsPanel } from "./SettingsPanel";
import { SourcePanel } from "./SourcePanel";
import { isActive, nowKst } from "./format";

const SOURCES: Source[] = ["kakao", "gmail", "slack"];
const EMPTY_TEXTS: Record<Source, string> = { kakao: "", gmail: "", slack: "" };
const DEFAULT_SETTINGS: Omit<Settings, "now"> = { bufferMinutes: 10, sourcePriority: ["slack", "gmail", "kakao"] };

export function Dashboard() {
  const [texts, setTexts] = useState(EMPTY_TEXTS);
  const [synced, setSynced] = useState<Partial<Record<Source, Message[]>>>({});
  const [exampleMode, setExampleMode] = useState(false);
  const [consent, setConsent] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [keep, setKeep] = useState<Record<string, string>>({});
  const [confirmExclude, setConfirmExclude] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; retry?: () => void } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inputOpen, setInputOpen] = useState(true);
  const latest = useRef(takeLatest()).current;

  const currentSettings = (): Settings =>
    settings ?? (exampleMode ? fixtureSettings : { ...DEFAULT_SETTINGS, now: nowKst() });

  // Every result-changing call goes through here: one in flight, stale responses dropped,
  // previous input and result kept on failure.
  async function run(task: () => Promise<Result>, retry: () => void, onOk?: () => void): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    let staleState = false;
    try {
      const r = await latest(task);
      if (r.stale || !r.value) return;
      setResult(r.value);
      setKeep({});
      setConfirmExclude(null);
      setInputOpen(false);
      onOk?.();
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError("NETWORK", "알 수 없는 오류가 발생했어요.", null);
      if ((err.code === "STALE_SUGGESTION" || err.code === "STALE_CONFLICT") && result) staleState = true;
      else setError({ message: err.message, retry });
    } finally {
      if (!staleState) setBusy(false); // stay busy until the recovery recompute below finishes
    }
    if (staleState && result) {
      await recompute(result.events, currentSettings(),
        () => setNotice("일정이 바뀌어 추천이 만료됐어요. 최신 상태로 다시 계산했어요."));
    }
  }

  function loadExample() {
    setTexts({ ...fixtureTexts });
    setSynced({});
    setExampleMode(true);
    setSettings(fixtureSettings);
    setResult(null);
    setEdited(new Set());
    setKeep({});
    setConfirmExclude(null);
    setError(null);
    setNotice(null);
    setInputOpen(true);
  }

  function editText(source: Source, text: string) {
    setTexts((t) => ({ ...t, [source]: text }));
    setSynced((s) => ({ ...s, [source]: undefined }));
    setExampleMode(false);
    setConsent(false);
    setError(null); // a retry would resend the old input
  }

  async function sync(source: Source) {
    setBusy(true);
    setError(null);
    try {
      const { messages } = await api.importSource({ source });
      setSynced((s) => ({ ...s, [source]: messages }));
      setTexts((t) => ({ ...t, [source]: "" }));
      setExampleMode(false);
      setConsent(false); // new data needs a new consent
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "불러오지 못했어요.";
      setError({ message: `${msg} 대신 내용을 직접 붙여넣어 주세요.`, retry: () => sync(source) });
    } finally {
      setBusy(false);
    }
  }

  function analyze() {
    // Example mode keeps the fixture clock; real input always analyzes against the current time.
    const base = settings ?? { ...DEFAULT_SETTINGS, now: nowKst() };
    const s: Settings = exampleMode ? base : { ...base, now: nowKst() };
    run(async () => {
      const lists = await Promise.all(SOURCES.map(async (source) => {
        const text = texts[source].trim();
        if (text) return (await api.importSource({ source, text })).messages;
        return synced[source] ?? [];
      }));
      return api.analyze({ messages: lists.flat(), settings: s });
    }, analyze, () => { setSettings(s); setEdited(new Set()); });
  }

  function recompute(events: Event[], s: Settings, onOk?: () => void): Promise<void> {
    return run(() => api.recompute({ events, settings: s }), () => recompute(events, s, onOk), onOk);
  }

  function saveEvent(next: Event) {
    if (!result) return;
    recompute(result.events.map((e) => (e.id === next.id ? next : e)), currentSettings(),
      () => setEdited((prev) => new Set(prev).add(next.id)));
  }

  function applySettings(next: Settings) {
    // Commit settings only once the server result for them exists, so requests and the visible result stay in sync.
    if (result) recompute(result.events, next, () => setSettings(next));
    else setSettings(next);
  }

  function apply(s: Suggestion) {
    if (!result) return;
    const req = { events: result.events, settings: currentSettings(), suggestion: s };
    run(() => api.apply(req), () => apply(s));
  }

  function exclude(conflictId: string) {
    if (!result) return;
    const req = { events: result.events, settings: currentSettings(), conflictId, keepEventId: keep[conflictId], action: "exclude_other" as const };
    run(() => api.resolve(req), () => exclude(conflictId));
  }

  const active = result?.events.filter(isActive) ?? [];
  const conflicts = result?.conflicts ?? [];
  const proposed = active.filter((e) => e.proposed).length;
  const review = active.filter((e) => e.status === "needs_review").length;
  const step = !result ? 1 : conflicts.some((c) => c.type !== "potential") ? 3 : 2;

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="logo" aria-hidden>◷</span>
          <span>SyncDay</span>
          {useMock && <span className="chip chip-buffer">개발용 mock</span>}
        </div>
        <ol className="steps" aria-label="진행 단계">
          {["입력", "분석", "조율"].map((label, i) => (
            <li key={label} className={step >= i + 1 ? "on" : ""}>{i + 1} {label}</li>
          ))}
        </ol>
      </header>

      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error.message}</span>
          {error.retry && <button type="button" className="btn btn-secondary" onClick={error.retry} disabled={busy}>다시 시도</button>}
        </div>
      )}
      {notice && <div className="banner banner-info" role="status">{notice}</div>}

      {result && (
        <div className={`summary ${conflicts.length === 0 ? "summary-ok" : ""}`} role="status" aria-live="polite">
          <span>일정 {active.length}개</span>
          <span>{conflicts.length === 0 ? "충돌 없음" : `충돌 ${conflicts.length}개`}</span>
          <span>변경안 {proposed}개</span>
          {review > 0 && <span>확인 필요 {review}개</span>}
          {result.warnings.map((w) => <span key={w} className="summary-warn">⚠ {w}</span>)}
        </div>
      )}

      <div className={`layout ${result ? "has-result" : ""}`}>
        <div className="col-main">
          {inputOpen || !result ? (
            <SourcePanel texts={texts} synced={synced} exampleMode={exampleMode} consent={consent} busy={busy}
              onText={editText} onSync={sync} onConsent={setConsent} onExample={loadExample} onAnalyze={analyze} />
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => setInputOpen(true)}>입력 수정</button>
          )}
          {result ? (
            <ScheduleList events={result.events} conflicts={conflicts} edited={edited}
              defaultBuffer={currentSettings().bufferMinutes} busy={busy} onSave={saveEvent} />
          ) : (
            <p className="empty card">아직 일정이 없어요. <strong>예시 데이터로 체험하기</strong>로 먼저 둘러보세요.</p>
          )}
        </div>

        <aside className="col-side">
          {result && (
            <section className="card" aria-labelledby="conflict-title">
              <div className="card-head"><h2 id="conflict-title">③ 충돌 & 조율</h2></div>
              {conflicts.length === 0 ? (
                <p className="ok">✓ 겹치는 일정이 없어요.</p>
              ) : conflicts.map((c) => (
                <ConflictCard key={c.id} conflict={c} events={result.events} suggestions={result.suggestions}
                  keepId={keep[c.id] ?? null} confirmingExclude={confirmExclude === c.id} busy={busy}
                  onKeep={(id) => { setKeep((k) => { const n = { ...k }; if (id) n[c.id] = id; else delete n[c.id]; return n; }); setConfirmExclude(null); }}
                  onApply={apply} onAskExclude={() => setConfirmExclude(c.id)}
                  onCancelExclude={() => setConfirmExclude(null)} onConfirmExclude={() => exclude(c.id)} />
              ))}
            </section>
          )}
          <SettingsPanel key={`${currentSettings().bufferMinutes}:${currentSettings().sourcePriority.join()}`} settings={currentSettings()} busy={busy} onApply={applySettings} />
        </aside>
      </div>
    </div>
  );
}
