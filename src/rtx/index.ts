import type { AccountContributions } from "../lib/types";
import { grow } from "./live";
import css from "./rtx.css?inline";
import type { BedSetup, LiveBed, Tint, View } from "./view";

/** What the flat card shows, in the terms the grass needs. */
export interface Showing {
  sources: AccountContributions[];
  tint: Tint;
}

export interface Rtx {
  /** Something else is on the card now: other days, or other colours. */
  show(next: Showing): Promise<void>;
  /** Back to the flat card. */
  off(): Promise<void>;
}

const VIEWS: [View, string][] = [
  ["today", "whole year"],
  ["in", "close up"],
];

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent?: Element,
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.className = className;
  parent?.append(el);
  return el;
};

/**
 * RTX on: the squares in `card` turn into grass where they lie, and the picture
 * opens out to the width of the page. Null when this machine can't draw it.
 */
export async function turnOn(
  card: HTMLElement,
  first: Showing,
  hold: number,
  /** It's off again, and the page is as it was. */
  gone: () => void,
): Promise<Rtx | null> {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.getElementById("rtx-css"))
    Object.assign(document.head.appendChild(document.createElement("style")), {
      id: "rtx-css",
      textContent: css,
    });

  // ---- a room round the card, with the grass behind it ----

  const room = make("div", "rtx-room");
  const stage = make("div", "rtx-stage", room);
  const button = make("button", "rtx-switch", room);
  button.type = "button";
  const label = (on: boolean) => {
    button.innerHTML = `RTX <b>${on ? "ON" : "OFF"}</b>`;
    button.setAttribute("aria-pressed", String(on));
  };
  label(false);
  const views = make("div", "rtx-views", stage);
  const day = make("div", "rtx-day", stage);
  day.hidden = true;
  const scrolled = card.scrollLeft;
  card.before(room);
  room.prepend(card);
  card.classList.add("rtx-card");
  card.scrollLeft = scrolled;

  /** The stage is as wide as the page, and starts out showing only the card. */
  const lay = () => {
    const wide = document.documentElement.clientWidth;
    const tall = Math.round(Math.min(820, Math.max(340, innerHeight * 0.62)));
    const { left, right } = room.getBoundingClientRect();
    const flat = card.offsetHeight;
    for (const [name, value] of Object.entries({
      wide: `${wide}px`,
      tall: `${tall}px`,
      left: `${-left}px`,
      flat: `${flat}px`,
      clip: `0 ${wide - right}px ${tall - flat}px ${left}px`,
    }))
      room.style.setProperty(`--${name}`, value);
  };
  lay();
  const resized = new ResizeObserver(lay);
  resized.observe(document.documentElement);

  /** Where the page's own squares are on the stage. */
  const flat = () => {
    const cell = card.querySelector<SVGRectElement>("rect:has(title)");
    if (!cell) return { x: 0, y: 0, size: 14 };
    const box = cell.getBoundingClientRect();
    const from = stage.getBoundingClientRect();
    // The card draws 11 wide squares 14 apart, and the first one is a weekday.
    const unit = box.width / 11;
    const row = new Date(
      `${cell.textContent?.slice(-10)}T00:00:00Z`,
    ).getUTCDay();
    return {
      x: box.x - from.x - 1.5 * unit,
      y: box.y - from.y - (1.5 + (row || 0) * 14) * unit,
      size: 14 * unit,
    };
  };

  // ---- the grass ----

  let live: LiveBed | null = null;
  let now = first;
  /** The last planting owns the stage. */
  let planting = 0;
  let hour: number | undefined;

  async function plant(next: Showing): Promise<boolean> {
    const mine = ++planting;
    const old = live;
    const canvas = make("canvas", "", undefined);
    (old ? views : stage.firstChild!).before(canvas);
    const setup: BedSetup = {
      canvas,
      accounts: next.sources,
      view: old?.view,
      at: old?.week,
      hour,
      flat,
      tint: next.tint,
      calm,
      debug: new URLSearchParams(location.search),
      onPoint: (at, x, y) => {
        day.hidden = !at;
        if (!at) return;
        day.textContent = `${at.count} ${at.count === 1 ? "contribution" : "contributions"} on ${at.date}`;
        const [w, h] = [stage.clientWidth, day.offsetHeight];
        const left = Math.max(8, Math.min(x + 18, w - day.offsetWidth - 8));
        day.style.translate = `${Math.round(left)}px ${Math.round(Math.max(8, y - h - 22))}px`;
      },
      onHour: (h) => (hour = h),
      onMove: pressed,
      onGone: () => void off(),
    };
    const fresh = await grow(setup);
    if (mine !== planting || !fresh) {
      fresh?.destroy();
      canvas.remove();
      return false;
    }
    live = fresh;
    old?.destroy();
    for (const c of stage.querySelectorAll("canvas"))
      if (c !== canvas) c.remove();
    return true;
  }

  function pressed(view: View): void {
    for (const b of views.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.dataset.view === view));
  }
  for (const [view, words] of VIEWS) {
    const b = make("button", "", views);
    b.type = "button";
    b.dataset.view = view;
    b.textContent = words;
    b.addEventListener("click", () =>
      live?.go(view, view === "today" ? live.bed.weeks - 1 : undefined),
    );
  }
  pressed("today");

  // ---- off ----

  const quit = new AbortController();
  /** Everything put back the way it was found. */
  const clear = () => {
    quit.abort();
    resized.disconnect();
    live?.destroy();
    live = null;
    const x = card.scrollLeft;
    card.classList.remove("rtx-card");
    room.replaceWith(card);
    card.scrollLeft = x;
  };
  let leaving = false;
  async function off(): Promise<void> {
    if (leaving) return;
    leaving = true;
    planting++;
    label(false);
    day.hidden = true;
    delete room.dataset.open;
    await live?.close();
    delete room.dataset.lit;
    clear();
    gone();
  }
  button.addEventListener("click", () => void off());
  addEventListener("keydown", (e) => e.key === "Escape" && void off(), {
    signal: quit.signal,
  });

  // ---- on ----

  if (hold) await new Promise((done) => setTimeout(done, hold));
  if (leaving) return null;
  if (!(await plant(first))) {
    if (!leaving) clear();
    return null;
  }
  label(true);
  room.dataset.lit = room.dataset.open = "";
  // The part of it that would be under the fold comes up.
  const { top } = room.getBoundingClientRect();
  const over = top + stage.offsetHeight - innerHeight;
  if (over > 0)
    scrollBy({
      top: Math.min(over + 12, top - 48),
      behavior: calm ? "auto" : "smooth",
    });

  return {
    async show(next) {
      const same = next.sources === now.sources;
      now = next;
      lay();
      if (same) live?.tint(next.tint);
      else await plant(next);
    },
    off,
  };
}
