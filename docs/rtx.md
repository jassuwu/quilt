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

- **The way in** is the card's own legend, `less ▪▪▪▪▪ more`. Click **more** and you get
  more. Press escape or use the switch to go back. Nobody clicks a legend on the way to
  copying a snippet, and it was already there, so only a pointer cursor gives it away.
- The squares on the card turn into the grass where they lie, in about a second, and the
  picture opens out from there.
- While it's on, the address says `&rtx=on` and `copy link` copies that. Whoever opens it
  sees the flat quilt first, and then it turns on.
- The card, the snippet, the embed and the share page don't know about any of it.

## What keeps it out of the way

- `src/rtx/` is everything about the grass. The page has one listener for the word, and
  loads the rest with a dynamic `import()` when it's clicked.
- `/u/a,b` and the README card are the same bytes as before.
- Tailwind is told not to read `src/rtx`, or words in it would turn into classes in
  everybody's stylesheet.

## Sound

Not chosen yet, so the grass is silent on the site. `src/rtx/sound/` has three sets that
share one interface (`set.ts`) and a player for one at a time (`player.ts`).
`src/rtx/listen/` is a page for choosing between them. `bun run listen` serves it, and
`vite build src/rtx/listen` builds it. It's not part of the site's own build, because
sharing files with it would change what everybody downloads. When one's chosen, the other
two and the page go.
