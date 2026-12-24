import type { Heard } from "../view";
import type { Playing, SoundSet } from "./set";

/** Seconds, more or less, for one set to give way to the next. */
const FADE = 0.12;

/** Plays one set at a time, or nothing. Nothing opens until something's chosen. */
export class Player {
  #ctx: AudioContext | null = null;
  #on: { playing: Playing; gain: GainNode } | null = null;
  /** The last choice wins, however long an earlier one takes to load. */
  #turn = 0;

  constructor() {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) void this.#ctx?.suspend();
      else if (this.#on) void this.#ctx?.resume();
    });
  }

  /** Call it from a click, or the browser won't let it make a sound. */
  async play(set: SoundSet | null): Promise<void> {
    const turn = ++this.#turn;
    if (set) void (this.#ctx ??= new AudioContext()).resume();
    const ctx = this.#ctx;
    this.#hush();
    if (!ctx || !set) return;
    const gain = new GainNode(ctx, { gain: 0 });
    gain.connect(ctx.destination);
    try {
      const playing = await set.start(ctx, gain);
      if (turn === this.#turn) {
        this.#on = { playing, gain };
        gain.gain.setTargetAtTime(1, ctx.currentTime, FADE);
        return;
      }
      playing.stop();
    } catch (e) {
      if (turn === this.#turn) throw e;
    }
    gain.disconnect();
  }

  frame(heard: Heard): void {
    if (this.#ctx?.state === "running")
      this.#on?.playing.frame(heard, this.#ctx.currentTime);
  }

  #hush(): void {
    const [was, ctx] = [this.#on, this.#ctx];
    this.#on = null;
    if (!was || !ctx) return;
    was.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE);
    setTimeout(() => {
      was.playing.stop();
      was.gain.disconnect();
    }, FADE * 6000);
  }
}
