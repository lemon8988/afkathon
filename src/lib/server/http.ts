import type { z } from "zod";
import { ApiError, invalid } from "./errors";

const MAX_BODY = 1_000_000;

/** 공통 POST 처리: 크기 제한, JSON 파싱, 스키마 검증, 오류 계약. 원문은 로그에 남기지 않는다. */
export async function handle<S extends z.ZodType>(req: Request, schema: S, fn: (body: z.infer<S>) => unknown | Promise<unknown>) {
  try {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) throw invalid("요청이 너무 큽니다.");
    const raw = await req.text();
    if (raw.length > MAX_BODY) throw invalid("요청이 너무 큽니다.");
    let body: unknown;
    try { body = JSON.parse(raw); } catch { throw invalid(); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw invalid();
    return Response.json(await fn(parsed.data));
  } catch (e) {
    if (e instanceof ApiError) return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
    console.error("[api] unexpected error:", e instanceof Error ? e.name : typeof e);
    return Response.json({ error: { code: "ANALYSIS_FAILED", message: "처리 중 오류가 발생했습니다. 다시 시도해 주세요." } }, { status: 502 });
  }
}
