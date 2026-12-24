import type { AccountContributions, Level } from "../lib/types";

/**
 * Made-up accounts for development and tests, so nobody's prototype has to ask
 * the free API for anything. Seeded, so every run grows the same lawn. The
 * names say what's hard about each one.
 */
const FROM = Date.UTC(2025, 11, 21);
const DAYS = 368;

function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Habit = (day: {
  /** Days since the start. */
  i: number;
  /** 0 = Sunday. */
  weekday: number;
  /** 0–11. */
  month: number;
  rand: () => number;
}) => number;

const weekend = (d: number) => d === 0 || d === 6;

const HABITS = {
  /** A job: weekdays, two holidays, one crunch. */
  weekday: ({ i, weekday, rand }) =>
    weekend(weekday) || (i > 218 && i < 234) || i < 13
      ? rand() < 0.04
        ? 1
        : 0
      : rand() < 0.12
        ? 0
        : Math.round(2 + rand() * 9 + (i > 128 && i < 150 ? 14 : 0)),
  /** Side projects: evenings and weekends, in bursts. */
  weekend: ({ i, weekday, rand }) => {
    const burst = Math.sin(i / 17) + Math.sin(i / 41 + 2) > 0.3;
    if (!burst) return rand() < 0.03 ? 1 : 0;
    return rand() < (weekend(weekday) ? 0.85 : 0.35)
      ? Math.round(1 + rand() * (weekend(weekday) ? 18 : 6))
      : 0;
  },
  /** Never misses a day. */
  daily: ({ rand }) => Math.round(1 + rand() * rand() * 38),
  /** One mad fortnight, quiet either side. */
  launch: ({ i, rand }) =>
    i > 250 && i < 266
      ? Math.round(40 + rand() * 260)
      : rand() < 0.14
        ? Math.round(1 + rand() * 7)
        : 0,
  /** Eleven days in a year. */
  quiet: ({ i }) =>
    [24, 61, 62, 117, 160, 161, 162, 209, 287, 331, 352].includes(i) ? 1 : 0,
  /** One contribution, on one day. */
  once: ({ i }) => (i === 141 ? 1 : 0),
  /** Nothing at all. */
  empty: () => 0,
} satisfies Record<string, Habit>;

export type SampleName = keyof typeof HABITS;
export const SAMPLE_NAMES = Object.keys(HABITS) as SampleName[];

export function sampleAccount(
  name: SampleName,
  seed = 7,
  /** The first day, a Sunday. */
  from = FROM,
  length = DAYS,
): AccountContributions {
  const rand = rng(seed + name.length * 977);
  const habit: Habit = HABITS[name];
  const days = Array.from({ length }, (_, i) => {
    const at = new Date(from + i * 86_400_000);
    const count = habit({
      i,
      weekday: at.getUTCDay(),
      month: at.getUTCMonth(),
      rand,
    });
    return {
      date: at.toISOString().slice(0, 10),
      count,
      level: (count ? 1 : 0) as Level,
    };
  });
  return { username: name, days };
}

/** `sampleAccounts("weekday", "weekend")`: two jobs, one lawn. */
export function sampleAccounts(...names: SampleName[]): AccountContributions[] {
  return names.map((n) => sampleAccount(n));
}

/**
 * The made-up year on the front page. Two people, ending this week, so the page
 * has something growing before anybody's typed a name.
 */
export function exampleYear(now = new Date()): AccountContributions[] {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const sunday = today - now.getDay() * 86_400_000;
  const last = new Date(today).toISOString().slice(0, 10);
  return (["weekday", "weekend"] as const).map((name) => {
    const { username, days } = sampleAccount(
      name,
      7,
      sunday - 52 * 7 * 86_400_000,
      53 * 7,
    );
    return { username, days: days.filter((d) => d.date <= last) };
  });
}

/** The most accounts a quilt takes. Ten kinds of grass in one bed. */
export function tenAccounts(): AccountContributions[] {
  return Array.from({ length: 10 }, (_, i) => ({
    ...sampleAccount(
      (["weekday", "weekend", "launch"] as const)[i % 3],
      i * 31,
    ),
    username: `account-${i + 1}`,
  }));
}
