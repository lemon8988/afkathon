import { describe, expect, it } from "vitest";
import { fixtureTexts } from "@/lib/contract/fixture";
import { parseBlocks, parseKakao } from "./parse";

describe("parse", () => {
  it("카카오 fixture → 2개 메시지, 오전/날짜", () => {
    expect(parseKakao(fixtureTexts.kakao)).toEqual([
      { id: "kakao-1", source: "kakao", conversationId: "kakao", sender: "민수", text: "12월 8일 19:00~20:30 저녁 약속 확정!", timestamp: "2026-12-05T10:00:00+09:00" },
      { id: "kakao-2", source: "kakao", conversationId: "kakao", sender: "나", text: "좋아. 내 저녁 약속은 시간 변경 가능해.", timestamp: "2026-12-05T10:01:00+09:00" },
    ]);
  });
  it("카카오 오후 12시/여러 줄/파싱 불가", () => {
    const m = parseKakao("머리말\n--------------- 2026년 12월 9일 수요일 ---------------\r\n[a] [오후 12:05] 첫 줄\n둘째 줄\n[b] [오전 12:30] 밤");
    expect(m.map((x) => [x.text, x.timestamp])).toEqual([
      ["머리말", null], ["첫 줄\n둘째 줄", "2026-12-09T12:05:00+09:00"], ["밤", "2026-12-09T00:30:00+09:00"],
    ]);
  });
  it("Gmail/Slack fixture → 1개 메시지씩, 작성 시각", () => {
    const g = parseBlocks("gmail", fixtureTexts.gmail);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ id: "gmail-1", timestamp: "2026-12-05T10:10:00+09:00" });
    expect(g[0].text).toContain("보안 교육");
    const s = parseBlocks("slack", fixtureTexts.slack);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ id: "slack-1", timestamp: "2026-12-05T10:20:00+09:00" });
  });
  it("빈 줄로 블록 분리, 날짜 없는 블록은 null", () => {
    const g = parseBlocks("slack", "첫 메시지\n\n(2026-12-06 09:00 +09:00)\n둘째");
    expect(g.map((x) => [x.text, x.timestamp])).toEqual([["첫 메시지", null], ["둘째", "2026-12-06T09:00:00+09:00"]]);
  });
});
