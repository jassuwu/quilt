import { describe, expect, test } from "bun:test";
import {
  eveningSun,
  look,
  projectSky,
  shotAt,
  toward,
  type Vec3,
} from "../../src/rtx/place/camera";
import {
  HOUR,
  dyeOf,
  hazeColour,
  later,
  lightAt,
  rgb,
  skyColour,
  type Rgb,
} from "../../src/rtx/place/hours";
import { PRESETS } from "../../src/lib/levels";

const SHAPES = [0.46, 0.75, 1, 1.333, 1.6, 1.78, 2.2];
const bright = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const times = (m: Rgb[], c: Rgb) =>
  m.map((r) => r[0] * c[0] + r[1] * c[1] + r[2] * c[2]) as Rgb;

describe("the light", () => {
  test("arriving, the sun is where the camera was told it would be", () => {
    for (const aspect of SHAPES) {
      const { bearing, height } = eveningSun(aspect);
      const { at, moon } = lightAt(HOUR, { aspect });
      expect(moon).toBe(0);
      toward(bearing, height).forEach((v, i) =>
        expect(at[i]).toBeCloseTo(v, 6),
      );
    }
  });

  test("a low sun is always in the picture, standing at today and in the grass", () => {
    for (const aspect of SHAPES)
      for (const [view, hours] of [
        [1, [6.3, 18.3, HOUR, 19.4, 22.7, 2]],
        [2, [18.3, HOUR, 19.4, 22.7, 2]],
      ] as const)
        for (const hour of hours) {
          const shot = shotAt(view, 52, { weeks: 53, aspect, tall: () => 0.8 });
          const { at } = lightAt(hour, { aspect });
          const [x, y, w] = projectSky(look(shot, aspect), at);
          expect(w).toBeGreaterThan(0);
          expect(x).toBeGreaterThan(0.02);
          expect(x).toBeLessThan(0.98);
          expect(y).toBeGreaterThan(0);
          expect(y).toBeLessThan(0.75);
        }
  });

  test("nothing jumps between one minute and the next, midnight included", () => {
    const flat = (hour: number) => {
      const l = lightAt(hour);
      const lit = l.from.map((v) => v * bright(l.sun));
      return [
        ...lit,
        ...[l.sun, l.top, l.mid, l.low, l.away, l.glow].flat(),
        ...[l.over, l.under, l.haze].flat(),
        ...[l.thick, l.mist, l.cloud, l.stars, l.dew, l.dust, l.flies],
        l.night,
      ];
    };
    let last = flat(0);
    for (let m = 1; m <= 24 * 60; m++) {
      const next = flat(m / 60);
      next.forEach((v, i) => {
        expect(Number.isFinite(v)).toBe(true);
        expect(Math.abs(v - last[i])).toBeLessThan(0.07);
      });
      last = next;
    }
  });

  test("the evening is warm by the sun and blue away from it", () => {
    const l = lightAt(HOUR);
    const by = skyColour(l, l.at);
    const off = skyColour(l, toward((29.8 + 75) * (Math.PI / 180), 0.05));
    expect(by[0]).toBeGreaterThan(by[2] * 2);
    expect(off[2]).toBeGreaterThan(off[0]);
    expect(bright(by)).toBeGreaterThan(bright(off) * 5);
    const d: Vec3 = [0.3, 0, 0.95];
    expect(hazeColour(l, d)[2]).toBeGreaterThan(hazeColour(l, d)[0]);
  });

  test("dew is for the morning and fireflies are for the night", () => {
    expect(lightAt(6.6).dew).toBe(1);
    expect(lightAt(HOUR).dew).toBe(0);
    expect(lightAt(12.5).flies).toBe(0);
    expect(lightAt(23).flies).toBe(1);
    expect(lightAt(23).moon).toBe(1);
    expect(lightAt(12.5).night).toBe(0);
  });
});

describe("the day going by", () => {
  /** Seconds from one hour to another at sixty frames a second. */
  const between = (from: number, to: number) => {
    let hour = from;
    let frames = 0;
    for (let left = (to - from + 24) % 24 || 24; left > 0; frames++) {
      const next = later(hour, 1 / 60);
      const step = (next - hour + 24) % 24;
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(0.01);
      left -= step;
      hour = next;
    }
    return frames / 60;
  };

  test("all the way round is about a minute and a half", () => {
    const lap = between(HOUR, HOUR);
    expect(lap).toBeGreaterThan(80);
    expect(lap).toBeLessThan(100);
  });

  test("the sun's down in ten seconds, and it's night in twenty five", () => {
    expect(between(HOUR, 19.6)).toBeLessThan(10);
    expect(between(HOUR, 21.5)).toBeLessThan(25);
  });

  test("there's more night in it than afternoon", () => {
    expect(between(21, 4.6)).toBeGreaterThan(between(12, 16) * 2);
  });
});

describe("a tint", () => {
  test("none of it changes nothing", () => {
    expect(lightAt(HOUR, { tint: {} })).toEqual(lightAt(HOUR));
    expect(dyeOf().soil).toEqual([1, 1, 1]);
    expect(times(dyeOf().grass, [0.1, 0.5, 0.2])).toEqual([0.1, 0.5, 0.2]);
    expect(dyeOf().ramp[4]).toEqual(rgb("#39d353"));
  });

  test("green turns into the colour asked for, as bright as it was", () => {
    for (const { color, bg } of Object.values(PRESETS)) {
      const green = rgb("#39d353");
      const got = times(dyeOf({ color, bg }).grass, green);
      const want = rgb(color);
      expect(bright(got)).toBeCloseTo(bright(green), 5);
      const k = bright(green) / bright(want);
      got.forEach((v, i) => expect(v).toBeCloseTo(want[i] * k, 5));
      // and grey stays grey
      times(dyeOf({ color }).grass, [0.4, 0.4, 0.4]).forEach((v) =>
        expect(v).toBeCloseTo(0.4, 5),
      );
    }
  });

  test("dracula's dusk is purple, and still the same time of day", () => {
    const { color, bg } = PRESETS.dracula;
    const plain = lightAt(HOUR);
    const l = lightAt(HOUR, { tint: { color, bg } });
    expect(l.away[2]).toBeGreaterThan(l.away[1] * 1.5);
    expect(l.top[2]).toBeGreaterThan(l.top[1]);
    expect(bright(l.away)).toBeCloseTo(bright(plain.away), 3);
    expect(l.at).toEqual(plain.at);
  });

  test("any two colours anyone types give numbers", () => {
    for (const color of ["#000000", "#ffffff", "#ff0000", "#0000ff", "#808080"])
      for (const bg of ["#000000", "#ffffff", "#123456", undefined])
        for (const hour of [0, 6, 12, HOUR, 21]) {
          const l = lightAt(hour, { tint: { color, bg } });
          const d = dyeOf({ color, bg });
          for (const v of [
            ...skyColour(l, [0, 1, 0]),
            ...hazeColour(l, [-1, 0, 0]),
            ...d.grass.flat(),
            ...d.soil,
            ...d.ramp.flat(),
          ])
            expect(Number.isFinite(v)).toBe(true);
        }
  });
});
