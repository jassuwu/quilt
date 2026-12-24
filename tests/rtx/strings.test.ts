import { describe, expect, test } from "bun:test";
import { climb, STRINGS, stringFor } from "../../src/rtx/sound/strings/day";
import { createHand, crossed } from "../../src/rtx/sound/strings/hand";
import { harp } from "../../src/rtx/sound/strings/harp";

const semitones = (a: number, b: number) =>
  Math.round(12 * Math.log2(STRINGS[a] / STRINGS[b]));

describe("a day is a string", () => {
  test("every day has one, and it's always the same one", () => {
    for (let week = 0; week < 54; week++)
      for (let weekday = 0; weekday < 7; weekday++)
        for (const height of [0.05, 0.28, 0.46, 0.66, 1]) {
          const s = stringFor(week, weekday, height);
          expect(STRINGS[s]).toBeGreaterThan(140);
          expect(stringFor(week + 0.4, weekday + 0.9, height)).toBe(s);
        }
  });

  test("no two strings are a semitone or a tritone apart", () => {
    for (let a = 0; a < STRINGS.length; a++)
      for (let b = 0; b < a; b++)
        expect([1, 6, 11]).not.toContain(semitones(a, b) % 12);
  });

  test("tall is lower, Sunday is higher", () => {
    expect(stringFor(10, 3, 1)).toBeLessThan(stringFor(10, 3, 0.3));
    expect(stringFor(10, 0, 0.5)).toBeGreaterThan(stringFor(10, 6, 0.5));
  });

  test("a week is never the string next door, and never a leap from it", () => {
    for (let week = 1; week < 54; week++) {
      const step = Math.abs(climb(week) - climb(week - 1));
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(3);
    }
  });
});

describe("a hand going through them", () => {
  const stroke = (speed: number, seconds: number, density = 1) => {
    const hand = createHand(() => 0.5);
    const plucks = [];
    for (let i = 0; i < seconds * 60; i++)
      plucks.push(
        ...hand(
          {
            speed,
            pan: 0,
            week: (i / 60) * speed,
            weekday: 3.5,
            height: 0.6,
            density,
            stiffness: 0.3,
          },
          i / 60,
          1 / 60,
        ),
      );
    return plucks;
  };

  test("finds every day on the way, in order", () => {
    expect(
      crossed({ week: 1.5, weekday: 2.5 }, { week: 3.5, weekday: 2.6 }).map(
        (d) => [d.week, d.weekday],
      ),
    ).toEqual([
      [2, 2],
      [3, 2],
    ]);
    expect(
      crossed({ week: 1.5, weekday: 2.5 }, { week: 0.5, weekday: 2.5 }),
    ).toMatchObject([{ week: 0, weekday: 2 }]);
  });

  test("slowly, every day has its note", () => {
    expect(stroke(3, 3).length).toBe(9);
  });

  test("fast, it's a few notes and a breath, and louder", () => {
    const fast = stroke(28, 1.8);
    expect(fast.length).toBeLessThan(18);
    for (let i = 1; i < fast.length; i++)
      expect(fast[i].at - fast[i - 1].at).toBeGreaterThan(0.06);
    expect(fast[0].hard).toBeGreaterThan(stroke(3, 3)[0].hard * 2);
  });

  test("bare soil is a knock", () => {
    expect(stroke(6, 1, 0).every((p) => p.string === -1)).toBe(true);
  });
});

describe("the harp", () => {
  test("still works as text, which is how the audio thread gets it", () => {
    const h: ReturnType<typeof harp> = new Function(`return ${harp}`)()(
      48000,
      STRINGS,
      7,
    );
    // Everything at once, as hard as it goes, and it still can't clip.
    STRINGS.forEach((_, s) => h.pluck(2000, s, 1, 0, 1));
    h.pluck(2000, -1, 1, 0, 0);
    let most = 0;
    let end = 0;
    for (let i = 0; i < 48000 * 3; i += 128) {
      const [l, r] = [new Float32Array(128), new Float32Array(128)];
      h.render(l, r, i);
      end = Math.max(...l.map(Math.abs), ...r.map(Math.abs));
      most = Math.max(most, end);
    }
    expect(most).toBeGreaterThan(0.2);
    expect(most).toBeLessThan(0.5);
    expect(end).toBeLessThan(0.05);
  });
});
