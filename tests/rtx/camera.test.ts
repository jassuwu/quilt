import { describe, expect, test } from "bun:test";
import {
  FOOT,
  blurAt,
  eveningSun,
  ground,
  look,
  matrix,
  MARGIN,
  patchBox,
  pick,
  project,
  projectSky,
  Rail,
  reach,
  shotAt,
  somewhere,
  SWITCH,
  turned,
  toward,
  type Place,
  type Vec3,
  TURNS,
} from "../../src/rtx/place/camera";

const WINDOWS = [0.46, 0.56, 0.75, 0.9, 1, 1.2, 1.333, 1.6, 1.78, 2.2];
const weeks = 53;
const at = (height: number, week: number, place: Place) =>
  look(shotAt(height, week, place), place.aspect);

describe("above", () => {
  test("is the whole year with the margin round it, square to the picture", () => {
    for (const aspect of WINDOWS.filter((a) => a >= TURNS)) {
      const c = at(0, 52, { weeks, aspect });
      const corners: Vec3[] = [
        [-MARGIN, 0, -MARGIN],
        [weeks + MARGIN, 0, 7 + MARGIN],
      ];
      const spots = corners.map((p) => project(c, p));
      const size = [0, 1].map((k) => Math.abs(spots[0][k] - spots[1][k]));
      expect(Math.max(...size)).toBeCloseTo(1, 3);
      expect(Math.min(...size)).toBeLessThan(1.0001);
      expect((spots[0][0] + spots[1][0]) / 2).toBeCloseTo(0.5, 5);
      expect((spots[0][1] + spots[1][1]) / 2).toBeCloseTo(0.5, 5);
    }
  });
  test("held up, hangs the year down the right and leaves room for the words and the controls", () => {
    for (const aspect of WINDOWS.filter((a) => a < TURNS)) {
      const c = at(0, 52, { weeks, aspect });
      const [right, top] = project(c, [-MARGIN, 0, -MARGIN]);
      const [left, bottom] = project(c, [weeks + MARGIN, 0, 7 + MARGIN]);
      expect(right).toBeCloseTo(1, 3);
      expect(top).toBeCloseTo(0, 3);
      expect(bottom).toBeCloseTo(1 - FOOT, 3);
      expect(left).toBeGreaterThan(0.55);
    }
  });
  test("has sunday on top lying down, and today at the bottom standing up", () => {
    const wide = at(0, 52, { weeks, aspect: 1.6 });
    expect(project(wide, [5, 0, 0])[1]).toBeLessThan(
      project(wide, [5, 0, 6])[1],
    );
    expect(project(wide, [0, 0, 3])[0]).toBeLessThan(
      project(wide, [52, 0, 3])[0],
    );
    const tall = at(0, 52, { weeks, aspect: 0.46 });
    expect(project(tall, [52, 0, 3])[1]).toBeGreaterThan(
      project(tall, [0, 0, 3])[1],
    );
  });
});

describe("today", () => {
  test("has all of this week, last year and the evening sun in it", () => {
    for (const aspect of WINDOWS) {
      const c = at(1, 52, { weeks, aspect });
      for (const z of [0, 7])
        for (const x of [0, 52, 53]) {
          const [u, v] = project(c, [x, 0, z]);
          expect(u).toBeGreaterThan(0.03);
          expect(u).toBeLessThan(0.98);
          expect(v).toBeGreaterThan(0.2);
          expect(v).toBeLessThan(aspect < 0.7 ? 5 / 6 : 0.93);
        }
      const sun = eveningSun(aspect);
      const [u, v] = projectSky(c, toward(sun.bearing, sun.height));
      expect(u).toBeGreaterThan(0.4);
      expect(u).toBeLessThan(0.8);
      expect(v).toBeGreaterThan(0.07);
      expect(v).toBeLessThan(0.22);
    }
  });
  test("keeps the upper right and the lower left clear of the bed", () => {
    for (const aspect of [1.333, 1.6, 1.78, 2.2]) {
      const c = at(1, 52, { weeks, aspect });
      for (let x = 0; x <= weeks; x++) {
        const back = project(c, [x, 0.9, 0]);
        const front = project(c, [x, 0, 7]);
        expect(back[0] > 0.62 && back[1] < 0.35).toBe(false);
        expect(front[0] < 0.33 && front[1] > 0.7).toBe(false);
      }
    }
  });
});

