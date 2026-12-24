import { describe, expect, test } from "bun:test";
import { makeBed, type Bed } from "../../src/rtx/bed";
import {
  bestWeek,
  block,
  groundAt,
  HALF,
  layGarden,
  longest,
  monthStarts,
  packBlocks,
  packPlots,
  packPosts,
  packSigns,
  packSmall,
  plateOf,
  short,
  showSigns,
  STRIDE,
  type Garden,
  type Seen,
} from "../../src/rtx/place/garden";
import { layAtlas } from "../../src/rtx/place/signs";
import {
  SAMPLE_NAMES,
  sampleAccount,
  sampleAccounts,
  tenAccounts,
} from "../../src/rtx/samples";

const beds: Record<string, Bed> = {
  ...Object.fromEntries(
    SAMPLE_NAMES.map((n) => [n, makeBed(sampleAccounts(n))]),
  ),
  two: makeBed(sampleAccounts("weekday", "weekend")),
  ten: makeBed(tenAccounts()),
};
const each = Object.entries(beds);

const days = (n: number, from: string, count: (i: number) => number) => ({
  username: "someone",
  days: Array.from({ length: n }, (_, i) => ({
    date: new Date(Date.parse(from) + i * 86_400_000)
      .toISOString()
      .slice(0, 10),
    count: count(i),
    level: 0 as const,
  })),
});

/** Every number in there, however deep. */
function numbers(v: unknown): number[] {
  if (typeof v === "number") return [v];
  if (v instanceof Map) return [...v.values()].flatMap(numbers);
  if (ArrayBuffer.isView(v)) return [...(v as Float32Array)];
  if (v && typeof v === "object") return Object.values(v).flatMap(numbers);
  return [];
}

const standing = (g: Garden) => g.signs.filter((s) => s.when === "standing");
const lying = (g: Garden) => g.signs.filter((s) => s.when === "above");
const words = (g: Garden, kind: string) =>
  standing(g)
    .filter((s) => s.kind === kind)
    .map((s) => s.lines.map((l) => l.text).join(" "));

describe("a garden", () => {
  test.each(each)("%s is the same every time and has no holes", (_, bed) => {
    for (const tall of [false, true]) {
      const g = layGarden(bed, { tall });
      expect(numbers(g).every(Number.isFinite)).toBe(true);
      expect(layGarden(bed, { tall })).toEqual(g);
    }
  });

  test.each(each)("%s is cheap enough to draw", (_, bed) => {
    const g = layGarden(bed);
    expect(g.blocks.length).toBeLessThan(600);
    expect(g.small.length).toBeLessThan(700);
    expect(g.signs.length).toBeLessThan(60);
  });

  test("a bed with no days is no garden", () => {
    const g = layGarden(makeBed([]));
    expect(g.blocks).toEqual([]);
    expect(g.signs).toEqual([]);
    expect(g.posts).toEqual([]);
    expect(g.thread.length).toBe(0);
    expect(packPlots(g)[0]).toBe(-1);
  });
});

describe("the edging", () => {
  test("has a brick to a week down both sides, pale where a month starts", () => {
    const g = layGarden(beds.two);
    for (const near of [true, false]) {
      const side = g.blocks.filter(
        (b) =>
          (b.kind === "brick" || b.kind === "month") &&
          Math.abs(b.turn) < 0.2 &&
          b.x > 0 &&
          b.x < beds.two.weeks &&
          b.z > 3.5 === near,
      );
      expect(side.length).toBe(beds.two.weeks);
      expect(
        side.filter((b) => b.kind === "month").map((b) => Math.floor(b.x)),
      ).toEqual(monthStarts(beds.two).map((m) => m.week));
    }
  });

  test("closes at every corner", () => {
    const g = layGarden(beds.two);
    const bricks = g.blocks.filter((b) => b.kind === "brick");
    for (const x of [-0.2, g.weeks + 0.2])
      for (const z of [-0.2, 7.2])
        expect(bricks.some((b) => Math.hypot(b.x - x, b.z - z) < 0.06)).toBe(
          true,
        );
  });

  test("nothing stands on a plot but clods, and those only on bare ones", () => {
    for (const [, bed] of each) {
      const g = layGarden(bed);
      for (const b of g.blocks) {
        const inside = b.x > 0 && b.x < g.weeks && b.z > 0 && b.z < 7;
        expect(inside).toBe(b.kind === "clod");
        if (b.kind === "clod")
          expect(
            g.plots.get(Math.floor(b.x) * 7 + Math.floor(b.z))?.growth,
          ).toBe(0);
      }
    }
  });

  test("a brick doesn't change when the year moves on", () => {
    const now = layGarden(makeBed([days(300, "2025-06-01", () => 3)]));
    const later = layGarden(makeBed([days(301, "2025-06-01", () => 3)]));
    expect(later.blocks[0]).toEqual(now.blocks[0]);
  });

  test("the block closes round its corners", () => {
    const { points, index } = block(6);
    expect(Math.max(...points)).toBe(1);
    expect(Math.min(...points)).toBe(-1);
    expect(Math.max(...index)).toBe(points.length / 3 - 1);
    // every triangle faces out
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) =>
        [0, 1, 2].map((j) => points[index[i + k] * 3 + j]),
      );
      const u = b.map((v, k) => v - a[k]);
      const w = c.map((v, k) => v - a[k]);
      const n = [
        u[1] * w[2] - u[2] * w[1],
        u[2] * w[0] - u[0] * w[2],
        u[0] * w[1] - u[1] * w[0],
      ];
      const out = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
      expect(out).toBeGreaterThan(0);
    }
  });
});

