import type { Heard } from "../view";
import { start, type Playing } from "./grass";

/** Seconds, more or less, to come and go. */
const FADE = 0.12;
/** It's measured quiet, with room over it. This is how loud it plays. */
const LEVEL = 1.4;

/** The sound, on or off. */
export class Player {
  #out: GainNode;
  #on: { playing: Playing; gain: GainNode } | null = null;
  /** The last word counts, however long an earlier one takes to load. */
  #turn = 0;
  #off = new AbortController();
  /** Nobody can see the grass, so nobody hears it. */
  #away = false;

  /**
   * Make the context in a click, or the browser won't let it make a sound. If
   * there hasn't been one yet it waits, and starts at the next.
   */
  constructor(
    readonly ctx: AudioContext,
    /** Whether it's still waiting for that click. */
    waiting?: (yes: boolean) => void,
  ) {
    this.#out = new GainNode(ctx, { gain: LEVEL });
    // Two handfuls at once can add up to more than there's room for.
    this.#out
      .connect(
        new DynamicsCompressorNode(ctx, {
          threshold: -6,
          knee: 4,
          ratio: 20,
          attack: 0.002,
          release: 0.12,
        }),
      )
      .connect(ctx.destination);
    const { signal } = this.#off;
    const wake = () => {
      if (!document.hidden && ctx.state !== "closed") void ctx.resume();
    };
    for (const name of ["pointerdown", "pointerup", "keydown"])
      addEventListener(name, wake, { signal, capture: true });
    document.addEventListener(
      "visibilitychange",
      () => (document.hidden ? void ctx.suspend() : wake()),
      { signal },
    );
    ctx.addEventListener(
      "statechange",
      () => document.hidden || waiting?.(ctx.state !== "running"),
      { signal },
    );
    wake();
    setTimeout(() => {
      if (!signal.aborted) waiting?.(ctx.state !== "running");
    }, 300);
  }

  async play(on: boolean): Promise<void> {
    const turn = ++this.#turn;
    const { ctx } = this;
    this.#hush();
    if (!on) return;
    const gain = new GainNode(ctx, { gain: 0 });
    gain.connect(this.#out);
    try {
      const playing = await start(ctx, gain);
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
    if (this.ctx.state === "running")
      this.#on?.playing.frame(heard, this.ctx.currentTime);
  }

  /** Out of sight and back. */
  away(yes: boolean): void {
    if (yes === this.#away) return;
    this.#away = yes;
    this.#out.gain.setTargetAtTime(yes ? 0 : LEVEL, this.ctx.currentTime, 0.25);
  }

  /** For good. */
  close(): void {
    this.#turn++;
    this.#off.abort();
    this.#hush();
    setTimeout(() => {
      if (this.ctx.state !== "closed") void this.ctx.close();
    }, FADE * 7000);
  }

  #hush(): void {
    const was = this.#on;
    this.#on = null;
    if (!was) return;
    was.gain.gain.setTargetAtTime(0, this.ctx.currentTime, FADE);
    setTimeout(() => {
      was.playing.stop();
      was.gain.disconnect();
    }, FADE * 6000);
  }
}
