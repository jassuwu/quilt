import type { Rtx, Showing } from ".";

/**
 * The way in: the switch over the card, and the last word of the card's own
 * legend, "less ▪▪▪▪▪ more". This much is in everybody's download, and nothing else
 * is until it's switched on.
 */
export function rtxDoor(
  card: HTMLElement,
  button: HTMLElement,
  page: {
    /** What the card is showing. */
    showing(): Showing;
    /** It went on or off, or it can't. */
    flipped(cannot?: boolean): void;
  },
) {
  let rtx: Rtx | null = null;
  let busy = false;
  const label = (on: boolean) => {
    button.lastElementChild!.textContent = on ? "ON" : "OFF";
    button.setAttribute("aria-pressed", String(on));
  };

  /**
   * `hold` leaves the flat one up that long first, in ms. `word` is what the link
   * said, if there was one.
   */
  async function on(hold = 0, word: string | null = null): Promise<void> {
    if (rtx || busy) return;
    busy = true;
    // sound has to be asked for in the click itself
    const ctx = new AudioContext();
    if (!hold) label(true);
    let left = false;
    try {
      const { turnOn } = await import(".");
      rtx = await turnOn(card, page.showing(), {
        hold,
        word,
        ctx,
        label,
        changed: () => page.flipped(),
        gone() {
          left = true;
          rtx = null;
          page.flipped();
        },
      });
    } catch {
      // offline, or a new version went up since: the flat one's still there
    }
    busy = false;
    if (left) return;
    if (!rtx) {
      label(false);
      if (ctx.state !== "closed") void ctx.close();
    }
    page.flipped(!rtx);
  }

  button.addEventListener("click", () => void (rtx ? rtx.off() : on()));
  card.addEventListener("click", (event) => {
    const more = card
      .querySelector("svg > g > text:last-child")
      ?.getBoundingClientRect();
    if (!more) return;
    const near = (at: number, from: number, to: number) =>
      at > from - 8 && at < to + 8;
    if (
      near(event.clientX, more.left, more.right) &&
      near(event.clientY, more.top, more.bottom)
    )
      void on();
  });

  return {
    /** What the address says while it's on. */
    get lit() {
      return rtx?.word ?? null;
    },
    on,
    /** The card was painted again. */
    painted: () => rtx?.show(page.showing()),
  };
}
