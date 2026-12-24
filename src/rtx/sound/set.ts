import type { Heard } from "../view";

/**
 * One way for the grass to sound: something to hear when nobody's touching it,
 * and something else when somebody is. Each set is a file of its own next to
 * this one, and only the one that's chosen gets loaded.
 */
export interface SoundSet {
  /** On the listening page. */
  name: string;
  /** What it's made of, in a few plain words. */
  made: string;
  /**
   * Builds itself on `ctx`, playing into `out`, and settles when it's ready to
   * be heard. It has to work on an OfflineAudioContext too: that's how it's
   * measured, because nobody building this can hear it.
   */
  start(ctx: BaseAudioContext, out: AudioNode): Promise<Playing>;
}

export interface Playing {
  /** Every animation frame. `at` is ctx time, for scheduling against. */
  frame(heard: Heard, at: number): void;
  /** Everything it started, stopped. The fade has been done by then. */
  stop(): void;
}
