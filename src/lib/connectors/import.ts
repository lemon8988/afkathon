import type { ImportResponse, Source } from "@/lib/contract/types";
import { fixtureTexts } from "@/lib/contract/fixture";
import { invalid } from "@/lib/server/errors";
import { parseSource } from "./parse";

/**
 * 텍스트 → Message[].
 * Gmail/Slack 에서 text 를 생략하면 실제 계정 대신 가상 테스트 계정/채널의 메시지를 돌려준다 (공통 계약: 테스트 데이터 조회).
 * 실제 Gmail/Slack 연동은 하지 않으며, conversationId 를 `<source>-test` 로 표시해 테스트 데이터임을 구분한다.
 */
export function importSource(source: Source, text?: string): ImportResponse {
  if (text === undefined || !text.trim()) {
    if (source === "kakao") throw invalid("카카오톡 대화 내용을 입력해 주세요.");
    return { messages: parseSource(source, fixtureTexts[source]).map((m) => ({ ...m, conversationId: `${source}-test` })) };
  }
  const messages = parseSource(source, text);
  if (!messages.length) throw invalid("메시지를 찾지 못했습니다. 입력을 확인해 주세요.");
  return { messages };
}
