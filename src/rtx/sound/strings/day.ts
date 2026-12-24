/**
 * Which string a day is.
 *
 * Five notes to the octave, G A B D E: no two of them are a semitone or a
 * tritone apart, so any handful of neighbours can ring together. They're tuned
 * in pure fifths from A 440 (G D A E B), because long tones that are nearly in
 * tune beat, and these don't have to.
 */
const D = 440 / 3;
const OCTAVE = [1, 9 / 8, 4 / 3, 3 / 2, 27 / 16];

/** In Hz, the longest first: D3 at 147 up to E6 at 1320. */
export const STRINGS: readonly number[] = Array.from(
  { length: 17 },
  (_, i) => D * OCTAVE[i % 5] * 2 ** Math.floor(i / 5),
);

/**
 * How high each three weeks of the year lie. Up, back, higher, home: a stroke
 * from the oldest week to the newest is one phrase.
 */
const LINE = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 3, 2, 1, 0, 1];

/** Strings up from the lowest that the week is worth, 0 to 6. */
export function climb(week: number): number {
  const w = Math.max(0, Math.floor(week));
  const bar = Math.floor(w / 3);
  const here = LINE[bar % LINE.length];
  const next = LINE[(bar + 1) % LINE.length];
  // Two steps on and one back, the way the line is going, so that two weeks
  // next to each other are never the same string.
  return here + (next > here ? w % 3 : 2 - (w % 3));
}

/**
 * The string for a day, 0 to 16. Sunday is the top of the graph and the top of
 * the scale. Tall grass is a long string, so it's lower, by up to four.
 */
export function stringFor(
  week: number,
  weekday: number,
  height: number,
): number {
  const row = Math.min(6, Math.max(0, Math.floor(weekday)));
  const short = 1 - Math.min(1, Math.max(0, height));
  return climb(week) + (6 - row) + Math.round(short * 4);
}