describe("the signs", () => {
  test("a year that's over ends on 31 december, not today", () => {
    const year = (from: string, days: number) =>
      makeBed([
        {
          username: "a",
          days: Array.from({ length: days }, (_, i) => ({
            date: new Date(Date.parse(from) + i * 864e5)
              .toISOString()
              .slice(0, 10),
            count: 1,
            level: 1 as const,
          })),
        },
      ]);
    expect(words(layGarden(year("2025-01-01", 365)), "today")).toEqual([
      "31 dec wed",
    ]);
    expect(words(layGarden(year("2027-01-01", 10)), "today")).toEqual([
      "today sun",
    ]);
  });

  test("months in order, all seven weekdays, and today on today", () => {
    const g = layGarden(beds.two);
    expect(words(g, "month")).toEqual(
      "jan feb mar apr may jun jul aug sep oct nov dec".split(" "),
    );
    const last = beds.two.days[beds.two.days.length - 1];
    expect(words(g, "weekday").length).toBe(6);
    expect(words(g, "today")).toEqual([
      `today ${"sun mon tue wed thu fri sat".split(" ")[last.weekday]}`,
    ]);
    expect(standing(g).find((s) => s.kind === "today")?.z).toBe(
      last.weekday + 0.5,
    );
  });

  test("say the best week and the longest streak, and get them right", () => {
    const bed = makeBed([
      days(200, "2026-01-01", (i) =>
        i >= 40 && i < 71 ? 4 : i === 90 ? 99 : i % 9 ? 0 : 1,
      ),
    ]);
    const g = layGarden(bed);
    const best = bestWeek(bed)!;
    expect(words(g, "best")).toEqual([`${best.count} best week`]);
    expect(words(g, "streak")).toEqual(["31 days in a row"]);
    const run = longest(bed)!;
    expect(run.from.date).toBe("2026-02-10");
    expect(run.to.date).toBe("2026-03-12");
  });

  test("a tie goes to the later streak", () => {
    const bed = makeBed([
      days(60, "2026-01-01", (i) =>
        (i > 3 && i < 9) || (i > 30 && i < 36) ? 1 : 0,
      ),
    ]);
    expect(longest(bed)?.from.date).toBe("2026-02-01");
  });

  test("long numbers stay short", () => {
    expect([7, 958, 12_345, 123_456, 999_600, 2_340_000].map(short)).toEqual([
      "7",
      "958",
      "12,345",
      "123k",
      "1.0m",
      "2.3m",
    ]);
    const g = layGarden(makeBed([days(368, "2025-12-21", () => 88_888)]));
    expect(words(g, "best")).toEqual(["622k best week"]);
    // a patch and a half is as wide as a sign gets
    for (const s of standing(g))
      expect(plateOf(s.lines).wide * s.em).toBeLessThan(1.6);
  });

  test("a quiet year says when, and doesn't brag", () => {
    const once = layGarden(beds.once);
    expect(words(once, "date")).toEqual(["11 may"]);
    expect(words(once, "best")).toEqual([]);
    expect(words(once, "streak")).toEqual([]);
    const quiet = layGarden(beds.quiet);
    expect(words(quiet, "date").length).toBe(8);
    expect(words(quiet, "best")).toEqual([]);
    expect(words(layGarden(beds.empty), "date")).toEqual([]);
  });

  test("lying ones are where GitHub has them, or turned for a phone", () => {
    const wide = lying(layGarden(beds.two));
    expect(
      wide.filter((s) => s.kind === "weekday").map((s) => s.lines[0].text),
    ).toEqual(["mon", "wed", "fri"]);
    expect(wide.every((s) => s.x < 0 || s.z < 0)).toBe(true);
    const tall = lying(layGarden(beds.two, { tall: true }));
    expect(
      tall.filter((s) => s.kind === "weekday").map((s) => s.lines[0].text),
    ).toEqual(["m", "w", "f"]);
    expect(tall.every((s) => s.x > 53 || s.z > 7)).toBe(true);
  });

  test("a year that starts on a wednesday", () => {
    const bed = makeBed([days(365, "2025-07-16", (i) => (i % 3 ? 2 : 0))]);
    const g = layGarden(bed);
    expect(g.plots.has(2)).toBe(false);
    expect(g.plots.has(3)).toBe(true);
    expect(packPlots(g)[2 * STRIDE.plot]).toBe(-1);
    // july has two whole weeks of its own there, too few to be named twice
    const months = monthStarts(bed);
    expect(months.every((m, i) => !i || m.week - months[i - 1].week >= 3)).toBe(
      true,
    );
    expect(new Set(months.map((m) => m.week)).size).toBe(months.length);
  });
});

