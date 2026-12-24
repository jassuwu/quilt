import type { Rtx, Showing } from ".";

/**
 * The way in. This much is in everybody's download and nothing else is: it
 * waits for a click on the last word of the card's legend, "less ▪▪▪▪▪ more".
 */
export function rtxDoor(
  card: HTMLElement,
  page: {
    /** What the card is showing. */
    showing(): Showing;
    /** It went on or off, or it can't. */
    flipped(cannot?: boolean): void;
  },
) {
  let rtx: Rtx | null = null;
  let busy = false;

  /** `hold` leaves the flat one up that long first, in ms. */
  async function on(hold = 0): Promise<void> {
    if (rtx || busy) return;
    busy = true;
    let left = false;
    const { turnOn } = await import(".");
    rtx = await turnOn(card, page.showing(), hold, () => {
      left = true;
      rtx = null;
      page.flipped();
    });
    busy = false;
    if (!left) page.flipped(!rtx);
  }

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
    get lit() {
      return !!rtx;
    },
    on,
    /** The card was painted again. */
    painted: () => rtx?.show(page.showing()),
  };
}
