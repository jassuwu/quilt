# rtx on

**What quilt is for:** you have more than one GitHub account, and you want one graph with
all of them in it to paste into a README.

**What's useful about it:** what you see is what you paste. Type names, pick a theme, copy
one line, leave.

When anything below disagrees with those two, they win.

## The joke

It's the "RTX off / RTX on" picture. Same quilt, same days, same numbers, and then it's
real grass with light on it. It works because everything around it stays exactly as plain
as it was.

- **The way in** is a switch over the card that says `RTX OFF`. The last word of the card's
  own legend, `less ▪▪▪▪▪ more`, does the same. The switch or escape goes back.
- The squares on the card turn into the grass where they lie, in about a second, and the
  picture opens out from there.
- While it's on, the address says `&rtx=on` and `copy link` copies that. Whoever opens it
  sees the flat quilt first, and then it turns on.
- The card, the snippet, the embed and the share page don't know about any of it. A README
  shows the card as an `<img>`, so there's nothing in it to click and no script to run.
- **In it**, a mouse going over the grass is a hand. Held down it looks around, and the
  wheel goes in and out. All the way in or out, the page scrolls again.

## What keeps it out of the way

- `src/rtx/` is everything about the grass. The page has the switch and `door.ts`, and loads
  the rest with a dynamic `import()` when it's switched on.
- `/u/a,b` and the README card are the same bytes as before.
- Tailwind is told not to read `src/rtx`, or words in it would turn into classes in
  everybody's stylesheet.

## Sound

On when the grass is, and only the set that's playing gets loaded. `src/rtx/sound/` has
three that share one interface (`set.ts`) and a player for one at a time (`player.ts`).
`recorded` is what you get first. The picker in the grass has the others and `off`, and the
browser remembers the choice.

A browser won't make a sound before there's been a click, so somebody who opens a link sees
`click for sound` until there has.

`src/rtx/listen/` is a page with nothing but the grass and the sets on it. `bun run listen`
serves it. It's built apart from the site, because sharing files with it would change what
everybody downloads. When one set's chosen, the other two and the page go.