describe("the two signs that brag", () => {
  test("stand by what they're about, whatever the year", () => {
    for (const [, bed] of each)
      for (const tall of [false, true]) {
        const { signs } = layGarden(bed, { tall });
        const best = signs.find((s) => s.kind === "best");
        if (best)
          expect(Math.abs(best.x - bestWeek(bed)!.week - 0.5)).toBeLessThan(2);
        const streak = signs.find((s) => s.kind === "streak");
        if (!streak) continue;
        const { from, to } = longest(bed)!;
        expect(streak.x).toBeGreaterThan(from.week - 2);
        expect(streak.x).toBeLessThan(to.week + 3);
      }
  });

  test("keep out of each other's way when the best week ends the streak", () => {
    const bed = makeBed([
      days(365, "2025-07-13", (i) =>
        i < 180 || i > 300 ? (i % 2 ? 1 : 0) : i > 290 ? 60 : 3,
      ),
    ]);
    for (const tall of [false, true]) {
      const { signs } = layGarden(bed, { tall });
      const [best, streak] = ["best", "streak"].map(
        (k) => signs.find((s) => s.kind === k)!,
      );
      expect(Math.abs(best.x - streak.x)).toBeGreaterThan(4);
    }
  });
});

describe("a year with next to nothing in it", () => {
  const dates = (bed: Bed) =>
    layGarden(bed).signs.filter((s) => s.kind === "date");

  test("what grew has its date beside it, not in front of it", () => {
    for (let weekday = 0; weekday < 7; weekday++) {
      // 2025-07-13 is a sunday
      const bed = makeBed([
        days(365, "2025-07-13", (i) => (i === 70 + weekday ? 3 : 0)),
      ]);
      const [sign, ...rest] = dates(bed);
      expect(rest).toEqual([]);
      expect(sign.lines[0].text).toBe(`${21 + weekday} sep`);
      expect(Math.floor(sign.z)).not.toBe(weekday);
      // in the bed, not on the edging
      expect(sign.z).toBeGreaterThan(0);
      expect(sign.z).toBeLessThan(7);
    }
  });

  test("a lone day's sign is as big as a month's", () => {
    const g = layGarden(beds.once);
    const em = (kind: string) => g.signs.find((s) => s.kind === kind)!.em;
    expect(em("date")).toBeGreaterThan(em("month") * 0.9);
    expect(dates(beds.quiet)[0].em).toBeLessThan(em("month"));
  });

  test("nothing at all: no dates, nothing to brag about, still a garden", () => {
    const g = layGarden(beds.empty);
    expect(dates(beds.empty)).toEqual([]);
    const kinds = new Set(g.signs.map((s) => s.kind));
    expect([...kinds].sort()).toEqual(["month", "today", "weekday"]);
    expect(g.thread.length).toBe(0);
    expect(g.plots.size).toBe(beds.empty.days.length);
  });
});

