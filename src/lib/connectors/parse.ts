import type { Message, Source } from "@/lib/contract/types";

const pad = (n: number | string) => String(n).padStart(2, "0");
const DATE_LINE = /^-+\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*?-+\s*$/;
const MSG_LINE = /^\[([^\]]+)\]\s*\[(오전|오후)\s*(\d{1,2}):(\d{2})\]\s?(.*)$/;

/** 카카오톡 PC 한국어 TXT. 여러 줄은 직전 메시지에 연결, 파싱 불가 줄은 timestamp=null 로 유지 */
export function parseKakao(text: string): Message[] {
  const out: Message[] = [];
  let date: string | null = null;
  let last: Message | null = null;
  const push = (sender: string, body: string, timestamp: string | null) => {
    last = { id: `kakao-${out.length + 1}`, source: "kakao", conversationId: "kakao", sender, text: body, timestamp };
    out.push(last);
  };

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const d = line.match(DATE_LINE);
    if (d) { date = `${d[1]}-${pad(d[2])}-${pad(d[3])}`; last = null; continue; }
    const m = line.match(MSG_LINE);
    if (m) {
      let h = Number(m[3]) % 12;
      if (m[2] === "오후") h += 12;
      push(m[1], m[5], date ? `${date}T${pad(h)}:${m[4]}:00+09:00` : null);
      continue;
    }
    if (!line.trim()) continue;
    if (last) (last as Message).text += `\n${line}`;
    else push("", line, null);
  }
  return out;
}

const HEADER = /^\(?\s*(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*(Z|[+-]\d{2}:?\d{2})?\s*\)?$/;

/** Gmail/Slack 붙여넣기: 빈 줄 또는 '---' 로 구분한 블록 하나가 메시지 하나. 첫 줄이 날짜면 작성 시각 */
export function parseBlocks(source: Exclude<Source, "kakao">, text: string): Message[] {
  const blocks = text.replace(/\r\n?/g, "\n").split(/\n\s*(?:-{3,}\s*)?\n|\n-{3,}\n/).map((b) => b.trim()).filter(Boolean);
  const out: Message[] = [];
  let pending: string | null = null;
  for (const block of blocks) {
    const lines = block.split("\n");
    const h = lines[0].trim().match(HEADER);
    let timestamp: string | null = pending;
    pending = null;
    if (h) {
      const off = !h[4] || h[4] === "Z" ? "+09:00" : h[4].includes(":") ? h[4] : `${h[4].slice(0, 3)}:${h[4].slice(3)}`;
      timestamp = `${h[1]}T${pad(h[2])}:${h[3]}:00${off}`;
      lines.shift();
    }
    const body = lines.join("\n").trim();
    if (!body) { pending = timestamp; continue; }
    out.push({ id: `${source}-${out.length + 1}`, source, conversationId: source, sender: "", text: body, timestamp });
  }
  return out;
}

export function parseSource(source: Source, text: string): Message[] {
  return source === "kakao" ? parseKakao(text) : parseBlocks(source, text);
}
