import { describe, expect, test } from "bun:test";
import { makeBed } from "../../src/rtx/bed";
import { GRASSES } from "../../src/rtx/kinds";
import { layGarden } from "../../src/rtx/place/garden";
import { sampleAccounts, tenAccounts } from "../../src/rtx/samples";
import { BLADE, KINDS, canopyHeight, plant } from "../../src/rtx/webgl/plant";

const bed = makeBed(sampleAccounts("weekday", "weekend"));
const grow = (sources: Parameters<typeof makeBed>[0], thin?: number) => {
  const made = makeBed(sources);
  return plant(made, layGarden(made), thin);
};

describe("planting", () => {
  const planting = plant(bed, layGarden(bed));
  const kindAt = (i: number) => Math.floor(planting.blades[i * BLADE + 9] % 16);

  test("the kinds are the page's, in the page's order", () => {
    expect(KINDS.map((k) => k.id)).toEqual(GRASSES.map((g) => g.id));
  });

  test("a bare day grows nothing taller than litter", () => {
    for (const p of planting.patches)
      if (!p.day.count) {
        expect(p.top).toBe(0);
        expect(p.blades[1]).toBeLessThan(12);
      }
  });

  test("more is never shorter", () => {
    const days = [...bed.days].sort((a, b) => a.count - b.count);
    for (let i = 1; i < days.length; i++)
      expect(canopyHeight(days[i].growth)).toBeGreaterThanOrEqual(
        canopyHeight(days[i - 1].growth),
      );
  });

  test("whose grass it is follows the day's real split", () => {
    // how many, against how thickly it grows: the ground each account covers
    const ground = [0, 0];
    const real = [0, 0];
    for (const p of planting.patches) {
      const total = p.day.split.reduce((a, b) => a + b, 0);
      if (!total) continue;
      const covers = [0, 0];
      for (let i = p.blades[0]; i < p.blades[0] + p.blades[1]; i++)
        covers[kindAt(i)] += 1 / KINDS[kindAt(i)].dense;
      const sum = covers[0] + covers[1];
      covers.forEach((c, k) => (ground[k] += c / sum));
      p.day.split.forEach((c, k) => (real[k] += c / total));
    }
    expect(ground[0] / (ground[0] + ground[1])).toBeCloseTo(
      real[0] / (real[0] + real[1]),
      1,
    );
  });

  test("nothing grows between the bricks and the grass", () => {
    for (const p of planting.wild) {
      const inside = p.x > -1 && p.x < bed.weeks + 1 && p.z > -1 && p.z < 8;
      expect(inside).toBe(false);
    }
  });

  test("the hard beds plant too", () => {
    for (const sources of [
      sampleAccounts("empty"),
      sampleAccounts("once"),
      sampleAccounts("quiet"),
      tenAccounts(),
    ]) {
      const p = grow(sources, 0.3);
      const used = p.blades.subarray(0, p.bladeCount * BLADE);
      expect(used.every(Number.isFinite)).toBe(true);
      const parts = p.parts.subarray(0, p.partCount * 8);
      expect(parts.every(Number.isFinite)).toBe(true);
    }
  });
});
