// Pure helpers for the week calendar. Dates are "YYYY-MM-DD" KST wall-clock days.

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun
  return addDays(day, -((wd + 6) % 7));
}

/** Minutes since midnight of an ISO time with +09:00 offset. */
export const minutesOf = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));

export interface Span { id: string; s: number; e: number }

/** Side-by-side lanes for overlapping events: lane index and lane count of its overlap cluster. */
export function layoutDay(items: Span[]): Map<string, { lane: number; cols: number }> {
  const out = new Map<string, { lane: number; cols: number }>();
  const sorted = [...items].sort((a, b) => a.s - b.s || a.e - b.e);
  let cluster: string[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const id of cluster) out.get(id)!.cols = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const it of sorted) {
    if (it.s >= clusterEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= it.s);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(it.e); } else laneEnds[lane] = it.e;
    out.set(it.id, { lane, cols: 1 });
    cluster.push(it.id);
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  flush();
  return out;
}
