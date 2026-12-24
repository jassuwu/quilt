import type { Heard } from "../view";
import type { Playing, SoundSet } from "./set";

/**
 * The machine that's drawing the grass: three fans, a power supply, and coils
 * that whine when a frame gets harder. All of it is ordinary audio nodes, so it
 * needs no worklet and an OfflineAudioContext plays the same thing.
 *
 * Fan speed is one signal, `extra`: 0 is idling, 0.3 is 30% faster. The pitch,
 * the loudness and the air all hang off it, as they do on a real fan.
 */

/** Turns a second when idle: 1440 rpm. */
const SHAFT = 24;
const BLADES = 11;
/** Each fan against the first, and where it sits. Close enough to beat slowly. */
const FANS = [
  { speed: 1, pan: -0.45 },
  { speed: 0.9966, pan: 0 },
  { speed: 1.0022, pan: 0.45 },
];
/** Twice the mains. */
const HUM = 100;

/** Loudness of each part, set by measuring. */
const LEVEL = {
  fan: 0.0035,
  air: 0.0044,
  hum: 0.0018,
  whine: 0.155,
  growl: 0.015,
  tick: 0.09,
};

const clamp = (v: number, lo: number, hi: number): number =>
  v > lo ? Math.min(v, hi) : lo;
/** How far to go towards something in `dt` when it takes `tau` to get there. */
const step = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);

/** Lets the page draw something before the next bit of arithmetic. */
const breathe = (): Promise<void> => new Promise((go) => setTimeout(go));

/** The same numbers every time, so two measurements can be compared. */
function dice(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** A tone from how strong each harmonic is, at scattered phases. */
function tone(
  ctx: BaseAudioContext,
  roll: () => number,
  harmonics: ArrayLike<number>,
): PeriodicWave {
  const real = new Float32Array(harmonics.length);
  const imag = new Float32Array(harmonics.length);
  for (let n = 1; n < harmonics.length; n++) {
    const turn = roll() * 2 * Math.PI;
    real[n] = harmonics[n] * Math.cos(turn);
    imag[n] = harmonics[n] * Math.sin(turn);
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
}

/** Noise under `hz`, `poles` steep and 1 rms, that loops without a seam. */
function noise(
  ctx: BaseAudioContext,
  roll: () => number,
  secs: number,
  hz: number,
  poles: number,
  rate = ctx.sampleRate,
): AudioBuffer {
  const size = Math.round(secs * rate);
  const buffer = ctx.createBuffer(1, size, rate);
  const k = 1 - Math.exp((-2 * Math.PI * hz) / rate);
  const x = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) x[i] = roll() * 2 - 1;
  for (let p = 0; p < poles; p++) {
    // The end of the loop runs into its start.
    let y = 0;
    for (let i = Math.max(0, size - rate); i < size; i++) y += (x[i] - y) * k;
    for (let i = 0; i < size; i++) x[i] = y += (x[i] - y) * k;
  }
  let sum = 0;
  for (const v of x) sum += v * v;
  const even = 1 / Math.sqrt(sum / size);
  for (let i = 0; i < size; i++) x[i] *= even;
  return buffer;
}

/** What one fan sounds like, in multiples of its own turning. */
function fanHarmonics(roll: () => number): Float32Array {
  const h = new Float32Array(BLADES * 6 + 3);
  // Blades going past, and the ones that aren't quite like the others.
  [1, 0.62, 0.36, 0.17, 0.07, 0.03].forEach((v, i) => {
    const n = BLADES * (i + 1);
    h[n] += v;
    for (const side of [-2, -1, 1, 2])
      h[n + side] += v * (0.05 + 0.12 * roll());
  });
  // The motor's poles, and the bearing going round.
  [4, 8, 12, 24, 48].forEach((n, i) => {
    h[n] += [0.16, 0.12, 0.08, 0.2, 0.03][i];
  });
  h[2] += 0.2;
  h[3] += 0.12;
  return h;
}

/** A steel box: a few near reflections, and panels that ring for a moment. */
function box(ctx: BaseAudioContext, roll: () => number): AudioBuffer {
  const rate = ctx.sampleRate;
  const size = Math.round(0.07 * rate);
  const buffer = ctx.createBuffer(2, size, rate);
  const panels = Array.from({ length: 16 }, () => ({
    hz: 150 * 14 ** roll(),
    fade: 0.006 + 0.012 * roll(),
  }));
  for (let c = 0; c < 2; c++) {
    const x = buffer.getChannelData(c);
    for (const { hz, fade } of panels) {
      const from = roll() * 2 * Math.PI;
      const loud = 0.05 + 0.05 * roll();
      let re = loud * Math.cos(from);
      let im = loud * Math.sin(from);
      const less = Math.exp(-1 / rate / fade);
      const cos = less * Math.cos((2 * Math.PI * hz) / rate);
      const sin = less * Math.sin((2 * Math.PI * hz) / rate);
      for (let i = 0; i < size; i++) {
        x[i] += im * Math.min(1, i / rate / 0.0008);
        [re, im] = [re * cos - im * sin, re * sin + im * cos];
      }
    }
    for (const ms of [1.1, 2.3, 3.7, 5.9, 8.4]) {
      const at = Math.round(((ms * (0.9 + 0.2 * roll())) / 1000) * rate);
      for (let i = 0; i < 24; i++)
        x[at + i] += (0.5 / ms) * Math.exp(-i / 5) * (roll() < 0.5 ? -0.4 : 1);
    }
    let sum = 0;
    for (let i = 0; i < size; i++) {
      x[i] *= Math.min(1, (size - i) / (size / 4));
      sum += x[i] * x[i];
    }
    for (let i = 0; i < size; i++) x[i] /= Math.sqrt(sum);
  }
  return buffer;
}

/** One frame being drawn: some passes are heavy, some are nothing. 0 to 1. */
function passes(ctx: BaseAudioContext): AudioBuffer {
  const heavy = [0.35, 1, 0.1, 0.8, 0.55, 0.05, 0.9, 0.2];
  const size = Math.round(ctx.sampleRate / 60);
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const x = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) {
    const at = (i / size) * heavy.length;
    const n = Math.floor(at);
    const edge = clamp((at - n) * 5, 0, 1);
    const from = heavy[(n + heavy.length - 1) % heavy.length];
    x[i] = from + (heavy[n] - from) * edge * edge * (3 - 2 * edge);
  }
  return buffer;
}

