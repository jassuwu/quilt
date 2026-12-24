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
- **In it** there are no buttons and no words, only the grass. A mouse going over it is a
  hand. Held down it looks around, and the wheel goes in and out. All the way in or out, the
  page scrolls again. On a phone one finger is the hand, and two look around and pinch.

## What keeps it out of the way

- `src/rtx/` is everything about the grass. The page has the switch and `door.ts`, and loads
  the rest with a dynamic `import()` when it's switched on.
- `/u/a,b` and the README card are the same bytes as before.
- Tailwind is told not to read `src/rtx`, or words in it would turn into classes in
  everybody's stylesheet.

## Sound

On when the grass is, and off when it's off or out of sight. `src/rtx/sound/grass.ts` is all
of it and `player.ts` turns it on and off. It's five recordings, 1.3 MB, loaded only when it plays: `clips/SOURCES.md` says whose they are and
what was done to them.

- In the grass you hear somebody going through tall grass, for as long as the hand moves and
  0.3 s after. Quicker is louder and brighter, taller and thicker is louder, and it comes
  from where the hand is.
- Off the bed it's dry stubble, so it's the same recording without its body, and quieter. An
  empty day is soil and makes next to no sound.
- Behind it there's a meadow until dark and crickets after, and wind when a gust goes by.

A browser won't make a sound before there's been a click, so for somebody who opens a link it
starts at their first one, wherever it is.

## Day and night

It opens a little before sunset and the day goes by from there: sunset in about ten seconds,
night by twenty five, and all the way round in a minute and a half. `PASSING` in
`src/rtx/place/hours.ts` says how fast each hour goes. The sun and the moon can be dragged,
and it carries on from where they're let go. With reduced motion on, the sun stays where it is.
