import type { Heard } from "../view";
import type { SoundSet } from "./set";
import meadowUrl from "./recorded/meadow.mp3?url";
import reedUrl from "./recorded/reed.mp3?url";
import touchUrl from "./recorded/touch.mp3?url";

// Everything you hear is somebody's recording. Whose, and which seconds of it,
// is in recorded/SOURCES.md.

/**
 * An mp3 decoder may add up to 50 ms in front, and they don't agree on how much.
 * So both loops carry a tenth of a second of themselves past either end, and it
 * doesn't matter where in that the loop is taken.
 */
const LOOP_FROM = 0.05;
const MEADOW_SECONDS = 28;
const REED_SECONDS = 4.05;

/** touch.mp3 is takes of one length in slots of one length, bank after bank. */
const SLOT = 0.45;
const TAKE = 0.4;
/** From the first sample that's louder than 0.01 to the start of the first slot. */
const FIRST_LOUD = 0.001;
const BANKS = {
  /** Dry grass and moss drawn through hands, tall grass pushed aside. */
  tall: [0, 30],
  /** Brittle leaves and stalks. */
  dry: [30, 28],
  /** Short grass, small movements. */
  short: [58, 16],
  /** A hand over the ground. */
  soil: [74, 10],
} as const;
type Bank = keyof typeof BANKS;

const MEADOW_LEVEL = 0.45;
const REED_LEVEL = 1.1;
const TOUCH_LEVEL = 1.7;
/** Patches a second that count as a brisk stroke. */
const BRISK = 20;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

async function load(ctx: BaseAudioContext, url: string): Promise<AudioBuffer> {
  const got = await fetch(url);
  if (!got.ok) throw new Error(`${got.status} for ${url}`);
  return ctx.decodeAudioData(await got.arrayBuffer());
}

/** Where the first slot starts, in this decoder's opinion. */
function firstSlot(touch: AudioBuffer): number {
  const x = touch.getChannelData(0);
  const loud = x.findIndex((v) => Math.abs(v) > 0.01);
  return Math.max(0, loud / touch.sampleRate - FIRST_LOUD);
}

/** The next take: any of the half of the bank that was heard longest ago. */
function taker(bank: Bank): () => number {
  const [first, count] = BANKS[bank];
  const waiting = Array.from({ length: count }, (_, i) => first + i).sort(
    () => Math.random() - 0.5,
  );
  return () => {
    const [take] = waiting.splice(Math.floor((Math.random() * count) / 2), 1);
    waiting.push(take);
    return take;
  };
}

export const set: SoundSet = {
  name: "recorded",
  made: "recordings: a meadow in the evening, and hands in dry grass and leaves",
  async start(ctx, out) {
    const [meadow, reed, touch] = await Promise.all(
      [meadowUrl, reedUrl, touchUrl].map((url) => load(ctx, url)),
    );
    const slots = firstSlot(touch);
    const next = {
      tall: taker("tall"),
      dry: taker("dry"),
      short: taker("short"),
      soil: taker("soil"),
    };

    const loop = (buffer: AudioBuffer, seconds: number, to: AudioNode) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = LOOP_FROM;
      source.loopEnd = LOOP_FROM + seconds;
      source.connect(to);
      source.start(0, LOOP_FROM);
      return source;
    };
    const air = ctx.createGain();
    air.gain.value = MEADOW_LEVEL;
    air.connect(out);
    const wind = ctx.createGain();
    wind.gain.value = 0;
    const windPan = ctx.createStereoPanner();
    wind.connect(windPan).connect(out);
    const hand = ctx.createGain();
    hand.gain.value = 0;
    hand.connect(out);
    const loops = [
      loop(meadow, MEADOW_SECONDS, air),
      loop(reed, REED_SECONDS, wind),
    ];
    const grains = new Set<AudioBufferSourceNode>();

    /** One take, or a piece of it. */
    const play = (
      bank: Bank,
      at: number,
      from: number,
      seconds: number,
      level: number,
      pan: number,
    ) => {
      const source = ctx.createBufferSource();
      source.buffer = touch;
      source.playbackRate.value = 0.9 + Math.random() * 0.2;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + 0.004);
      gain.gain.setValueAtTime(level, at + seconds * 0.5);
      gain.gain.linearRampToValueAtTime(0, at + seconds);
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      source.connect(gain).connect(panner).connect(hand);
      source.start(at, slots + next[bank]() * SLOT + from);
      source.stop(at + seconds);
      grains.add(source);
      source.onended = () => {
        grains.delete(source);
        panner.disconnect();
      };
    };

    /** Speed, held for a moment, because pointers skip frames. */
    let going = 0;
    let moving = false;
    /** How much of the way to the next take is behind the hand, 0 to 1. */
    let due = 0;

    const brush = (h: NonNullable<Heard["hand"]>, dt: number, at: number) => {
      const pace = clamp(going / BRISK, 0, 1.3);
      const bare = h.density < 0.05;
      // One take for every patch or so, and more when it's thick.
      const perSecond = clamp(
        going * (bare ? 0.5 : 0.4 + 0.6 * h.density),
        bare ? 2 : 4,
        11,
      );
      due += dt * perSecond;
      const first = !moving;
      moving = true;
      if (first) due = 1;
      if (due < 1) return;
      due = Math.min(due - 1, 0.5);

      const thick = Math.sqrt(h.density);
      let bank: Bank = "tall";
      if (bare) bank = "soil";
      else if (Math.random() < h.stiffness) bank = "dry";
      else if (Math.random() < (0.6 - h.height) / 0.3) bank = "short";
      const level =
        (bare ? 0.1 : thick * (0.35 + 0.65 * h.height)) *
        (bank === "dry" ? 1.05 : 1);
      // Fast hands break it into shorter pieces, slow ones let a stalk finish.
      const seconds =
        (0.36 - 0.17 * Math.min(1, pace)) * (1 + Math.random() * 0.1);
      const from = first ? 0 : Math.random() * 0.12;
      play(
        bank,
        first ? at : at + Math.random() * 0.012,
        from,
        // Never past the end of its slot, however fast it's played.
        Math.min(seconds, (TAKE - from) / 1.1),
        level * (0.8 + Math.random() * 0.4),
        h.pan * 0.8 + (Math.random() - 0.5) * 0.4,
      );
    };

    return {
      frame({ dt, gust, gustPan, altitude, hand: h }, at) {
        const near = 1 - 0.4 * altitude;
        air.gain.setTargetAtTime(MEADOW_LEVEL * near, at, 0.4);
        wind.gain.setTargetAtTime(
          REED_LEVEL * near * Math.max(0, gust - 0.12) ** 1.5,
          at,
          0.25,
        );
        windPan.pan.setTargetAtTime(clamp(gustPan * 0.7, -1, 1), at, 0.2);

        const speed = h?.speed ?? 0;
        going = Math.max(speed, going * Math.exp(-dt / 0.025));
        const still = going < 0.25;
        const loud = still ? 0 : clamp(going / BRISK, 0.02, 1.15) ** 0.65;
        hand.gain.setTargetAtTime(
          TOUCH_LEVEL * near * loud,
          at,
          speed > 0 ? 0.006 : 0.025,
        );
        if (h && speed > 0.25) brush(h, dt, at);
        else if (still) moving = false;
      },
      stop() {
        for (const source of [...loops, ...grains]) source.stop();
        for (const node of [air, windPan, hand]) node.disconnect();
      },
    };
  },
};
