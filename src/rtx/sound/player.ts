import type { Heard } from "../view";
import { start, type Playing } from "./grass";

/** Seconds, more or less, to come and go. */
const FADE = 0.12;
/** It's measured quiet, with room over it. This is how loud it plays. */
const LEVEL = 1.8;

/** The sound, for as long as the grass is on. */
export class Player {
  #out: GainNode;
  #playing: Playing | null = null;
  #off = new AbortController();
  /** Nobody can see the grass, so nobody hears it. */
  #away = false;

  /**
   * Make the context in a click, or the browser won't let it make a sound. If
   * there hasn't been one yet it waits, and starts at the next.
   */
  constructor(readonly ctx: AudioContext) {
    this.#out = new GainNode(ctx, { gain: 0 });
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
    wake();
  }

  async play(): Promise<void> {
    const playing = await start(this.ctx, this.#out);
    // it can have been switched off again before it loaded
    if (this.#off.signal.aborted) return playing.stop();
    this.#playing = playing;
    this.#fade(FADE);
  }

  frame(heard: Heard): void {
    if (this.ctx.state === "running")
      this.#playing?.frame(heard, this.ctx.currentTime);
  }

  /** Out of sight and back. */
  away(yes: boolean): void {
    if (yes === this.#away) return;
    this.#away = yes;
    this.#fade(0.25);
  }

  /** For good. */
  close(): void {
    this.#off.abort();
    this.#away = true;
    this.#fade(FADE);
    setTimeout(() => {
      this.#playing?.stop();
      if (this.ctx.state !== "closed") void this.ctx.close();
    }, FADE * 7000);
  }

  #fade(seconds: number): void {
    this.#out.gain.setTargetAtTime(
      this.#away || !this.#playing ? 0 : LEVEL,
      this.ctx.currentTime,
      seconds,
    );
  }
}
