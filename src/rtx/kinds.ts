/**
 * Which account grows which grass. The page, the photograph and the README card
 * each draw these their own way, but they all plant from this list in this
 * order, so an account is the same plant wherever you meet it.
 *
 * Accounts take them in the order they were typed. The first has to carry a bed
 * alone, because most people have one account, and still say "contribution
 * graph": it's the green one. The second is as far from it as a grass gets.
 * Shape tells them apart first, then colour, so it survives colour blindness.
 */
export interface GrassKind {
  id: string;
  name: string;
  /** How you'd pick it out of a bed. */
  looks: string;
  /** A swatch for a list of accounts, on a dark ground. */
  swatch: string;
}

export const GRASSES = [
  {
    id: "meadow",
    name: "meadow grass",
    looks:
      "plain, green, broad in the blade; a slim seed head on its best days",
    swatch: "#39d353",
  },
  {
    id: "barley",
    name: "foxtail barley",
    looks: "gold ears with long whiskers that catch the light",
    swatch: "#e3c878",
  },
  {
    id: "fescue",
    name: "blue fescue",
    looks: "needle-fine, blue-grey, in fans",
    swatch: "#8fb8d6",
  },
  {
    id: "clover",
    name: "red clover",
    looks: "round leaves in threes, pink heads",
    swatch: "#e58aa8",
  },
  {
    id: "moor",
    name: "purple moor grass",
    looks: "arching, with dark purple plumes",
    swatch: "#a884d8",
  },
  {
    id: "daisy",
    name: "ox-eye daisy",
    looks: "white daisies on thin stems",
    swatch: "#f3efe2",
  },
  {
    id: "quaking",
    name: "quaking grass",
    looks: "little brown lockets hanging off wires, never still",
    swatch: "#c98f56",
  },
  {
    id: "ribbon",
    name: "ribbon grass",
    looks: "wide blades striped with cream",
    swatch: "#cfe3a6",
  },
  {
    id: "hare",
    name: "hare's tail",
    looks: "short, each stem ending in a soft white tuft",
    swatch: "#efe0c2",
  },
  {
    id: "blood",
    name: "blood grass",
    looks: "upright, green at the foot and red to the tip",
    swatch: "#e2543f",
  },
] as const satisfies readonly GrassKind[];

export type GrassId = (typeof GRASSES)[number]["id"];

/** Whoever comes after the tenth starts again at the first. */
export const grassOf = (account: number): (typeof GRASSES)[number] =>
  GRASSES[account % GRASSES.length];
