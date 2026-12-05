// 공통 계약 v1.1 — 임의 변경 금지
export type Source = "kakao" | "gmail" | "slack";
export interface Message {
  id: string; source: Source; conversationId: string;
  sender: string; text: string; timestamp: string | null;
}
export interface Settings {
  now: string; bufferMinutes: number; // default 10, integer 0..180
  sourcePriority: Source[]; // default ["slack","gmail","kakao"]
}
export interface Evidence { messageId: string; source: Source; quote: string; }
export interface Event {
  id: string; title: string; category: "personal" | "work" | "unknown";
  start: string | null; end: string | null; location: string | null;
  status: "confirmed" | "tentative" | "cancelled" | "needs_review" | "excluded";
  flexibility: "fixed" | "flexible" | "unknown";
  evidence: Evidence[]; updatedAt: string | null; proposed: boolean;
  bufferBeforeMinutes: number | null; // null = settings default, 0..180
}
export interface Conflict {
  id: string; eventIds: [string, string]; type: "overlap" | "buffer" | "potential";
  minutes: number; gapMinutes: number | null; requiredMinutes: number | null;
  recommendedKeepId: string | null;
}
export interface Suggestion {
  id: string; conflictId: string; eventId: string;
  newStart: string; newEnd: string; reason: string;
}
export interface Result {
  events: Event[]; conflicts: Conflict[]; suggestions: Suggestion[];
  warnings: string[];
}
export interface ImportRequest { source: Source; text?: string; }
export interface ImportResponse { messages: Message[]; }
export interface AnalyzeRequest { messages: Message[]; settings: Settings; }
export interface RecomputeRequest { events: Event[]; settings: Settings; }
export interface ApplyRequest extends RecomputeRequest { suggestion: Suggestion; }
export interface ResolveRequest extends RecomputeRequest {
  conflictId: string; keepEventId: string; action: "exclude_other";
}
export type ErrorCode =
  | "INVALID_INPUT" | "STALE_SUGGESTION" | "STALE_CONFLICT"
  | "SOURCE_UNAVAILABLE" | "ANALYSIS_FAILED" | "TIMEOUT";
export interface ErrorResponse { error: { code: ErrorCode; message: string }; }
