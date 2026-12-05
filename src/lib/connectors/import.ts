import type { ImportResponse, Source } from "@/lib/contract/types";
import { ApiError, invalid } from "@/lib/server/errors";
import { parseSource } from "./parse";

/** 텍스트 → Message[]. Gmail/Slack 자동 조회는 아직 연결되지 않았으므로 텍스트가 없으면 명확히 실패한다 */
export function importSource(source: Source, text?: string): ImportResponse {
  if (text === undefined || !text.trim()) {
    if (source === "kakao") throw invalid("카카오톡 대화 내용을 입력해 주세요.");
    throw new ApiError(502, "SOURCE_UNAVAILABLE", "자동 조회가 아직 연결되지 않았습니다. 메시지를 붙여넣어 주세요.");
  }
  const messages = parseSource(source, text);
  if (!messages.length) throw invalid("메시지를 찾지 못했습니다. 입력을 확인해 주세요.");
  return { messages };
}
