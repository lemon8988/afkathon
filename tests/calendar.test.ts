import { describe, expect, it } from "vitest";
import { addDays, layoutDay, minutesOf, weekStart } from "../src/components/calendar";

describe("calendar helpers", () => {
  it("finds Monday and crosses month ends", () => {
    expect(weekStart("2026-12-08")).toBe("2026-12-07"); // Tue -> Mon
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // Sun -> previous Mon
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("reads KST wall-clock minutes", () => {
    expect(minutesOf("2026-12-08T18:30:00+09:00")).toBe(1110);
  });

  it("puts overlapping events side by side and separate ones full width", () => {
    const l = layoutDay([
      { id: "a", s: 600, e: 720 },
      { id: "b", s: 660, e: 690 },
      { id: "c", s: 700, e: 760 }, // reuses b's lane inside a's cluster
      { id: "d", s: 800, e: 860 },
    ]);
    expect(l.get("a")).toEqual({ lane: 0, cols: 2 });
    expect(l.get("b")).toEqual({ lane: 1, cols: 2 });
    expect(l.get("c")).toEqual({ lane: 1, cols: 2 });
    expect(l.get("d")).toEqual({ lane: 0, cols: 1 });
  });
});