describe("which signs to show", () => {
  /** Looking along the bed from above today, a plain pinhole. */
  const from =
    (ex: number, ey: number, ez: number, px: number) =>
    (x: number, y: number, z: number): Seen | null => {
      const far = ex - x;
      if (far <= 0.1) return null;
      const scale = px / far;
      return {
        x: 700 + (ez - z) * scale,
        y: 200 + (ey - y) * scale,
        scale,
        far: Math.hypot(far, ey - y, ez - z),
      };
    };
  const g = layGarden(beds.two);
  const eye = from(g.weeks + 9, 5, 12, 1100);

  test("none on top of another, and the ones that matter stay", () => {
    const shown = showSigns(g.signs, 0, eye);
    const on = g.signs.flatMap((s, i) => (shown[i * 2] > 0 ? [i] : []));
    const box = (i: number) => {
      const s = g.signs[i];
      const p = eye(s.x, 0, s.z)!;
      const k = (s.em * p.scale * shown[i * 2 + 1]) / 2;
      const { wide, high } = plateOf(s.lines);
      const y = p.y - s.stake * p.scale * shown[i * 2 + 1] - high * k;
      return [p.x - wide * k, y - high * k, p.x + wide * k, y + high * k];
    };
    for (const a of on)
      for (const b of on) {
        if (a >= b) continue;
        const [p, q] = [box(a), box(b)];
        const between = Math.max(
          p[0] - q[2],
          q[0] - p[2],
          p[1] - q[3],
          q[1] - p[3],
        );
        // a gap you can see, or two plates read as one
        expect(between).toBeGreaterThan(3);
      }
    const kinds = on.map((i) => g.signs[i].kind);
    expect(kinds).toContain("today");
    expect(kinds.filter((k) => k === "weekday").length).toBe(6);
    expect(on.every((i) => g.signs[i].when === "standing")).toBe(true);
  });

  test("what is shown can be read, in a small window too", () => {
    for (const px of [420, 600, 900, 1500]) {
      const see = from(g.weeks + 11, 6, 6, px);
      const shown = showSigns(g.signs, 0, see);
      g.signs.forEach((s, i) => {
        if (shown[i * 2] < 0.5) return;
        const em = s.em * see(s.x, 0, s.z)!.scale * shown[i * 2 + 1];
        expect(em).toBeGreaterThan(8);
      });
    }
  });

  test("too small to read is not shown at all", () => {
    const tiny = showSigns(g.signs, 0, from(g.weeks + 60, 5, 12, 300));
    expect(g.signs.every((_, i) => tiny[i * 2] === 0)).toBe(true);
  });

  test("from above only the lying ones are left", () => {
    const flat = (x: number, _y: number, z: number): Seen => ({
      x: 80 + x * 22,
      y: 80 + z * 22,
      scale: 22,
      far: 300,
    });
    const shown = showSigns(g.signs, 1, flat);
    g.signs.forEach((s, i) =>
      expect(shown[i * 2] > 0).toBe(s.when === "above"),
    );
  });

  test("a near thing doesn't flicker", () => {
    // step back slowly until something goes, then come a hair nearer again
    let was = showSigns(g.signs, 0, eye);
    let flips = 0;
    for (let i = 0; i < 400; i++) {
      const back = 9 + Math.sin(i * 1.7) * 0.004;
      const now = showSigns(g.signs, 0, from(g.weeks + back, 5, 12, 1100), was);
      for (let k = 0; k < now.length; k += 2)
        if (now[k] > 0.5 !== was[k] > 0.5) flips++;
      was = now;
    }
    expect(flips).toBeLessThan(4);
  });
});

describe("the thread", () => {
  test("runs from the streak's first day to its last", () => {
    const g = layGarden(beds.daily);
    const { from, to } = longest(beds.daily)!;
    const n = g.thread.length / 4;
    expect(g.posts[0].x).toBeCloseTo(from.week + from.weekday / 7);
    expect(g.posts[g.posts.length - 1].x).toBeCloseTo(
      to.week + (to.weekday + 1) / 7,
    );
    expect(g.posts.filter((p) => p.end).length).toBe(2);
    for (let i = 1; i < n; i++) {
      expect(g.thread[i * 4]).toBeGreaterThan(g.thread[i * 4 - 4]);
      expect(g.thread[i * 4 + 3]).toBeGreaterThan(g.thread[i * 4 - 1]);
      expect(g.thread[i * 4 + 1]).toBeGreaterThan(0.05);
    }
  });
});

