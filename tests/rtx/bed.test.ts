import { describe, expect, test } from "bun:test";
import { makeBed } from "../../src/rtx/bed";
import {
  SAMPLE_NAMES,
  sampleAccounts,
  tenAccounts,
} from "../../src/rtx/samples";
import { mergeContributions } from "../../src/lib/merge";

describe("the bed is still the graph", () => {
  test("totals, levels and dates match the merged quilt", () => {
    const accounts = sampleAccounts("weekday", "weekend");
    const bed = makeBed(accounts);
    const quilt = mergeContributions(accounts);
    expect(bed.total).toBe(quilt.total);
    expect(bed.days.map((d) => [d.date, d.count, d.level])).toEqual(
      quilt.days.map((d) => [d.date, d.count, d.level]),
    );
  });

  test("each day's split adds up to the day", () => {
    for (const d of makeBed(tenAccounts()).days)
      expect(d.split.reduce((a, b) => a + b, 0)).toBe(d.count);
  });

  test("a day sits in the column and row GitHub puts it in", () => {
    const bed = makeBed(sampleAccounts("daily"));
    expect(bed.days[0]).toMatchObject({ week: 0, weekday: 0 });
    expect(bed.days.at(-1)).toMatchObject({ week: 52, weekday: 3 });
    expect(bed.weeks).toBe(53);
  });

  test("more is never shorter, and a higher level is always taller", () => {
    for (const name of SAMPLE_NAMES) {
      const days = [...makeBed(sampleAccounts(name)).days].sort(
        (a, b) => a.count - b.count,
      );
      for (let i = 1; i < days.length; i++) {
        expect(days[i].growth).toBeGreaterThanOrEqual(days[i - 1].growth);
        if (days[i].level > days[i - 1].level)
          expect(days[i].growth).toBeGreaterThan(days[i - 1].growth);
      }
    }
  });

  test("bare soil only where nothing happened", () => {
    for (const d of makeBed(sampleAccounts("launch")).days)
      expect(d.growth > 0).toBe(d.count > 0);
  });

  test("a quiet year knows it's quiet, an empty one doesn't fall over", () => {
    expect(makeBed(sampleAccounts("daily")).quiet).toBe(0);
    expect(makeBed(sampleAccounts("quiet")).quiet).toBeGreaterThan(0.7);
    expect(makeBed(sampleAccounts("empty")).total).toBe(0);
    expect(makeBed([]).weeks).toBe(0);
  });
});
