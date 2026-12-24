import type { Heard } from "../../view";
import { stringFor } from "./day";

export interface Pluck {
  /** In the clock `at` is in. */
  at: number;
  /** Which one, or -1 for a knock on the wood. */
  string: number;
  /** 0 to 1: how hard, which is also how bright. */
  hard: number;
  pan: number;
  /** 0 = a soft finger near the middle, 1 = a nail near the end. */
  stiff: number;
}

type Hand = NonNullable<Heard["hand"]>;

/** Enough for a frame of crossings to land after now, in the order they came. */
const LATE = 0.03;
/** Seconds between two notes of a roll, and from one roll to the next. */
const ROLL = 0.066;
const BREATH = 0.19;
/** A string that has just been plucked is left alone this long. */
const AGAIN = 0.28;
/** Patches a second. Slower than this is a hand at rest, trembling. */
export const REST = 0.4;
/** Louder where a roll starts and where it ends. */
const ACCENT = [1, 0.74, 0.68, 0.72, 0.8, 0.88];

/** The days that a line from a to b goes into, and how far along each one is. */
export function crossed(
  a: { week: number; weekday: number },
  b: { week: number; weekday: number },
): { week: number; weekday: number; along: number }[] {
  const cuts: number[] = [];
  for (const [from, to] of [
    [a.week, b.week],
    [a.weekday, b.weekday],
  ]) {
    const [lo, hi] = [Math.min(from, to), Math.max(from, to)];
    for (let edge = Math.floor(lo) + 1; edge <= hi; edge++)
      if (edge > lo) cuts.push((edge - from) / (to - from));
  }
  cuts.sort((x, y) => x - y);
  return cuts.map((along, i) => {
    // Halfway to the next edge is safely inside the day.
    const mid = (along + (cuts[i + 1] ?? 1)) / 2;
    return {
      week: Math.floor(a.week + (b.week - a.week) * mid),
      weekday: Math.floor(a.weekday + (b.weekday - a.weekday) * mid),
      along,
    };
  });
}

/** Turns a hand going through the bed into plucks. */
export function createHand(random: () => number) {
  let last: Hand | null = null;
  let free = 0;
  let nth = 0;
  let long = 5;
  const plucked = new Map<number, number>();

  return (hand: Hand | null, at: number, dt: number): Pluck[] => {
    const from = last;
    last = hand && { ...hand };
    if (!hand || (from && hand.speed < REST)) return [];
    const far = from
      ? Math.hypot(hand.week - from.week, hand.weekday - from.weekday)
      : Infinity;
    // Put down, or put down somewhere else: the day it lands on.
    const days =
      from && far < 16
        ? crossed(from, hand)
        : [
            {
              week: Math.floor(hand.week),
              weekday: Math.floor(hand.weekday),
              along: 1,
            },
          ];
    const out: Pluck[] = [];
    for (const { week, weekday, along } of days) {
      if (week < 0 || weekday < 0 || weekday > 6) continue;
      const now = at - dt * (1 - along);
      if (now < free) continue;
      const under = from && along < 0.5 ? from : hand;
      const soil = under.density <= 0;
      const string = soil ? -1 : stringFor(week, weekday, under.height);
      if (now - (plucked.get(string) ?? -1) < (soil ? 0.12 : AGAIN)) continue;
      if (now - free > 0.25) nth = 0;
      // Days going by faster than a hand can pluck them come in rolls: a few
      // strings, a breath, a few more. Slower than that, every day has its note.
      const rush = hand.speed > 9;
      const speed = Math.min(1, Math.max(0.12, (hand.speed / 24) ** 0.75));
      out.push({
        at: now + LATE + random() * 0.007,
        string,
        hard:
          speed *
          (rush ? ACCENT[Math.min(nth, 5)] : 1) *
          (0.9 + 0.2 * random()) *
          (soil ? 1 : 0.7 + 0.3 * under.density),
        pan: hand.pan,
        stiff: under.stiffness,
      });
      plucked.set(string, now);
      // Each one a little later than the last, as an arm runs out.
      free = now + ROLL + 0.005 * nth;
      if (++nth >= long && rush) {
        nth = 0;
        long = 4 + Math.floor(random() * 3);
        free = now + BREATH * (0.85 + 0.4 * random());
      }
    }
    return out;
  };
}
