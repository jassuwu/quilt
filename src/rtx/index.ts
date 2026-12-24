import type { AccountContributions } from "../lib/types";
import { grow } from "./live";
import { HOUR, NIGHT } from "./place/hours";
import css from "./rtx.css?inline";
import { Player } from "./sound/player";
import type { BedSetup, LiveBed, Tint, View } from "./view";

/** What the flat card shows, in the terms the grass needs. */
export interface Showing {
  sources: AccountContributions[];
  tint: Tint;
}

export interface Rtx {
  /** What a link has to say to get somebody the same thing. */
  readonly word: "on" | "night";
  /** Something else is on the card now: other days, or other colours. */
  show(next: Showing): Promise<void>;
  /** Back to the flat card. */
  off(): Promise<void>;
}

const VIEWS: [View, string][] = [
  ["today", "whole year"],
  ["in", "close up"],
];

const SOUND_KEY = "quilt-rtx-sound";

const TIMES = { sunset: HOUR, night: NIGHT };
type Time = keyof typeof TIMES;
const TIME_KEY = "quilt-rtx-time";
/** Seconds from one to the other. */
const DUSK = 2.2;

/** Private windows can say no to these, and then nothing's remembered. */
const recall = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const remember = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // it'll be the usual one again next time
  }
};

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
  {
    hold,
    word,
    ctx,
    label,
    changed,
    gone,
  }: {
    /** How long to leave the flat one up first, in ms. */
    hold: number;
    /** What the link said, if that's how they got here. */
    word: string | null;
    ctx: AudioContext;
    /** What the switch says. */
    label(on: boolean): void;
    /** The link to it is a different one now. */
    changed(): void;
    /** It's off again, and the page is as it was. */
    gone(): void;
  },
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
  const bar = make("div", "rtx-bar", stage);
  const views = make("div", "rtx-views", bar);
  const hint = make("p", "rtx-hint", bar);
  hint.textContent = "drag to look around, scroll to go in";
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
  // a link says which, and otherwise it's as you left it
  let time: Time = (word ?? recall(TIME_KEY)) === "night" ? "night" : "sunset";
  let hour = TIMES[time];

  async function plant(next: Showing): Promise<boolean> {
    const mine = ++planting;
    const old = live;
    const canvas = make("canvas", "", undefined);
    (old ? bar : stage.firstChild!).before(canvas);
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
      onHour: (h) => {
        cancelAnimationFrame(falling);
        hour = h;
        told(h);
      },
      onSteer: () => (hint.dataset.done = ""),
      onFrame: (heard) => player.frame(heard),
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

  // ---- the time ----

  const times = make("div", "rtx-views");
  views.after(times);
  let falling = 0;
  /** Dragging the sun can leave it at neither. */
  const told = (at: number) => {
    for (const b of times.querySelectorAll("button")) {
      const off = Math.abs(TIMES[b.textContent as Time] - at);
      b.setAttribute("aria-pressed", String(off < 0.6));
    }
  };
  const passTo = (to: number) => {
    cancelAnimationFrame(falling);
    if (!live) return;
    const from = live.hour;
    // the short way round, or the sun would come up in between
    const far = ((((to - from) % 24) + 36) % 24) - 12;
    const began = performance.now();
    const step = (now: number) => {
      const t = calm ? 1 : Math.min(1, (now - began) / 1000 / DUSK);
      hour = (from + far * t * t * (3 - 2 * t) + 24) % 24;
      if (!live) return;
      live.hour = hour;
      if (t < 1) falling = requestAnimationFrame(step);
    };
    step(began);
  };
  for (const name of Object.keys(TIMES) as Time[]) {
    const b = make("button", "", times);
    b.type = "button";
    b.textContent = name;
    b.addEventListener("click", () => {
      time = name;
      remember(TIME_KEY, name);
      told(TIMES[name]);
      passTo(TIMES[name]);
      changed();
    });
  }
  told(hour);

  // ---- sound ----

  const sound = make("button", "rtx-sound", bar);
  sound.type = "button";
  let hearing = recall(SOUND_KEY) !== "off";
  let waiting = false;
  const say = () => {
    const waits = hearing && waiting;
    sound.textContent = waits
      ? "click for sound"
      : `sound ${hearing ? "on" : "off"}`;
    sound.toggleAttribute("data-waits", waits);
  };
  const player = new Player(ctx, (yes) => {
    waiting = yes;
    say();
  });
  const hear = async () => {
    say();
    try {
      await player.play(hearing);
    } catch (e) {
      console.warn("quilt: no sound.", e);
    }
  };
  say();
  // The click it's been waiting for is not one to turn it off. By the time that
  // click is over it's running, so whether it waited is asked at the start.
  let waited = false;
  for (const name of ["pointerdown", "keydown"])
    sound.addEventListener(name, () => {
      waited = sound.hasAttribute("data-waits");
    });
  sound.addEventListener("click", () => {
    if (waited) return void (waited = false);
    hearing = !hearing;
    remember(SOUND_KEY, hearing ? "on" : "off");
    void hear();
  });
  const watched = new IntersectionObserver(([e]) =>
    player.away(!e.isIntersecting),
  );
  watched.observe(stage);

  // ---- off ----

  const quit = new AbortController();
  /** Everything put back the way it was found. */
  const clear = () => {
    cancelAnimationFrame(falling);
    quit.abort();
    resized.disconnect();
    watched.disconnect();
    player.close();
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
    player.away(true);
    day.hidden = true;
    delete room.dataset.open;
    await live?.close();
    delete room.dataset.lit;
    clear();
    gone();
  }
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
  void hear();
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
    get word() {
      return time === "night" ? "night" : "on";
    },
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
