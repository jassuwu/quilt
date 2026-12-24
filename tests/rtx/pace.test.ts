import { describe, expect, test } from "bun:test";
import { Pace } from "../../src/rtx/webgl/pace";

/** A minute at a screen this fast, where a frame at 1x costs this long. */
function minute(cost: number, timed: boolean, screen = 1000 / 60) {
  const pace = new Pace(2, false);
  const ratios: number[] = [];
  const gaps: number[] = [];
  let gap = 16.7;
  for (let t = 0; t < 60_000; ) {
    const ms = cost * (0.35 + 0.65 * pace.ratio ** 2);
    // a frame that misses the screen waits for the next one
    const took = Math.ceil(ms / screen - 1e-6) * screen;
    t += took;
    gap += (took - gap) * 0.05;
    pace.note(timed ? ms : null, gap, false);
    ratios.push(pace.ratio);
    gaps.push(took);
  }
  const late = <T>(all: T[]) => all.slice(-Math.floor(all.length / 3));
  return {
    ratio: ratios.at(-1)!,
    changes: late(ratios).filter((r, i, all) => i && r !== all[i - 1]).length,
    slow: late(gaps).filter((g) => g > 17).length,
  };
}

/** Ten seconds of somebody else hogging the graphics card, then calm again. */
function hogged(cost: number, timed: boolean, times: number) {
  const pace = new Pace(2, false);
  let gap = 16.7;
  let before = 0;
  let low = 2;
  let back = Infinity;
  for (let t = 0; t < 60_000; ) {
    const busy = t > 20_000 && t < 30_000;
    const ms = cost * (0.35 + 0.65 * pace.ratio ** 2) * (busy ? times : 1);
    const took = Math.ceil((ms * 60) / 1000 - 1e-6) * (1000 / 60);
    t += took;
    gap += (took - gap) * 0.05;
    pace.note(timed ? ms : null, gap, false);
    if (t < 20_000) before = pace.ratio;
    else if (t < 30_000) low = Math.min(low, pace.ratio);
    else if (pace.ratio > before * 0.95) back = Math.min(back, t - 30_000);
  }
  return { before, low, back: back / 1000 };
}

describe("sharpness", () => {
  test("a quick machine gets all of it, whether or not it says how quick", () => {
    for (const timed of [true, false]) {
      expect(minute(2, timed).ratio).toBe(2);
      expect(minute(2, timed, 1000 / 120).ratio).toBe(2);
    }
  });

  test("a middling one stops short of a stutter, and then leaves it alone", () => {
    for (const timed of [true, false]) {
      const { ratio, changes, slow } = minute(7, timed);
      expect(ratio).toBeGreaterThan(1.1);
      expect(ratio).toBeLessThan(2);
      expect(changes).toBeLessThan(4);
      expect(slow).toBeLessThan(120);
    }
  });

  test("it comes back once whatever else was busy is done", () => {
    for (const cost of [2, 3, 4, 5, 7]) {
      const { before, low, back } = hogged(cost, true, 4);
      expect(low).toBeLessThan(before * 0.8);
      expect(back).toBeLessThan(5);
    }
    // it has to try and see when nobody says what a frame costs, and waits
    // longer every time that's too early
    for (const cost of [2, 3, 4]) {
      expect(hogged(cost, false, 4).back).toBeLessThan(20);
    }
  });

  test("other people's work on the timer doesn't make it soft", () => {
    const pace = new Pace(2, false);
    // on time every time, and thirty milliseconds a frame if you ask the timer
    for (let i = 0; i < 1800; i++) pace.note(30, 16.7, false);
    expect(pace.ratio).toBe(2);
  });

  test("late whatever it does, it's late and sharp, even if you were moving", () => {
    for (const timed of [true, false])
      for (let from = 0; from < 200; from += 10) {
        const pace = new Pace(2, false);
        const seen: number[] = [];
        let gap = 16.7;
        for (let i = 0; i < 1800; i++) {
          // somebody else has the card: thirty a second, however coarse
          gap += (33.3 - gap) * 0.05;
          const moving = i > from && i < from + 90;
          pace.note(timed ? 60 : null, gap, moving);
          if (i > 600) seen.push(pace.ratio);
        }
        const sharp = seen.filter((r) => r > 1.2).length;
        expect(sharp / seen.length).toBeGreaterThan(0.85);
      }
  });

  test("never under half of what the screen could show", () => {
    for (const [screen, least] of [
      [2, 1],
      [1.5, 0.75],
      [1, 0.7],
    ]) {
      const pace = new Pace(screen, false);
      let low = 9;
      for (let i = 0; i < 1800; i++) {
        pace.note(80 * pace.ratio ** 2, 80 * pace.ratio ** 2, false);
        low = Math.min(low, pace.ratio);
      }
      expect(low).toBeCloseTo(least, 5);
    }
  });

  test("a slow one is coarser where that saves it a frame, and only there", () => {
    for (const timed of [true, false]) {
      // two screens a frame at 1x, three at 1.25x
      expect(minute(30, timed).ratio).toBeLessThan(1.1);
      // two either way
      expect(minute(19, timed).ratio).toBeCloseTo(1.25, 5);
    }
  });
});