/** The load jumping from one thing to another: a few milliseconds each. */
function ticks(ctx: BaseAudioContext, roll: () => number): AudioBuffer[] {
  return Array.from({ length: 5 }, () => {
    const size = Math.round(0.014 * ctx.sampleRate);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const x = buffer.getChannelData(0);
    const parts = [
      [330 + 160 * roll(), 0.5, 0.0035],
      [1500 + 700 * roll(), 0.6, 0.0016],
      [2900 + 1300 * roll(), 0.45, 0.0011],
    ];
    for (let i = 0; i < size; i++) {
      const t = i / ctx.sampleRate;
      for (const [hz, loud, fade] of parts)
        x[i] += loud * Math.exp(-t / fade) * Math.sin(2 * Math.PI * hz * t);
      x[i] *= Math.min(1, t / 0.0003, (size - i) / 60);
    }
    return buffer;
  });
}

export const set: SoundSet = {
  name: "graphics card",
  made: "three fans, a power supply and coil whine, all made in code",

  async start(ctx, out): Promise<Playing> {
    const roll = dice(1440);
    const running: AudioScheduledSourceNode[] = [];
    const run = <T extends AudioScheduledSourceNode>(node: T): T => {
      node.start();
      running.push(node);
      return node;
    };
    const gain = (value: number, ...to: (AudioNode | AudioParam)[]) => {
      const node = new GainNode(ctx, { gain: value });
      for (const t of to)
        if (t instanceof AudioParam) node.connect(t);
        else node.connect(t);
      return node;
    };
    const loop = (buffer: AudioBuffer, playbackRate = 1) =>
      run(new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate }));
    const sing = (periodicWave: PeriodicWave, frequency: number) =>
      run(new OscillatorNode(ctx, { periodicWave, frequency }));

    // Everything is inside the case: some of it straight, some off the steel.
    const end = gain(1, out);
    const steel = new ConvolverNode(ctx, { disableNormalization: true });
    steel.buffer = box(ctx, roll);
    steel.connect(gain(0.36, end));
    const inside = gain(1, gain(0.9, end), steel);

    // The fans, all turning with `extra`. Pressure goes up with speed to the 2.5.
    const extra = run(new ConstantSourceNode(ctx, { offset: -0.55 }));
    const push = new WaveShaperNode(ctx, {
      curve: Float32Array.from({ length: 257 }, (_, i) => (i / 128) ** 2.5),
    });
    const turning = gain(0, inside);
    extra.connect(push).connect(turning.gain);

    const wander = noise(ctx, roll, 11, 0.9, 2, 8000);
    const harmonics = tone(ctx, roll, fanHarmonics(roll));
    FANS.forEach(({ speed, pan }, i) => {
      const fan = sing(harmonics, SHAFT * speed);
      extra.connect(gain(SHAFT * speed, fan.frequency));
      const place = new StereoPannerNode(ctx, { pan });
      const loud = gain(LEVEL.fan, place);
      fan.connect(loud);
      place.connect(turning);
      // No motor holds its speed perfectly, and the air isn't even.
      const drift = loop(wander, 0.8 + 0.23 * i);
      drift.connect(gain(SHAFT * 0.0006, fan.frequency));
      drift.connect(gain(LEVEL.fan * 0.12, loud.gain));
    });
    // A loop of air for each ear. They're dull enough for half the sample rate.
    for (const [secs, pan] of [
      [4.1, -0.8],
      [5.3, 0.8],
    ]) {
      await breathe();
      const air = loop(noise(ctx, roll, secs, 1100, 3, ctx.sampleRate / 2));
      extra.connect(air.playbackRate);
      const place = new StereoPannerNode(ctx, { pan });
      air.connect(gain(LEVEL.air, place));
      place.connect(turning);
    }
    sing(tone(ctx, roll, [0, 1, 0.6, 0.45, 0.2, 0.12, 0.08]), HUM).connect(
      gain(LEVEL.hum, inside),
    );

    // The coils. A pulse train, switched on and off by the passes of a frame,
    // heard through the few pitches a coil rings at.
    const coil = new StereoPannerNode(ctx);
    coil.connect(inside);
    const whine = gain(0, coil);
    const chopped = gain(1);
    for (const [frequency, Q, loud] of [
      [2300, 3, 0.8],
      [3700, 5, 0.6],
      [5600, 5, 0.3],
    ]) {
      const ring = new BiquadFilterNode(ctx, {
        type: "bandpass",
        frequency,
        Q,
      });
      chopped.connect(ring).connect(gain(loud, whine));
    }
    chopped.connect(gain(0.2, whine));
    const pulses = sing(
      tone(
        ctx,
        roll,
        Array.from({ length: 13 }, (_, n) => (n ? n ** -0.7 : 0)),
      ),
      1000,
    );
    pulses.connect(chopped);
    const rasp = gain(0, pulses.frequency);
    const frames = loop(passes(ctx));
    const ragged = loop(noise(ctx, roll, 1.7, 700, 1));
    ragged.connect(rasp);
    ragged.connect(gain(0.09, frames.playbackRate));
    const chop = gain(0, chopped.gain);
    frames.connect(chop);
    // A heavy pass draws more current than a light one, so it's pitched higher,
    // and no two frames take quite as long.
    const bend = gain(0, pulses.frequency);
    frames.connect(bend);
    // The same frames, felt lower down in the chokes.
    const growl = gain(0, coil);
    const choke = sing(
      tone(
        ctx,
        roll,
        [0, 0.3, 0.5, 0.9, 0.6, 1, 0.5, 0.7, 0.35, 0.4, 0.2, 0.25, 0.1, 0.12],
      ),
      90,
    );
    choke.connect(growl);
    const taps = ticks(ctx, roll);

    let settled = 0;
    let sent = 0;
    let turn = 0;
    let heat = 0;
    let hunt = 0;
    let wait = 4;
    let busy = 0;
    let used = 0;
    let cell = -1;
    let jolt = 0;
    let tapped = 0;

    /** Goes to `value`, and back to nothing if no frame comes to say otherwise. */
    const hold = (param: AudioParam, value: number, at: number) => {
      param.cancelScheduledValues(at);
      param.setTargetAtTime(value, at, 0.012);
      param.setTargetAtTime(0, at + 0.12, 0.03);
    };

    const spin = (load: number, dt: number, at: number) => {
      // A game starting: they jump, then find their speed.
      if (!settled) {
        settled = at + 1.4;
        extra.offset.setTargetAtTime(0.14, at, 0.2);
        extra.offset.setTargetAtTime(0, at + 0.7, 0.2);
      }
      heat += (load - heat) * step(dt, load > heat ? 0.55 : 1.5);
      if ((wait -= dt) < 0) {
        wait = 5 + 6 * roll();
        hunt = (roll() - 0.5) * 0.05;
      }
      const want = 0.42 * heat + hunt;
      const tau = sent > turn ? 0.45 : 1.1;
      turn += (sent - turn) * step(dt, tau);
      if (at < settled || Math.abs(want - sent) < 0.004) return;
      extra.offset.setTargetAtTime(want, at, want > turn ? 0.45 : 1.1);
      sent = want;
    };

    const touch = (hand: Heard["hand"], dt: number, at: number): number => {
      const speed = clamp(hand?.speed ?? 0, 0, 60);
      const thick = clamp(hand?.density ?? 0, 0, 1);
      const weight = thick * (0.35 + 0.65 * clamp(hand?.height ?? 0, 0, 1));
      const load = weight * (1 - Math.exp(-speed / 11));
      const now = hand
        ? Math.floor(hand.week) * 7 + Math.floor(hand.weekday)
        : -1;
      const crossed = now !== cell && now >= 0 && cell >= 0;
      // Every day is a scene of its own. A new one jolts the pitch, which settles.
      if (crossed) jolt = (0.08 + 0.14 * roll()) * (roll() < 0.4 ? -1 : 1);
      else jolt *= Math.exp(-dt / 0.045);
      cell = now;
      const before = busy;
      busy += (load - busy) * step(dt, load > busy ? 0.02 : 0.05);
      if (busy < 0.002) busy = 0;
      // It sings when the load changes, and gives up when it stays the same.
      used += (busy - used) * step(dt, 0.6);
      if (busy || before) {
        const sings =
          Math.max(0, busy - 0.5 * used) * (0.7 + 3 * Math.abs(jolt));
        hold(whine.gain, LEVEL.whine * sings, at);
        hold(growl.gain, LEVEL.growl * busy, at);
      }
      if (!hand) return busy;

      if (busy) {
        const stiff = clamp(hand.stiffness, 0, 1);
        const rate = (850 + 1900 * (1 - Math.exp(-speed / 14))) * (1 + jolt);
        const warp = 0.18 + 0.14 * stiff;
        const fps = 125 - 55 * weight * (1 - Math.exp(-speed / 20));
        pulses.frequency.setTargetAtTime(rate * (1 - warp / 2), at, 0.004);
        bend.gain.setTargetAtTime(rate * warp, at, 0.02);
        rasp.gain.setTargetAtTime(rate * (0.012 + 0.1 * stiff), at, 0.02);
        chopped.gain.setTargetAtTime(0.65 - 0.4 * stiff, at, 0.02);
        chop.gain.setTargetAtTime(0.6 + 0.7 * stiff, at, 0.02);
        frames.playbackRate.setTargetAtTime(fps / 60, at, 0.02);
        choke.frequency.setTargetAtTime(fps, at, 0.02);
        coil.pan.setTargetAtTime(0.6 * clamp(hand.pan, -1, 1), at, 0.02);
      }
      if (crossed && at - tapped > 0.028) {
        const loud = 0.03 + weight * (0.25 + 0.75 * (1 - Math.exp(-speed / 8)));
        const tap = new AudioBufferSourceNode(ctx, {
          buffer: taps[Math.floor(roll() * taps.length)],
          playbackRate: 0.85 + 0.3 * roll(),
        });
        tap.connect(gain(LEVEL.tick * loud * (0.5 + 0.5 * roll()), coil));
        tap.start(at);
        tapped = at;
      }
      return busy;
    };

    return {
      frame({ dt, gust, hand }, at) {
        const passed = clamp(dt, 0, 0.1);
        const drawn = touch(hand, passed, at);
        spin(clamp((gust - 0.06) * 1.1 + 0.6 * drawn, 0, 1), passed, at);
      },
      stop() {
        for (const node of running) node.stop();
        end.disconnect();
      },
    };
  },
};
