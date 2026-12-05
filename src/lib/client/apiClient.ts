import type {
  AnalyzeRequest, ApplyRequest, ErrorCode, ErrorResponse, ImportRequest, ImportResponse,
  RecomputeRequest, ResolveRequest, Result,
} from "@/lib/contract/types";
import { mockApi } from "./mock";

// Client-only codes: the server never sends these.
export type ClientErrorCode = ErrorCode | "NETWORK" | "BAD_RESPONSE";

export class ApiError extends Error {
  constructor(public code: ClientErrorCode, message: string, public status: number | null) {
    super(message);
  }
}

const TIMEOUT_MS = 35_000; // contract: analysis target 30s, plus network margin

async function post<T>(path: string, body: unknown): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    if (ctrl.signal.aborted) throw new ApiError("TIMEOUT", "처리 시간이 초과됐어요. 다시 시도해 주세요.", null);
    throw new ApiError("NETWORK", "서버에 연결하지 못했어요. 네트워크를 확인해 주세요.", null);
  } finally {
    clearTimeout(timer);
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new ApiError("BAD_RESPONSE", "서버 응답을 읽지 못했어요.", res.status);
  }
  if (!res.ok) {
    const err = (data as Partial<ErrorResponse>)?.error;
    throw new ApiError(err?.code ?? "BAD_RESPONSE", err?.message ?? "요청을 처리하지 못했어요.", res.status);
  }
  return data as T;
}

export interface Api {
  importSource(req: ImportRequest): Promise<ImportResponse>;
  analyze(req: AnalyzeRequest): Promise<Result>;
  recompute(req: RecomputeRequest): Promise<Result>;
  apply(req: ApplyRequest): Promise<Result>;
  resolve(req: ResolveRequest): Promise<Result>;
}

export const httpApi: Api = {
  importSource: (req) => post("/api/import", req),
  analyze: (req) => post("/api/analyze", req),
  recompute: (req) => post("/api/recompute", req),
  apply: (req) => post("/api/apply", req),
  resolve: (req) => post("/api/resolve", req),
};

// Mock only in development and only when explicitly enabled. Public builds always hit the real API.
export const useMock = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_USE_MOCK === "1";
export const api: Api = useMock ? mockApi : httpApi;

// Drops results of superseded calls so an older response never overwrites a newer one.
export function takeLatest() {
  let seq = 0;
  return async function run<T>(fn: () => Promise<T>): Promise<{ stale: boolean; value?: T }> {
    const mine = ++seq;
    const value = await fn();
    return mine === seq ? { stale: false, value } : { stale: true };
  };
}