describe("in the grass", () => {
  test("has the evening sun in it at every week, over whatever's there", () => {
    for (const aspect of WINDOWS)
      for (const tall of [() => 0, () => 1])
        for (let week = 0; week < weeks; week += 4) {
          const c = at(2, week, { weeks, aspect, tall });
          const sun = eveningSun(aspect);
          const [u, v] = projectSky(c, toward(sun.bearing, sun.height));
          expect(u).toBeGreaterThan(0.2);
          expect(u).toBeLessThan(0.45);
          expect(v).toBeGreaterThan(0.25);
          expect(v).toBeLessThan(0.6);
          expect(c.eye[1]).toBeGreaterThan(0.3);
        }
  });
  test("lies down for a bare week and doesn't jump between weeks", () => {
    const tall = (w: number) => (w < 20 ? 1 : 0);
    const place = { weeks, aspect: 1.6, tall };
    expect(at(2, 10, place).eye[1]).toBeGreaterThan(at(2, 40, place).eye[1]);
    for (let w = 0; w < 52; w += 0.05) {
      const [a, b] = [w, w + 0.05].map((k) => at(2, k, place).eye[1]);
      expect(Math.abs(a - b)).toBeLessThan(0.04);
    }
  });
});

test("a phone keeps today's week in sight all the way down", () => {
  for (const aspect of [0.46, 0.5625, 0.75])
    for (let h = 0; h <= 1; h += 0.05) {
      const c = look(shotAt(h, 52, { weeks: 53, aspect }), aspect);
      for (const z of [0.5, 6.5]) {
        const [u, v] = project(c, [52.5, 0, z]);
        expect(u).toBeWithin(0, 1.01);
        expect(v).toBeWithin(0, 1);
      }
    }
});

test("a year that's only just begun is stood at like any other", () => {
  for (const aspect of [0.46, 1.6]) {
    const place: Place = { weeks: 2, aspect };
    // from above it's the same year, with most of it still to come
    expect(shotAt(0, 1, place)).toEqual(shotAt(0, 1, { weeks: 53, aspect }));
    for (const z of [0, 7]) {
      const [u, v] = project(at(1, 1, place), [2, 0, z]);
      expect(u).toBeWithin(0, 1);
      expect(v).toBeWithin(0.5, 1);
    }
  }
});

test("the way between them never goes underground or jumps", () => {
  for (const aspect of [0.46, 1, 1.6]) {
    let last: Vec3 | null = null;
    for (let h = 0; h <= 2.0001; h += 0.005) {
      const { eye } = at(h, 30, { weeks, aspect });
      expect(eye[1]).toBeGreaterThan(0.25);
      if (last)
        expect(Math.hypot(...eye.map((v, i) => v - last![i]))).toBeLessThan(
          0.06 * Math.max(3, last[1]),
        );
      last = eye;
    }
  }
});

test("pick is the way back from project", () => {
  for (const aspect of [0.46, 1.6])
    for (const height of [0, 0.6, 1]) {
      const place = { weeks, aspect };
      const c = at(height, 52, place);
      for (const [w, d] of [
        [52, 0],
        [40, 6],
        [3, 3],
      ]) {
        const [u, v] = project(c, [w + 0.5, 0, d + 0.5]);
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        expect(pick(c, u, v, place)).toEqual([w, d]);
        const spot = ground(c, u, v)!;
        expect(spot[0]).toBeCloseTo(w + 0.5, 3);
        const box = patchBox(c, w, d);
        expect(u).toBeGreaterThan(box.x);
        expect(u).toBeLessThan(box.x + box.width);
      }
    }
});

test("pick finds tall grass in front of what's behind it, and nothing in the sky", () => {
  const place: Place = {
    weeks,
    aspect: 1.6,
    tall: (_, d) => (d === 6 ? 1 : 0),
  };
  const c = at(1, 52, place);
  const [u, v] = project(c, [50.5, 0.4, 6.5]);
  expect(pick(c, u, v, place)?.[1]).toBe(6);
  expect(pick(c, 0.9, 0.02, place)).toBeNull();
});