describe("small things", () => {
  test("nothing that grows is on a day that didn't", () => {
    for (const [, bed] of each) {
      const grew = new Set(
        bed.days.filter((d) => d.count).map((d) => d.week * 7 + d.weekday),
      );
      for (const s of layGarden(bed).small)
        if (s.tall > 0)
          expect(grew.has(Math.floor(s.x) * 7 + Math.floor(s.z))).toBe(true);
    }
  });

  test("a quiet year flowers, once for each day", () => {
    const g = layGarden(beds.quiet);
    expect(g.small.filter((s) => s.kind === "bloom").length).toBe(
      beds.quiet.activeDays,
    );
    expect(layGarden(beds.daily).small.some((s) => s.kind === "bloom")).toBe(
      false,
    );
  });

  test("leaves are few, big enough to have a shape, and dull", () => {
    for (const [, bed] of each) {
      const leaves = layGarden(bed).small.filter((s) => s.kind === "leaf");
      // less than one to four days, or bare soil is all litter
      expect(leaves.length).toBeLessThan(bed.days.length / 4);
      for (const { size, colour } of leaves) {
        expect(size).toBeGreaterThanOrEqual(0.15);
        // as light as pale earth at most: they lie in the light, they aren't one
        const [r, g, b] = colour;
        expect(0.21 * r + 0.72 * g + 0.07 * b).toBeLessThan(0.17);
      }
    }
  });

  test("leaves are autumn's and petals are spring's", () => {
    const g = layGarden(beds.two);
    const months = (kind: string) =>
      new Set(
        g.small
          .filter((s) => s.kind === kind && s.z > 0 && s.z < 7)
          .map((s) => {
            const d = beds.two.days.find(
              (d) => d.week === Math.min(52, Math.max(0, Math.floor(s.x))),
            )!;
            return Number(d.date.slice(5, 7));
          }),
      );
    expect([...months("leaf")].every((m) => m >= 9 && m <= 12)).toBe(true);
    expect([...months("petal")].every((m) => m >= 3 && m <= 6)).toBe(true);
    expect(months("leaf").size).toBeGreaterThan(1);
  });
});

describe("the ground", () => {
  test("plots stand over the paths, and there's no step at the bed's edge", () => {
    const g = layGarden(beds.empty);
    const path = groundAt(g, 20, 3);
    const top = groundAt(g, 20.5, 3.5);
    expect(path).toBeLessThan(0);
    expect(top - path).toBeGreaterThan(0.06);
    expect(groundAt(g, 20.5, 40)).toBeCloseTo(0);
    let was = groundAt(g, 20.5, 6.5);
    for (let z = 6.5; z < 8; z += 0.005) {
      const now = groundAt(g, 20.5, z);
      expect(Math.abs(now - was)).toBeLessThan(0.012);
      was = now;
    }
    expect(HALF).toBeLessThan(0.5);
  });
});

describe("for the graphics card", () => {
  test.each(each)("%s packs into whole things", (_, bed) => {
    const g = layGarden(bed);
    const atlas = layAtlas(g.signs);
    for (const [packed, stride, n] of [
      [packBlocks(g.blocks), STRIDE.block, g.blocks.length],
      [packPosts(g.posts), STRIDE.post, g.posts.length],
      [packSmall(g.small), STRIDE.small, g.small.length],
      [packSigns(g.signs, atlas), STRIDE.sign, g.signs.length],
      [packPlots(g), STRIDE.plot, bed.weeks * 7],
    ] as const) {
      expect(packed.length).toBe(stride * n);
      expect(stride % 4).toBe(0);
      expect(packed.every(Number.isFinite)).toBe(true);
    }
  });

  test("no two faces share a spot in the atlas, and the same words do", () => {
    const g = layGarden(beds.daily, { tall: true });
    const { cells, width, height } = layAtlas(g.signs);
    const by = new Map<string, string>();
    const boxes = new Map<string, number[]>();
    g.signs.forEach((s, i) => {
      const c = [...cells.slice(i * 4, i * 4 + 4)];
      const key = JSON.stringify(s.lines);
      expect(by.get(key) ?? c.join()).toBe(c.join());
      by.set(key, c.join());
      boxes.set(c.join(), [
        c[0] * width,
        c[1] * height,
        (c[0] + c[2]) * width,
        (c[1] + c[3]) * height,
      ]);
      expect(c[0] + c[2]).toBeLessThanOrEqual(1);
      expect(c[1] + c[3]).toBeLessThanOrEqual(1);
    });
    const all = [...boxes.values()];
    expect(all.length).toBe(by.size);
    for (const a of all)
      for (const b of all)
        if (a !== b)
          expect(
            a[2] <= b[0] || a[0] >= b[2] || a[3] <= b[1] || a[1] >= b[3],
          ).toBe(true);
  });
});

test("a sample account is what it says", () => {
  // the dates on signs are only right if this one stays where it is
  expect(sampleAccount("once").days[141].date).toBe("2026-05-11");
});
