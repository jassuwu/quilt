import type { AccountContributions } from "../lib/types";
import type { Bed, BedDay } from "./bed";
import type { Flat } from "./place/camera";

/** The three composed heights. Scrolling slides between them. */
export type View = "above" | "today" | "in";
export const VIEWS: readonly View[] = ["above", "today", "in"];

/** Colours the grass and the air take on for a named or custom look. */
export interface Tint {
  /** The brightest grass, #rrggbb. Absent: green. */
  color?: string;
  /** The ground and the night behind it, #rrggbb. Absent: the page's own. */
  bg?: string;
}

/** What there is to hear in a frame. See src/rtx/sound. */
export interface Heard {
  /** Seconds since the last one. */
  dt: number;
  /** 0 to 24. */
  hour: number;
  /** Wind at the camera, 0 to 1. */
  gust: number;
  /** Where the strongest gust is, -1 (left) to 1. */
  gustPan: number;
  /** 0 = down in the grass, 1 = far above. */
  altitude: number;
  /** Null: nobody's touching it. */
  hand: {
    /** Its own widths a second, 0 when still. A brisk stroke is 10 to 20. */
    speed: number;
    /** What it's in. Everything off the bed is dry stubble. */
    on: "grass" | "soil" | "stubble";
    /** 1 as near as what you're looking at, and less further off. */
    near: number;
    /** -1 (left) to 1. */
    pan: number;
    /** Where it is on the bed, in patches: weeks from the oldest, days from Sunday. */
    week: number;
    weekday: number;
    /** How tall the day under it grew, 0 (bare soil) to 1. */
    height: number;
    /** How thick, 0 to 1. */
    density: number;
    /** 0 = fescue, 1 = barley. */
    stiffness: number;
  } | null;
}

export interface BedSetup {
  canvas: HTMLCanvasElement;
  accounts: AccountContributions[];
  /** Where to start. Absent: the flat graph, and then down to today. */
  view?: View;
  /**
   * The flat graph the grass comes up out of: the corner of its first column
   * and Sunday's row on the canvas, and a patch's size, in CSS pixels.
   */
  flat?(): Flat;
  /** The week to stand at. Absent: the last one. */
  at?: number;
  /** 0 to 24. */
  hour?: number;
  tint?: Tint;
  /** Hold the clock at this second and only draw when something changes. */
  still?: number;
  /** Reduced motion: no opening, no travel, a breath of wind at most. */
  calm?: boolean;
  /** For looking into things: blades, dpr, photo… straight from the address. */
  debug?: URLSearchParams;
  /** Which day is under the hand, and where the hand is on the canvas. */
  onPoint?(day: BedDay | null, x: number, y: number): void;
  /** The hand moved through grass, this many patches of it. */
  onTouch?(distance: number): void;
  /** The camera is heading for this view and standing at this week. */
  onMove?(view: View, week: number): void;
  /** Somebody's started looking round, or gone in or out. */
  onSteer?(): void;
  /** The sun was dragged. */
  onHour?(hour: number): void;
  onFrame?(heard: Heard): void;
  /** The graphics card went away and took the grass with it. */
  onGone?(): void;
}

/** A bed that's growing on a canvas. */
export interface LiveBed {
  /** Settles when the first good frame is on screen, rejects if it never will be. */
  readonly ready: Promise<void>;
  readonly bed: Bed;
  readonly view: View;
  readonly week: number;
  hour: number;
  go(view: View, week?: number): void;
  /** Back up over the flat graph. Settles when it's lying on it again. */
  close(): Promise<void>;
  /** Lights one day the way pointing at it does. Null lets go. */
  point(day: BedDay | null): void;
  /** One account's grass stands, the rest lies down. Null brings it all back. */
  only(account: number | null): void;
  tint(tint: Tint): void;
  /** A hand that isn't a pointer, in CSS pixels on the canvas. */
  hand(x: number, y: number): void;
  /** Where a patch is on the canvas, in CSS pixels. */
  project(
    week: number,
    weekday: number,
  ): { x: number; y: number; width: number; height: number };
  /** What you're looking at, at any size, without the page around it. */
  shoot(width: number, height: number): Promise<Blob>;
  stats(): Record<string, unknown>;
  destroy(): void;
}

export type StartBed = (setup: BedSetup) => LiveBed;
