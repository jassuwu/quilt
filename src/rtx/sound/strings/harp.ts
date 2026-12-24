/**
 * The instrument: a box with strings on it, for the audio thread.
 *
 * Each string is its own set of partials, every one a decaying turn in the
 * plane, so it's exactly in tune and its upper ones die first. A finger stops
 * the string and lets go of it: that sets the partials, by where it plucked and
 * how hard. The wind works on the very same partials. Air shed by a string
 * pushes it at a rate that goes up with the wind, and when that's close to one
 * of its partials the string takes it up and sings that one alone. More wind,
 * higher partials. That's an aeolian harp, and it's why it has no loop in it.
 *
 * It's handed to the worklet as text, so it can't use anything outside itself.
 */
export type Harp = ReturnType<typeof harp>;

export function harp(rate: number, strings: readonly number[], seed: number) {
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const TAU = Math.PI * 2;
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;

  /** Wanders between 0 and 1, never the same way twice. */
  const drift = (shortest: number, longest: number) => {
    let from = random();
    let to = random();
    let long = mix(shortest, longest, random());
    let t = random() * long;
    return (dt: number) => {
      if ((t += dt) >= long) {
        t = 0;
        from = to;
        to = random();
        long = mix(shortest, longest, random());
      }
      const u = t / long;
      return mix(from, to, u * u * (3 - 2 * u));
    };
  };

  // ---- what it's built of ----

  interface String {
    first: number;
    end: number;
    /** Where it is when nobody has plucked it, and where it was plucked. */
    home: number;
    pan: number;
    /** Nepers a second on top of its own. */
    dry: number;
    /** Samples since a finger landed on it, or since it let go. */
    held: number;
    since: number;
    fade: number;
    wait: { at: number; hard: number; pan: number; stiff: number }[];
    caught: (dt: number) => number;
    breath: (dt: number) => number;
    air: (dt: number) => number;
  }
  const hz: number[] = [];
  const partial: number[] = [];
  /** 1 = the string moving across the box, 0 = along it: softer, rings longer. */
  const across: number[] = [];
  /** Nepers a second. */
  const loss: number[] = [];
  const owner: number[] = [];
  const bank: String[] = strings.map((f0, s) => {
    const first = hz.length;
    for (let k = 1; k <= 28 && k * f0 < 7500; k++) {
      // A real string is a little stiff, so its partials run a little sharp.
      const f = k * f0 * Math.sqrt((1 + 5e-5 * k * k) / (1 + 5e-5));
      const khz = f / 1000;
      const own = 1.15 + 2.1 * khz + 1.7 * khz * khz;
      for (const a of k < 5 ? [1, 0] : [1]) {
        hz.push(a ? f : f + 0.18 + 0.3 * random());
        partial.push(k);
        across.push(a);
        loss.push(a ? own : own * 0.6);
        owner.push(s);
      }
    }
    // Long and short ones next to each other, so no side is all bass.
    const home = (((s * 7) % strings.length) / (strings.length - 1)) * 1.1;
    return {
      first,
      end: hz.length,
      home: home - 0.55,
      pan: home - 0.55,
      dry: 0,
      held: -1,
      since: 1e9,
      fade: 1,
      wait: [],
      caught: drift(12, 40),
      breath: drift(2.2, 5.5),
      air: drift(6, 17),
    };
  });
  const all = hz.length;
  const re = new Float64Array(all);
  const im = new Float64Array(all);
  const c = new Float64Array(all);
  const s = new Float64Array(all);
  const toL = new Float64Array(all);
  const toR = new Float64Array(all);
  /** How far the wind wants each partial to swing. */
  const want = new Float64Array(all);
  for (let m = 0; m < all; m++) {
    const r = Math.exp(-loss[m] / rate);
    c[m] = r * Math.cos((TAU * hz[m]) / rate);
    s[m] = r * Math.sin((TAU * hz[m]) / rate);
  }
  /** A box doesn't send every partial the same way, so a string has some width. */
  const place = (string: String, pan: number) => {
    string.pan = pan;
    for (let m = string.first; m < string.end; m++) {
      const lean = ((partial[m] * 0.618) % 1) - 0.5;
      const p = Math.max(-1, Math.min(1, pan * 0.8 + lean * 0.4));
      toL[m] = Math.cos(((p + 1) * Math.PI) / 4);
      toR[m] = Math.sin(((p + 1) * Math.PI) / 4);
    }
  };
  for (const string of bank) place(string, string.home);

  /** The box: its air, its front, its back. Hz, how much, seconds to -60 dB. */
  const box = [
    [186, 0.5, 0.13],
    [274, 0.55, 0.12],
    [402, 0.4, 0.09],
    [655, 0.3, 0.07],
    [1130, 0.22, 0.045],
  ].map(([f, much, ring]) => {
    const r = Math.exp(-6.9 / ring / rate);
    return {
      c: r * Math.cos((TAU * f) / rate),
      s: r * Math.sin((TAU * f) / rate),
      take: much * 2 * (1 - r),
      much,
      lean: 0,
      x: 0,
      y: 0,
    };
  });
  /** A fingertip on the wood: a push that comes and goes, so it can't click. */
  const PUSH = Math.round(rate * 0.0035);
  let pushed = PUSH;
  let push = 0;
  const knock = (hard: number) => {
    push = hard;
    pushed = 0;
    for (const b of box) b.lean = b.much * mix(0.7, 1.3, random());
  };

  // ---- the wind ----

  /**
   * The partials that land on one of the five notes again, and in tune. The
   * fifth never does: a G's is a fifth of a semitone off B, and they'd beat.
   */
  const sings = (m: number): boolean =>
    across[m] === 1 &&
    hz[m] < 1400 &&
    (owner[m] % 5 === 4 ? [1, 2, 4, 8] : [1, 2, 3, 4, 6, 8]).includes(
      partial[m],
    );
  const singers = hz.map((_, m) => m).filter(sings);
  /** The partials an octave and a twelfth above each, if they sing too. */
  const above = singers.map((m) =>
    [2, 3].map((k) =>
      singers.findIndex(
        (o) => owner[o] === owner[m] && partial[o] === partial[m] * k,
      ),
    ),
  );
  const wind = { gust: 0.06, pan: 0, hour: 18, altitude: 0, still: 0 };
  let gust = 0.06;
  let lean = 0;
  let still = 0;
  /** The whole harp turns a little to where the wind is. */
  let left = 1;
  let right = 1;
  let build = 1;
  const STEP = Math.round(rate * 0.04);
  let due = 0;

  const blow = (dt: number) => {
    gust += (wind.gust - gust) * (1 - Math.exp(-dt / 0.3));
    lean += (wind.pan - lean) * (1 - Math.exp(-dt / 0.3));
    still += (wind.still - still) * (1 - Math.exp(-dt / 0.12));
    build = mix(1.6, 0.45, Math.min(1, gust * 1.3));
    // Evenings are a little lower than noon.
    const sun = 0.16 * Math.cos(((wind.hour - 13) / 12) * Math.PI);
    const hears = bank.map((string) => {
      const off = (string.home - lean * 0.6) / 0.4;
      const here = gust * (0.2 + 1.1 * Math.exp(-off * off));
      const caught = string.caught(dt) * mix(0.35, 1, string.breath(dt));
      return {
        push: Math.log2(290) + sun + 1.5 * here + 1.3 * (string.air(dt) - 0.5),
        much: (0.03 + caught * caught * caught) * (0.2 + 1.6 * here),
      };
    });
    let sum = 0;
    for (const m of singers) {
      const { push, much } = hears[owner[m]];
      const off = (Math.log2(hz[m]) - push) / 0.4;
      want[m] = much * Math.exp(-off * off);
    }
    // Two tones a step apart grate when they're held. The stronger one stays.
    const before = singers.map((m) => want[m]);
    singers.forEach((m, i) => {
      let keep = 1;
      singers.forEach((o, j) => {
        const apart = Math.abs(Math.log2(hz[o] / hz[m]));
        if (apart < 0.02 || apart > 0.24 || before[j] <= before[i]) return;
        keep *= 1 - 0.95 * Math.min(1, (before[j] / before[i] - 1) * 2.5);
      });
      want[m] = before[i] * keep;
      sum += want[m] * want[m];
    });
    // It never sings one partial quite alone, or it would be a test tone.
    const alone = singers.map((m) => want[m]);
    singers.forEach((_, i) => {
      above[i].forEach((o, n) => {
        if (o >= 0) want[singers[o]] += alone[i] * (n ? 0.07 : 0.16);
      });
    });
    const loud = 0.0255 * (1 + 2.1 * gust) * (1 - 0.35 * wind.altitude);
    const scale = loud / Math.sqrt(sum + 0.0001);
    for (const m of singers) want[m] *= scale;
  };

  // ---- the hand ----

  const LAND = Math.round(rate * 0.011);
  const pluck = (
    string: String,
    { hard, pan, stiff }: { hard: number; pan: number; stiff: number },
  ) => {
    place(string, pan);
    // Where on the string, as a part of its length: near the middle is round
    // and hollow, near the end is thin and hard.
    const spot = mix(0.37, 0.16, stiff) + 0.05 * (random() - 0.5);
    const edge = 650 * 2 ** (2.7 * hard + 0.5 * stiff);
    let sum = 0;
    for (let m = string.first; m < string.end; m++) {
      const k = partial[m];
      const soft = 1 / (1 + (hz[m] / edge) ** 2);
      const a = (Math.sin(k * Math.PI * spot) / k ** 0.75) * soft;
      re[m] = a * (across[m] ? 1 : -0.38);
      im[m] = 0;
      sum += re[m] * re[m];
    }
    // Short strings are over sooner, so they start a little louder.
    const short = (hz[string.first] / 330) ** 0.22;
    const loud = 0.28 * short * 10 ** (-0.8 * (1 - hard));
    const scale = loud / Math.sqrt(sum);
    for (let m = string.first; m < string.end; m++) re[m] *= scale;
    string.dry = 1.6 * stiff;
    string.since = 0;
    string.fade = rate * mix(0.0026, 0.0011, hard) * (1 - 0.3 * stiff);
    knock(loud * 0.12);
  };

  const knocks: { at: number; hard: number }[] = [];
  let L = new Float64Array(128);
  let R = new Float64Array(128);
  let l = new Float64Array(128);
  let r = new Float64Array(128);

  return {
    /** The air and the hand on it, whenever they've changed. */
    air(next: Partial<typeof wind>) {
      Object.assign(wind, next);
    },
    /** `at` in samples. */
    pluck(at: number, n: number, hard: number, pan: number, stiff: number) {
      if (n < 0) knocks.push({ at, hard });
      else bank[n]?.wait.push({ at, hard, pan, stiff });
    },
    /** The next samples, the first of them being number `now`. */
    render(outL: Float32Array, outR: Float32Array, now: number) {
      const n = outL.length;
      if (L.length !== n)
        [L, R, l, r] = [0, 0, 0, 0].map(() => new Float64Array(n));
      L.fill(0);
      R.fill(0);
      if ((due -= n) <= 0) {
        blow((STEP - due) / rate);
        due += STEP;
      }
      for (let i = knocks.length; i--; )
        if (knocks[i].at <= now) {
          knock(0.2 * 10 ** (-0.7 * (1 - knocks[i].hard)));
          knocks.splice(i, 1);
        }
      for (const string of bank) {
        const next = string.wait[0];
        if (next && string.held < 0 && next.at - LAND <= now) string.held = 0;
        if (next && string.held >= LAND) {
          pluck(string, next);
          string.wait.shift();
          string.held = -1;
        }
        const shaped = string.held >= 0 || string.since < string.fade;
        const [a, b] = shaped ? [l, r] : [L, R];
        if (shaped) {
          l.fill(0);
          r.fill(0);
        }
        const dull = Math.exp(-(string.dry + 9 * still) / rate);
        const grow = n / rate / build;
        for (let m = string.first; m < string.end; m++) {
          let x = re[m];
          let y = im[m];
          const size = Math.sqrt(x * x + y * y);
          let q = dull;
          if (size < want[m]) {
            if (size < want[m] * 1e-3) {
              // It has to start somewhere, and this is far below hearing.
              const turn = random() * TAU;
              x = want[m] * 1e-3 * Math.cos(turn);
              y = want[m] * 1e-3 * Math.sin(turn);
            }
            const rise = (want[m] / Math.max(size, want[m] * 1e-3) - 1) * grow;
            q = 1 + Math.min(0.2, rise) / n + loss[m] / rate;
          } else if (size < 4e-6) {
            re[m] = im[m] = 0;
            continue;
          }
          const cq = c[m] * q;
          const sq = s[m] * q;
          const gl = toL[m];
          const gr = toR[m];
          for (let i = 0; i < n; i++) {
            const t = cq * x - sq * y;
            y = sq * x + cq * y;
            x = t;
            a[i] += gl * x;
            b[i] += gr * x;
          }
          re[m] = x;
          im[m] = y;
        }
        if (shaped)
          for (let i = 0; i < n; i++) {
            const t =
              string.held >= 0
                ? Math.max(0, 1 - (string.held + i) / LAND)
                : Math.min(1, (string.since + i) / string.fade);
            const g = t * t * (3 - 2 * t);
            L[i] += l[i] * g;
            R[i] += r[i] * g;
          }
        if (string.held >= 0) string.held += n;
        string.since += n;
      }
      const turn = 0.32 * lean * Math.min(1, gust * 1.4);
      const ease = (1 - Math.exp(-n / rate / 0.07)) / n;
      const stepL = (Math.cos(turn) - Math.sin(turn) - left) * ease;
      const stepR = (Math.cos(turn) + Math.sin(turn) - right) * ease;
      for (let i = 0; i < n; i++) {
        left += stepL;
        right += stepR;
        const into = (L[i] + R[i]) * 0.5;
        const tip =
          pushed < PUSH
            ? (push * (1 - Math.cos((TAU * pushed++) / PUSH))) / PUSH
            : 0;
        let wood = 0;
        for (const b of box) {
          const t =
            b.c * b.x - b.s * b.y + into * b.take + (tip && tip * b.lean);
          b.y = b.s * b.x + b.c * b.y;
          b.x = t;
          wood += t;
        }
        // Straight up to 0.35, then it bends, and 0.48 is the end of it.
        for (const [out, v] of [
          [outL, L[i] * left + wood],
          [outR, R[i] * right + wood],
        ] as const) {
          const size = Math.abs(v);
          out[i] =
            size < 0.35
              ? v
              : Math.sign(v) * (0.35 + 0.13 * Math.tanh((size - 0.35) / 0.13));
        }
      }
    },
  };
}
