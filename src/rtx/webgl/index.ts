import { bestWeek, makeBed, type BedDay } from "../bed";
import {
  ground,
  look,
  patchBox,
  pick,
  project,
  Rail,
  reach,
  shotAt,
  somewhere,
  SWITCH,
  type Camera,
  type Place,
} from "../place/camera";
import { layGarden } from "../place/garden";
import { dyeOf, HOUR, lightAt } from "../place/hours";
import { SIGN_FONT } from "../place/signs";
import type { Heard, StartBed, Tint } from "../view";
import { Pace, qualityFrom } from "./pace";
import { canopyHeight, KINDS, plant } from "./plant";
import { renderer, type Hand, type Moment, type Renderer } from "./render";

/** Seconds without a hand on it before it starts to take things easy. */
const DOZE = 20;
/** And between frames then: the wind doesn't need more. */
const DOZING = 1 / 24;
/** How tall the grass stands in the flat graph. */
const FLAT = shotAt(0, 0, { weeks: 53, aspect: 1.6 }).grow;
/** A hand's share of the picture's height, and what that may be in patches. */
const PALM = 0.11;
const PALMS = [0.42, 1.6] as const;
/**
 * How much of its weight a hand that's come to rest leaves on the grass. Down
 * among the blades it goes on holding them apart, or there'd be no looking
 * through.
 */
const RESTING = [0.65, 0.3] as const;

