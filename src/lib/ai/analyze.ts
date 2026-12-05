import Anthropic from "@anthropic-ai/sdk";
import type { Message, Result, Settings } from "@/lib/contract/types";
import { compute } from "@/lib/scheduler/compute";
import { mergeEvents } from "@/lib/scheduler/merge";
import { ApiError } from "@/lib/server/errors";
import { ANALYZE_TIMEOUT_MS, claudeExtract, type Extractor } from "./extract";

/** 추출(LLM) → 통합(코드) → 충돌/추천(코드). 실패는 가짜 성공 없이 오류로 반환 */
export async function analyze(messages: Message[], settings: Settings, extract: Extractor = claudeExtract,
  timeoutMs = ANALYZE_TIMEOUT_MS): Promise<Result> {
  const controller = new AbortController();
  const timedOut = new ApiError(504, "TIMEOUT", "분석 시간이 초과되었습니다. 다시 시도해 주세요.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(timedOut);
      controller.abort();
    }, timeoutMs);
  });
  try {
    const mentions = await Promise.race([extract(messages, controller.signal), timeout]);
    const { events, warnings } = mergeEvents(mentions, messages);
    const untimed = messages.some((m) => m.timestamp === null)
      ? ["작성 시각을 알 수 없는 메시지가 있어 상대 날짜는 확인이 필요합니다."] : [];
    return compute(events, settings, [...untimed, ...warnings]);
  } catch (e) {
    if (controller.signal.aborted) throw timedOut;
    if (e instanceof ApiError) throw e;
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new ApiError(504, "TIMEOUT", "분석 시간이 초과되었습니다. 다시 시도해 주세요.");
    console.error("[analyze] extraction failed:", e instanceof Error ? e.name : typeof e);
    throw new ApiError(502, "ANALYSIS_FAILED", "일정을 분석하지 못했습니다. 다시 시도해 주세요.");
  } finally {
    clearTimeout(timer);
  }
}
