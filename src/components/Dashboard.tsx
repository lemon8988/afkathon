"use client";
import { useEffect, useRef, useState } from "react";
import { fixtureSettings, fixtureTexts } from "@/lib/contract/fixture";
import type { Event, Message, Result, Settings, Source, Suggestion } from "@/lib/contract/types";
import { ApiError, api, takeLatest, useMock } from "@/lib/client/apiClient";
import { ConflictCard } from "./ConflictCard";
import { ScheduleList } from "./ScheduleList";
import { SettingsPanel } from "./SettingsPanel";
import { SourcePanel } from "./SourcePanel";
import { isActive, nowKst, ymd } from "./format";

const SOURCES: Source[] = ["kakao", "gmail", "slack"];
const EMPTY_TEXTS: Record<Source, string> = { kakao: "", gmail: "", slack: "" };
const DEFAULT_SETTINGS: Omit<Settings, "now"> = { bufferMinutes: 10, sourcePriority: ["slack", "gmail", "kakao"] };
const STORE = "syncday:last"; // last result on this device, so the calendar opens without re-entering messages

type View = "input" | "schedule";

function loadSaved(): { result: Result; settings: Settings; edited: string[] } | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "null");
    const r = s?.result;
    const st = s?.settings;
    if (!r || ![r.events, r.conflicts, r.suggestions, r.warnings].every(Array.isArray)) return null;
    if (typeof st?.now !== "string" || typeof st.bufferMinutes !== "number" || !Array.isArray(st.sourcePriority)) return null;
    return { result: r, settings: s.settings, edited: Array.isArray(s.edited) ? s.edited : [] };
  } catch {
    return null;
  }
}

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
  const [view, setView] = useState<View>("input");
  const [saved, setSaved] = useState(false);
  const latest = useRef(takeLatest()).current;

  // Restore after mount (localStorage is client-only), then keep the store in step with the result.
  useEffect(() => {
    const s = loadSaved();
    if (s) {
      setResult(s.result);
      setSettings(s.settings);
      setEdited(new Set(s.edited));
      setView("schedule");
    }
    setSaved(true);
  }, []);
  useEffect(() => {
    if (!saved) return;
    // Storage can be blocked or full (private mode, quota): keep working from memory.
    try {
      if (result && settings) localStorage.setItem(STORE, JSON.stringify({ result, settings, edited: [...edited] }));
    } catch { /* ignore */ }
  }, [saved, result, settings, edited]);

  function clearSaved() {
    try { localStorage.removeItem(STORE); } catch { /* ignore */ }
    setResult(null);
    setEdited(new Set());
    setKeep({});
    setConfirmExclude(null);
    setNotice(null);
    setView("input");
  }

  const currentSettings = (): Settings =>
    settings ?? (exampleMode ? fixtureSettings : { ...DEFAULT_SETTINGS, now: nowKst() });

  // Every result-changing call goes through here: one in flight, stale responses dropped,
  // previous input and result kept on failure.
  async function run(task: () => Promise<Result>, retry: () => void, onOk?: () => void): Promise<boolean> {
    setBusy(true);
    setError(null);
    setNotice(null);
    let staleState = false;
    try {
      const r = await latest(task);
      if (r.stale || !r.value) return false;
      setResult(r.value);
      setKeep({});
      setConfirmExclude(null);
      setView("schedule");
      onOk?.();
      return true;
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
    return false;
  }

  // Example: KakaoTalk TXT goes into the text box; Gmail/Slack are loaded the way a real sync would,
  // from the server's virtual test account (import without text), so the demo exercises the sync path.
  async function loadExample() {
    setTexts({ ...EMPTY_TEXTS, kakao: fixtureTexts.kakao });
    setSynced({});
    setExampleMode(true);
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const [gmail, slack] = await Promise.all((["gmail", "slack"] as const).map(async (source) =>
        (await api.importSource({ source })).messages));
      setSynced({ gmail, slack });
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "테스트 데이터를 불러오지 못했어요.";
      setError({ message: msg, retry: loadExample });
    } finally {
      setBusy(false);
    }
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
    const s: Settings = exampleMode ? fixtureSettings : { ...(settings ?? DEFAULT_SETTINGS), now: nowKst() };
    run(async () => {
      const lists = await Promise.all(SOURCES.map(async (source) => {
        const text = texts[source].trim();
        if (text) return (await api.importSource({ source, text })).messages;
        return synced[source] ?? [];
      }));
      return api.analyze({ messages: lists.flat(), settings: s });
    }, analyze, () => { setSettings(s); setEdited(new Set()); });
  }

  function recompute(events: Event[], s: Settings, onOk?: () => void): Promise<boolean> {
    return run(() => api.recompute({ events, settings: s }), () => recompute(events, s, onOk), onOk);
  }

  function saveEvent(next: Event): Promise<boolean> {
    if (!result) return Promise.resolve(false);
    return recompute(result.events.map((e) => (e.id === next.id ? next : e)), currentSettings(),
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
  const actionable = conflicts.filter((c) => c.type !== "potential").length;
  const proposed = active.filter((e) => e.proposed).length;
  const review = active.filter((e) => e.status === "needs_review").length;
  const today = ymd(currentSettings().now) ?? ymd(nowKst())!;
  const headline = !result ? null
    : actionable > 0 ? { tone: "danger", text: "겹치는 일정이 있어요. ‘조율할 일정’에서 남길 일정을 고르면 옮길 시간을 추천해 드려요." }
    : conflicts.length > 0 || review > 0 ? { tone: "warn", text: "확인이 필요한 일정이 있어요. 캘린더에서 일정을 눌러 상태를 정해 주세요." }
    : { tone: "ok", text: "✓ 일정이 깔끔하게 정리됐어요." };

  const settingsPanel = (
    <SettingsPanel key={`${currentSettings().bufferMinutes}:${currentSettings().sourcePriority.join()}`}
      settings={currentSettings()} busy={busy} onApply={applySettings} />
  );

  return (
    <div className="shell">
      <header className="sidebar">
        <div className="brand">
          <span className="logo" aria-hidden>◷</span>
          <span>SyncDay</span>
          {useMock && <span className="chip chip-buffer">개발용 mock</span>}
        </div>
        <nav className="tabs" aria-label="화면">
          <button type="button" className="tab" aria-current={view === "input" ? "page" : undefined} onClick={() => setView("input")}>
            <span className="tab-icon" aria-hidden>✎</span>
            메시지 입력
          </button>
          <button type="button" className="tab" aria-current={view === "schedule" ? "page" : undefined} onClick={() => setView("schedule")}>
            <span className="tab-icon" aria-hidden>▦</span>
            일정 확인
            {actionable > 0 && <span className="tab-badge" aria-label={`해결할 충돌 ${actionable}건`}>{actionable}</span>}
          </button>
        </nav>
      </header>
      <main className="page">

      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error.message}</span>
          {error.retry && <button type="button" className="btn btn-secondary" onClick={error.retry} disabled={busy}>다시 시도</button>}
        </div>
      )}
      {notice && <div className="banner banner-info" role="status">{notice}</div>}

      {view === "input" ? (
        <div className="layout">
          <div className="col-main">
            <SourcePanel texts={texts} synced={synced} exampleMode={exampleMode} consent={consent} busy={busy}
              onText={editText} onSync={sync} onConsent={setConsent} onExample={loadExample} onAnalyze={analyze} />
          </div>
          <aside className="col-side">
            <section className="card guide" aria-labelledby="guide-title">
              <h2 id="guide-title">이렇게 써요</h2>
              <ol>
                <li><strong>메시지 넣기</strong> — 카카오톡 TXT, 메일, Slack 메시지를 붙여넣거나 불러와요.</li>
                <li><strong>분석하기</strong> — AI가 일정을 뽑아 한 캘린더에 모아요.</li>
                <li><strong>조율하기</strong> — 겹치는 일정은 남길 것을 고르고 추천 시간으로 옮겨요.</li>
              </ol>
              {result && (
                <button type="button" className="btn btn-secondary btn-wide" onClick={() => setView("schedule")}>
                  지난 분석 결과 보기 →
                </button>
              )}
            </section>
            {settingsPanel}
          </aside>
        </div>
      ) : !result ? (
        <section className="card empty-state">
          <p className="empty-icon" aria-hidden>🗓</p>
          <h2>아직 분석한 일정이 없어요</h2>
          <p className="hint">메시지를 넣고 분석하면 여기 캘린더에 모여요. 결과는 이 기기에 저장돼서 다음에도 바로 볼 수 있어요.</p>
          <button type="button" className="btn btn-primary" onClick={() => setView("input")}>메시지 입력하러 가기</button>
        </section>
      ) : (
        <>
          <div className={`summary summary-${headline!.tone}`} role="status" aria-live="polite">
            <p className="headline">{headline!.text}</p>
            <div className="stats">
              <span className="stat">일정 {active.length}개</span>
              <span className={`stat ${actionable > 0 ? "stat-danger" : ""}`}>{conflicts.length === 0 ? "충돌 없음" : `충돌 ${conflicts.length}개`}</span>
              <span className={`stat ${proposed > 0 ? "stat-primary" : ""}`}>변경안 {proposed}개</span>
              {review > 0 && <span className="stat stat-warn">확인 필요 {review}개</span>}
            </div>
            {result.warnings.map((w) => <p key={w} className="summary-note">⚠ {w}</p>)}
          </div>

          <div className="layout has-result">
            <div className="col-main">
              <ScheduleList events={result.events} conflicts={conflicts} edited={edited} today={today}
                defaultBuffer={currentSettings().bufferMinutes} busy={busy} onSave={saveEvent} />
              <div className="actions">
                <button type="button" className="btn btn-ghost" onClick={clearSaved} disabled={busy}>저장된 결과 지우기</button>
                <button type="button" className="btn btn-secondary" onClick={() => setView("input")}>메시지 추가·수정</button>
              </div>
            </div>
            <aside className="col-side">
              <section className="card" aria-labelledby="conflict-title">
                <div className="card-head">
                  <h2 id="conflict-title">조율할 일정</h2>
                  {conflicts.length > 0 && <span className="hint">{conflicts.length}건</span>}
                </div>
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
              {settingsPanel}
            </aside>
          </div>
        </>
      )}
      </main>
    </div>
  );
}