test("a hand touches the first grass on the way, not the ground behind it", () => {
  const place: Place = { weeks, aspect: 1.6, tall: () => 1 };
  const down = at(2, 40, place);
  const touched = reach(down, 0.5, 0.75, place)!;
  const behind = ground(down, 0.5, 0.75);
  const far = (p: [number, number]) =>
    Math.hypot(p[0] - down.eye[0], p[1] - down.eye[2]);
  expect(far(touched)).toBeLessThan(4);
  if (behind) expect(far(touched)).toBeLessThan(far(behind));
  // from above it's right under the pointer
  const up = at(0, 52, place);
  const [u, v] = project(up, [20.5, 0, 3.5]);
  const [x, z] = reach(up, u, v, place)!;
  expect(x).toBeCloseTo(20.5, 0);
  expect(z).toBeCloseTo(3.5, 0);
  expect(reach(at(1, 52, place), 0.5, 0.01, place)).toBeNull();
});

test("clip space lands where project says", () => {
  const c = at(1, 52, { weeks, aspect: 1.6 });
  const p: Vec3 = [50, 0.3, 2];
  const [u, v, w] = project(c, p);
  const m = matrix(c, 0.1, 460);
  const clip = [0, 1, 2, 3].map(
    (r) => m[r] * p[0] + m[r + 4] * p[1] + m[r + 8] * p[2] + m[r + 12],
  );
  expect(clip[3]).toBeCloseTo(w, 5);
  expect(clip[0] / clip[3] / 2 + 0.5).toBeCloseTo(u, 5);
  expect(0.5 - clip[1] / clip[3] / 2).toBeCloseTo(v, 5);
});

test("a lens is sharp at its focus and smears more the further off it", () => {
  const c = at(2, 30, { weeks, aspect: 1.6, tall: () => 1 });
  expect(blurAt(c, c.focus)).toBeCloseTo(0, 6);
  expect(blurAt(c, 0.6)).toBeGreaterThan(blurAt(c, 1.2));
  expect(blurAt(c, 60)).toBeGreaterThan(blurAt(c, 4));
});

describe("out of the page's own graph", () => {
  // Pixels on the stage: a laptop's card, and a phone's, scrolled to today.
  for (const [name, width, height, card] of [
    ["laptop", 1440, 558, { x: 393, y: 30, size: 12.74 }],
    ["phone", 390, 523, { x: -430, y: 35, size: 14 }],
  ] as const) {
    const place: Place = {
      weeks,
      aspect: width / height,
      flat: {
        x: card.x / height,
        y: card.y / height,
        size: card.size / height,
      },
    };
    const at = (t: number, x: number, z: number) => {
      const c = look(shotAt(t, weeks - 1, place), place.aspect);
      const [u, v] = project(c, [x, 0, z]);
      return [u * width, v * height];
    };
    test(`every square starts where it was drawn, ${name}`, () => {
      for (const [w, d] of [
        [0, 0],
        [20, 3],
        [52, 6],
      ]) {
        const [x, y] = at(0, w + 0.5, d + 0.5);
        expect(x).toBeCloseTo(card.x + (w + 0.5) * card.size, 3);
        expect(y).toBeCloseTo(card.y + (d + 0.5) * card.size, 3);
      }
    });
    test(`and the last weeks stay in the picture on the way, ${name}`, () => {
      for (let t = 0; t <= 1; t += 0.05) {
        const [x, y] = at(t, weeks - 3, 3.5);
        expect(x).toBeGreaterThan(width * 0.3);
        expect(x).toBeLessThan(width);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(height * 0.95);
      }
    });
  }
});

