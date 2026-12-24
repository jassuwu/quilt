import { fetchContributions } from "../../lib/contributions";
import { grow } from "../live";
import { exampleYear } from "../samples";
import { set as card } from "../sound/card";
import { Player } from "../sound/player";
import { set as recorded } from "../sound/recorded";
import type { SoundSet } from "../sound/set";
import { set as strings } from "../sound/strings";
import type { View } from "../view";

/**
 * For choosing how the grass sounds. Not part of the site, and it goes when
 * there's been a choice. `?u=a,b` grows somebody's own year.
 */
const NONE = { name: "no sound", made: "as it is now" };
const VIEWS: [View, string][] = [
  ["today", "whole year"],
  ["in", "close up"],
];

const $ = (id: string) => document.getElementById(id)!;
const trouble = (words: string) => ($("trouble").textContent = words);
/** Made at the first choice, because that's a click. */
let player: Player | null = null;

for (const set of [recorded, strings, card, null] as (SoundSet | null)[]) {
  const { name, made } = set ?? NONE;
  const label = $("sets").appendChild(document.createElement("label"));
  const input = document.createElement("input");
  Object.assign(input, { type: "radio", name: "set", checked: !set });
  const title = Object.assign(document.createElement("b"), {
    textContent: name,
  });
  label.append(input, title, made);
  input.addEventListener("change", () => {
    trouble("");
    player ??= new Player(new AudioContext());
    player.play(set).catch((e) => {
      console.error(e);
      trouble(`${name} didn't load.`);
    });
  });
}

const users = new URLSearchParams(location.search).get("u")?.split(",");
const accounts = users
  ? await Promise.all(users.map((u) => fetchContributions(u)))
  : exampleYear();

const canvas = document.createElement("canvas");
$("stage").prepend(canvas);
const pressed = (view: View) => {
  for (const b of $("views").children)
    b.setAttribute(
      "aria-pressed",
      String((b as HTMLElement).dataset.view === view),
    );
};
const bed = await grow({
  canvas,
  accounts,
  view: "today",
  calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
  onMove: pressed,
  onFrame: (heard) => player?.frame(heard),
});
if (!bed) trouble("the grass needs a graphics card.");
else
  for (const [view, words] of VIEWS) {
    const b = $("views").appendChild(document.createElement("button"));
    b.textContent = words;
    b.dataset.view = view;
    b.addEventListener("click", () =>
      bed.go(view, view === "today" ? bed.bed.weeks - 1 : undefined),
    );
  }
pressed("today");
