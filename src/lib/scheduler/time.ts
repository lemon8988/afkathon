export const MIN = 60_000;
export const DAY = 24 * 60 * MIN;
const KST_OFFSET = 9 * 60 * MIN;

export const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export const ms = (iso: string) => Date.parse(iso);

/** epoch ms → "YYYY-MM-DDTHH:mm:ss+09:00" */
export const toKst = (t: number) => new Date(t + KST_OFFSET).toISOString().slice(0, 19) + "+09:00";

/** KST 기준 해당 날짜 00:00 의 epoch ms */
export function kstDayStart(t: number): number {
  const d = new Date(t + KST_OFFSET);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - KST_OFFSET;
}
