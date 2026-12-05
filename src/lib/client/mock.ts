// Development-only mock built from the shared contract fixture. Never used in production builds.
// It is not a judge: it only replays the fixture outcomes so the UI can be built before the BE is ready.
import { fixtureResult, fixtureTexts } from "@/lib/contract/fixture";
import type { Message, Result } from "@/lib/contract/types";
import type { Api } from "./apiClient";

const clone = <T,>(v: T): T => structuredClone(v);
const delay = () => new Promise((r) => setTimeout(r, 300));

function without(result: Result, conflictId: string): Result {
  return {
    ...result,
    conflicts: result.conflicts.filter((c) => c.id !== conflictId),
    suggestions: result.suggestions.filter((s) => s.conflictId !== conflictId),
  };
}

let last: Result = clone(fixtureResult);

export const mockApi: Api = {
  async importSource({ source, text }) {
    await delay();
    const body = text ?? fixtureTexts[source];
    const msg: Message = { id: `${source}-1`, source, conversationId: `${source}-mock`, sender: "mock", text: body, timestamp: null };
    return { messages: [msg] };
  },
  async analyze() {
    await delay();
    last = clone(fixtureResult);
    return clone(last);
  },
  async recompute({ events }) {
    await delay();
    last = { ...last, events: clone(events) };
    return clone(last);
  },
  async apply({ events, suggestion }) {
    await delay();
    const next = events.map((e) =>
      e.id === suggestion.eventId ? { ...e, start: suggestion.newStart, end: suggestion.newEnd, proposed: true } : e,
    );
    last = without({ ...last, events: next }, suggestion.conflictId);
    return clone(last);
  },
  async resolve({ events, conflictId, keepEventId }) {
    await delay();
    const conflict = last.conflicts.find((c) => c.id === conflictId);
    const otherId = conflict?.eventIds.find((id) => id !== keepEventId);
    const next = events.map((e) => (e.id === otherId ? { ...e, status: "excluded" as const } : e));
    last = without({ ...last, events: next }, conflictId);
    return clone(last);
  },
};