describe("the rail", () => {
  const run = (rail: Rail, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) rail.step(1 / 60);
  };
  test("a switch: mostly there in under a second, and back in less", () => {
    const rail = new Rail("today", 52, weeks);
    rail.open();
    expect(rail.height).toBe(0);
    expect(rail.view).toBe("today");
    run(rail, 0.8);
    expect(rail.height).toBeGreaterThan(0.7);
    run(rail, SWITCH.on - 0.7);
    expect(rail.height).toBe(1);
    expect(rail.moving).toBe(false);
    rail.close();
    run(rail, SWITCH.off + 0.05);
    expect(rail.height).toBe(0);
    expect(rail.moving).toBe(false);
  });
  test("stays where a nudge leaves it, and never gets to the flat graph", () => {
    const rail = new Rail("today", 20, weeks);
    rail.slide(0.7, -3);
    run(rail, 5);
    expect(rail.height).toBeCloseTo(1.7, 2);
    expect(rail.heading).toBe(17);
    expect(rail.moving).toBe(false);
    rail.slide(-3, 0);
    run(rail, 5);
    expect(rail.height).toBeCloseTo(1, 2);
  });
  test("cuts when it should keep calm, and stays in the year", () => {
    const rail = new Rail("above", 0, weeks, true);
    rail.open();
    expect(rail.height).toBe(1);
    rail.go("in", 99);
    expect(rail.height).toBe(2);
    expect(rail.week).toBe(52);
  });
});

test("looking round keeps the lens on the same thing, and out of the grass", () => {
  const grow = 0.8;
  for (const aspect of [0.5, 1.6, 2.6])
    for (const height of [1, 1.5, 2]) {
      const place = { weeks: 53, aspect, tall: () => grow };
      const shot = shotAt(height, 30, place);
      expect(turned(shot, { yaw: 0, pitch: 0 }, place)).toBe(shot);
      let was = look(turned(shot, { yaw: 0, pitch: -0.5 }, place), aspect);
      for (let yaw = 0; yaw < 6.3; yaw += 0.02) {
        const c = look(turned(shot, { yaw, pitch: -0.5 }, place), aspect);
        const [u, v] = project(c, shot.target);
        expect(u).toBeCloseTo(0.5, 6);
        expect(v).toBeCloseTo(0.5, 6);
        const [x, y, z] = c.eye;
        const over = x > 1 && x < 52 && z > 1 && z < 6;
        if (yaw > 0.4 && over) expect(y).toBeGreaterThan(grow * c.grow);
        expect(y).toBeGreaterThan(0.1);
        // and it glides
        const step = Math.hypot(...c.eye.map((e, i) => e - was.eye[i]));
        expect(step).toBeLessThan(0.12 * shot.distance);
        was = c;
      }
    }
});

test("a bare year is knelt in where something grew, a full one where you were", () => {
  for (const aspect of [0.46, 1, 1.6, 2.2]) {
    const lone = (week: number, weekday: number) =>
      week === 20 && weekday === 1 ? 0.3 : 0;
    const place = { weeks: 53, aspect, tall: lone };
    const at = somewhere(52, place);
    const c = look(shotAt(2, at, place), aspect);
    const [x, y, far] = project(c, [20.5, 0.1, 1.5]);
    for (const v of [x, y]) expect(Math.abs(v - 0.5)).toBeLessThan(0.45);
    // and near enough to be what it's about
    expect(far).toBeGreaterThan(1);
    expect(far).toBeLessThan(5);
    expect(Math.abs(far - c.focus)).toBeLessThan(1);

    const full = { ...place, tall: () => 0.5 };
    expect(somewhere(33, full)).toBe(33);
    expect(somewhere(33, { ...place, tall: () => 0 })).toBe(33);
  }
});

test("the grass in front of you is from the week the caption says you're in", () => {
  // nothing since a busy few days in october, but for one small monday
  const grew: Record<string, number> = {
    "39,5": 1,
    "39,6": 1.08,
    "40,0": 0.9,
    "52,1": 0.19,
  };
  const tall = (w: number, d: number) => grew[`${w},${d}`] ?? 0;
  for (const aspect of WINDOWS) {
    const place: Place = { weeks, aspect, tall };
    expect(somewhere(52, place)).toBe(39);
    // a week with one small thing in it is about that
    const c = at(2, 52, place);
    const [x, y, far] = project(c, [52.5, 0.1, 1.5]);
    for (const v of [x, y]) expect(Math.abs(v - 0.5)).toBeLessThan(0.45);
    expect(far).toBeLessThan(4);
    // and where nothing grew you're still there, not off where something did
    for (let w = 43; w < 52; w++) {
      expect(at(2, w, place).eye[0]).toBeGreaterThan(w - 0.7);
      const [, , off] = project(at(2, w, place), [39.5, 0.1, 6.5]);
      expect(off).toBeGreaterThan(w - 39.5 - 3);
    }
  }
});