export const start: StartBed = (setup) => {
  const { canvas, debug, calm = false } = setup;
  const bed = makeBed(setup.accounts);
  const weeks = Math.max(1, bed.weeks);
  const still = setup.still ?? null;
  const byPatch = new Map(bed.days.map((d) => [d.week * 7 + d.weekday, d]));

  const rail = new Rail(
    setup.view ?? "today",
    setup.at ?? weeks - 1,
    weeks,
    calm || still !== null,
  );
  if (!setup.view) rail.open();
  let hour = setup.hour ?? HOUR;
  let tint: Tint = setup.tint ?? {};
  let dye = dyeOf(tint);

  const width = () => Math.max(1, canvas.clientWidth);
  const height = () => Math.max(1, canvas.clientHeight);
  const tall = (week: number, weekday: number) =>
    canopyHeight(byPatch.get(week * 7 + weekday)?.growth ?? 0);
  /** How high the seed heads stand, on the days that have any. */
  const heads = (week: number, weekday: number) => {
    const h = tall(week, weekday);
    return h > 0.35 ? h * camera.grow : 0;
  };
  const place = (aspect: number): Place => ({
    weeks,
    aspect,
    tall,
    flat: rail.height < 1 ? flat() : undefined,
  });
  const flat = () => {
    const at = setup.flat?.();
    if (!at) return undefined;
    const h = height();
    return { x: at.x / h, y: at.y / h, size: at.size / h };
  };
  const lookNow = (aspect = width() / height()): Camera =>
    look(shotAt(rail.height, rail.week, place(aspect)), aspect);

  const quality = qualityFrom(debug);
  const pace = new Pace(
    Math.min(devicePixelRatio || 1, quality.ratio),
    still !== null || !!debug?.has("dpr"),
  );
  let camera = lookNow();
  let draws: Renderer | null = null;
  let over = false;
  /**
   * On the way down out of the flat graph the days get up one after another.
   * They're never shorter than they were in it.
   */
  let risen = rail.moving && !setup.view ? 0 : 1;
  let falling = 0;
  /** Whether anybody could see it. */
  let seen = true;
  let clock = still ?? 20;
  /** A held bed is only drawn when something about it changed. */
  let stale = true;
  let idle = 0;
  let last = 0;
  let cpu = 0;
  let gap = 16.7;

  // ---- what's touched, lit and standing ----

  const hand = {
    x: 0,
    z: -99,
    wasX: 0,
    wasZ: -99,
    vx: 0,
    vz: 0,
    weight: 0,
    on: false,
  };
  let touched = -1;
  /** Under the pointer, and picked out by the page. The page's goes first. */
  let under: BedDay | null = null;
  let chosen: BedDay | null = null;
  const lit = { week: 0, weekday: 0, much: 0 };
  let alone: number | null = null;
  const stands = KINDS.map(() => 1);

  const wake = () => {
    stale = true;
    idle = 0;
  };

  const touch = (x: number, y: number) => {
    const at = reach(
      camera,
      x / width(),
      y / height(),
      place(width() / height()),
    );
    if (!at) return;
    const now = performance.now();
    const dt = Math.max(0.008, (now - touched) / 1000);
    if (hand.on && dt < 0.25) {
      const moved = Math.hypot(at[0] - hand.x, at[1] - hand.z);
      hand.vx += ((at[0] - hand.x) / dt - hand.vx) * 0.4;
      hand.vz += ((at[1] - hand.z) / dt - hand.vz) * 0.4;
      if (moved && tall(Math.floor(at[0]), Math.floor(at[1])) > 0)
        setup.onTouch?.(Math.min(moved, 3));
    } else {
      // set down somewhere new, not dragged there
      hand.vx = hand.vz = 0;
      [hand.wasX, hand.wasZ] = at;
    }
    touched = now;
    [hand.x, hand.z] = at;
    hand.on = true;
    wake();
  };

  /** Moves the grass on, under the hand if there is one. */
  const press = (dt: number) => {
    const moving = performance.now() - touched < 120;
    const resting = RESTING[camera.eye[1] < 1.6 ? 0 : 1];
    hand.weight +=
      ((moving ? 1 : resting) - hand.weight) *
      (1 - Math.exp(-dt * (moving ? 14 : 2)));
    const { eye, tanY } = camera;
    const away = Math.hypot(eye[0] - hand.x, eye[1], eye[2] - hand.z);
    const held: Hand | null = hand.on
      ? {
          from: [hand.wasX, hand.wasZ],
          to: [hand.x, hand.z],
          radius: Math.min(
            PALMS[1],
            Math.max(PALMS[0], away * tanY * 2 * PALM),
          ),
          weight: hand.weight,
          heads: calm ? 0 : heads(Math.floor(hand.x), Math.floor(hand.z)),
        }
      : null;
    draws?.step(dt, held);
    hand.wasX = hand.x;
    hand.wasZ = hand.z;
  };

  const moment = (
    c: Camera,
    dt: number | null = null,
    grown = risen,
    least = Math.min(1, FLAT / c.grow),
  ): Moment => ({
    camera: c,
    light: lightAt(hour, { aspect: c.tanX / c.tanY, tint }),
    dye,
    clock,
    wind: calm ? 0.25 : 1,
    lit,
    stands,
    grown,
    least,
    dt,
  });

  /** Eases whatever's on its way somewhere. Says whether anything still is. */
  const settle = (dt: number): boolean => {
    const day = chosen ?? under;
    const k = still === null ? 1 - Math.exp(-dt * 9) : 1;
    if (day && (lit.week !== day.week || lit.weekday !== day.weekday)) {
      // it goes out where it was before it comes on somewhere else
      if (lit.much < 0.3 || still !== null) {
        lit.week = day.week;
        lit.weekday = day.weekday;
        lit.much = still === null ? 0 : 1;
      } else lit.much *= 1 - k * 2 * (1 - k);
    } else lit.much += ((day ? 1 : 0) - lit.much) * k;
    let busy = Math.abs((day ? 1 : 0) - lit.much) > 0.01;
    stands.forEach((v, i) => {
      const to = alone === null || alone % stands.length === i ? 1 : 0;
      stands[i] = v + (to - v) * (still === null ? 1 - Math.exp(-dt * 5) : 1);
      busy ||= Math.abs(to - v) > 0.01;
    });
    return busy;
  };

  const heard = (dt: number): Heard => {
    // what the lens is on, and as far again to either side of it
    const [x, , z] = camera.target;
    const side = Math.min(12, camera.focus * camera.tanX);
    const [left, here, right] = [-1, 0, 1].map((k) =>
      draws
        ? draws.gustAt(
            x + camera.right[0] * side * k,
            z + camera.right[2] * side * k,
            clock,
          )
        : 0,
    );
    const day = byPatch.get(Math.floor(hand.x) * 7 + Math.floor(hand.z));
    const most = day ? day.split.indexOf(Math.max(...day.split)) : 0;
    const [u] = project(camera, [hand.x, 0, hand.z]);
    return {
      dt,
      hour,
      gust: here * (calm ? 0.25 : 1),
      gustPan: Math.max(-1, Math.min(1, (right - left) * 1.6)),
      altitude: Math.min(1, Math.max(0, (camera.eye[1] - 0.8) / 14)),
      hand: hand.on
        ? {
            speed: Math.hypot(hand.vx, hand.vz),
            pan: Math.max(-1, Math.min(1, u * 2 - 1)),
            week: hand.x,
            weekday: hand.z,
            height: Math.min(1, tall(Math.floor(hand.x), Math.floor(hand.z))),
            density: day && day.growth > 0 ? 0.35 + 0.65 * day.growth : 0,
            stiffness: KINDS[Math.max(0, most) % KINDS.length].stiff,
          }
        : null,
    };
  };

  // ---- the loop ----

  let frame = 0;
  const run = () => {
    if (!frame && !over && draws && seen) frame = requestAnimationFrame(tick);
  };
  const tick = (now: number) => {
    frame = 0;
    if (over || !draws || !seen) {
      last = 0;
      return;
    }
    run();
    const real = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    if (idle > DOZE && !rail.moving && real < DOZING) return;
    const [w, h] = [width(), height()].map((v) =>
      Math.max(16, Math.round(v * pace.ratio)),
    );
    const resized = canvas.width !== w || canvas.height !== h;
    if (still !== null && !stale && !resized) return void (last = now);
    if (last && idle < DOZE) gap += (now - last - gap) * 0.05;
    last = now;
    stale = false;
    idle += real;

    const began = performance.now();
    rail.step(real);
    if (risen < 1) {
      if (rail.height > 0) falling += real;
      // and if somebody takes over halfway, the rest get up by themselves
      risen = Math.min(
        1,
        Math.max(risen, rail.height, (falling - SWITCH.on) / 1.5),
      );
    }
    if (settle(real) || rail.moving) stale = true;
    camera = lookNow();
    if (resized) [canvas.width, canvas.height] = [w, h];
    const dt = still === null ? Math.min(real, 1 / 20) : 0;
    clock += dt;
    if (began - touched > 120) {
      hand.vx *= 0.8;
      hand.vz *= 0.8;
    }
    if (dt) press(dt);
    draws.draw(moment(camera, still === null ? real : null));
    const gpu = draws.gpu();
    if (idle < DOZE) pace.note(gpu, gap, rail.moving);
    // dozing there's no gap to go by, so only sharper if there's surely room
    else if (gpu !== null) pace.note(Math.min(gpu, 16), 1000 / 60, false);
    tell();
    if (still === null) setup.onFrame?.(heard(real));
    cpu += (performance.now() - began - cpu) * 0.05;
  };

  let told = { view: rail.view, week: rail.heading };
  const tell = () => {
    const [view, week] = [rail.view, rail.heading];
    if (view === told.view && week === told.week) return;
    told = { view, week };
    setup.onMove?.(view, week);
  };

  // ---- getting going ----

  const gone = () => new Error("the bed was cleared away before it grew");
  const lost = () => {
    if (over) return;
    draws = null;
    setup.onGone?.();
  };
  canvas.addEventListener("webglcontextlost", lost);
  const ready = (async () => {
    // the signs are painted once, so the typeface has to be there first
    const type = Promise.race([
      document.fonts.load(`700 80px ${SIGN_FONT}`, "today 1234"),
      new Promise((done) => setTimeout(done, 800)),
    ]).catch(() => null);
    const garden = layGarden(bed);
    const planting = plant(bed, garden, quality.thin);
    const made = await renderer(canvas, bed, planting, garden, quality);
    await type;
    if (over) {
      made.dispose();
      throw gone();
    }
    draws = made;
    run();
    // a tab nobody can see gets no frames, but it's ready all the same
    await new Promise<void>((done) => {
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
      setTimeout(done, 400);
    });
    if (over) throw gone();
  })();
  ready.catch(() => {});

  const watch = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) run();
    else last = 0;
  });
  watch.observe(canvas);
  // a held bed has to notice the window changing by itself
  const measure = new ResizeObserver(() => (stale = true));
  measure.observe(canvas);

  // ---- hands ----

  const off = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(
    name: K,
    what: (e: HTMLElementEventMap[K]) => void,
    passive = true,
  ) => canvas.addEventListener(name, what, { signal: off.signal, passive });
  const fingers = new Map<number, [number, number]>();
  let held: { x: number; hour: number } | null = null;
  let down = { at: 0, x: 0, y: 0 };
  /** A tapped day stays up long enough to read. */
  let lingering = 0;

  const show = (day: BedDay | null, x: number, y: number) => {
    if (!day && !under) return;
    under = day;
    stale = true;
    setup.onPoint?.(day, x, y);
  };
  const feel = (e: PointerEvent) => {
    clearTimeout(lingering);
    lingering = 0;
    touch(e.offsetX, e.offsetY);
    // a mouse that's resting there while it opens isn't asking about a day
    if (setup.flat && rail.height < 1) return show(null, 0, 0);
    const at = pick(
      camera,
      e.offsetX / width(),
      e.offsetY / height(),
      place(width() / height()),
    );
    show((at && byPatch.get(at[0] * 7 + at[1])) ?? null, e.offsetX, e.offsetY);
  };
  on("pointerdown", (e) => {
    down = { at: performance.now(), x: e.offsetX, y: e.offsetY };
    fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
    // take hold of the sky and it's the sun you're holding. down in the grass
    // there's grass in front of a lot of the sky, and that's what you'd touch
    const [u, v] = [e.offsetX / width(), e.offsetY / height()];
    if (
      !ground(camera, 0.5, v) &&
      !pick(camera, u, v, place(width() / height()))
    )
      held = { x: e.offsetX, hour };
    canvas.setPointerCapture(e.pointerId);
    if (!held && fingers.size < 2) feel(e);
  });
  const lift = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (!fingers.size) held = null;
    if (e.pointerType === "mouse" && e.type === "pointerup") return;
    hand.on = false;
    const tap =
      e.type === "pointerup" &&
      performance.now() - down.at < 400 &&
      Math.hypot(e.offsetX - down.x, e.offsetY - down.y) < 12;
    if (tap) lingering = window.setTimeout(() => show(null, 0, 0), 2600);
    // a finger that's up has left as well, and says so
    else if (!lingering) show(null, 0, 0);
  };
  on("pointerup", lift);
  on("pointercancel", lift);
  on("pointerleave", lift);
  on("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (was) fingers.set(e.pointerId, [e.offsetX, e.offsetY]);
    // two fingers move you; one is a hand in the grass
    if (was && fingers.size > 1) {
      hand.on = false;
      held = null;
      rail.slide((was[1] - e.offsetY) / 420, (was[0] - e.offsetX) / 26);
      wake();
    } else if (held) {
      const to = held.hour + ((e.offsetX - held.x) / width()) * 14;
      hour = ((to % 24) + 24) % 24;
      wake();
      setup.onHour?.(hour);
    } else feel(e);
  });
  // ---- pictures ----

  const develop = async (w: number, h: number, c?: Camera) => {
    await ready;
    if (!draws || over) throw gone();
    const image = draws.develop(moment(c ?? lookNow(w / h)), w, h);
    draws.rinse();
    wake();
    return image;
  };

  return {
    ready,
    bed,
    get view() {
      return rail.view;
    },
    get week() {
      return rail.heading;
    },
    get hour() {
      return hour;
    },
    set hour(h) {
      hour = h;
      wake();
    },
    go(view, week) {
      show(null, 0, 0);
      // from today it's down into your best week, from anywhere else into the
      // nearest one with grass in it
      if (view === "in")
        week ??= somewhere(
          bed.total && rail.heading === weeks - 1
            ? bestWeek(bed)
            : rail.heading,
          place(width() / height()),
        );
      rail.go(view, week);
      wake();
    },
    async close() {
      show(null, 0, 0);
      hand.on = false;
      rail.close();
      wake();
      if (!calm)
        await new Promise((done) => setTimeout(done, SWITCH.off * 1000 + 60));
    },
    point(day) {
      chosen = day;
      wake();
    },
    only(account) {
      alone = account;
      wake();
    },
    tint(t) {
      tint = t;
      dye = dyeOf(t);
      wake();
    },
    hand(x, y) {
      touch(x, y);
      // time is held, so the hand gets half a second of its own
      if (still !== null) for (let i = 0; i < 15; i++) press(1 / 30);
    },
    project(week, weekday) {
      const b = patchBox(camera, week, weekday);
      const [w, h] = [width(), height()];
      return {
        x: b.x * w,
        y: b.y * h,
        width: b.width * w,
        height: b.height * h,
      };
    },
    async shoot(w, h) {
      const out = new OffscreenCanvas(w, h);
      out.getContext("2d")!.putImageData(await develop(w, h), 0, 0);
      return out.convertToBlob({ type: "image/png" });
    },
    stats() {
      const round = (v: number, n = 100) => Math.round(v * n) / n;
      const gpu = draws?.gpu() ?? null;
      return {
        ...draws?.drawn,
        cpuMs: round(cpu),
        gpuMs: gpu === null ? null : round(gpu),
        frameMs: round(gap, 10),
        pixelRatio: round(pace.ratio),
        size: [canvas.width, canvas.height],
      };
    },
    destroy() {
      if (over) return;
      over = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", lost);
      off.abort();
      clearTimeout(lingering);
      watch.disconnect();
      measure.disconnect();
      draws?.dispose();
      draws = null;
    },
  };
};
