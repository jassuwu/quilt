# Where these come from

All of them are on Freesound under CC0 1.0 (public domain, no credit needed), checked on
each page on 24 December 2026. They were cut from Freesound's own high quality previews,
which are mp3s, and saved again as mp3s.

| file          | what you hear                   | recording                                                        | by         | seconds used                        |
| ------------- | ------------------------------- | ---------------------------------------------------------------- | ---------- | ----------------------------------- |
| `brush.mp3`   | a quick hand in the grass       | [575455](https://freesound.org/people/TRP/sounds/575455/)        | TRP        | 4–8, 12–16, 28–32, 64–72, 88–92     |
| `comb.mp3`    | a slow one, and the dry stubble | the same                                                         | TRP        | 36–44, 48–52, 60–64, 76–80, 104–108 |
| `evening.mp3` | the meadow until it's dark      | [857809](https://freesound.org/people/myLoop/sounds/857809/)     | myLoop     | 2–29                                |
| `night.mp3`   | the crickets after that         | [521844](https://freesound.org/people/MrFossy/sounds/521844/)    | MrFossy    | 6–33                                |
| `wind.mp3`    | a gust                          | [613960](https://freesound.org/people/Garuda1982/sounds/613960/) | Garuda1982 | 51–63                               |

575455 is somebody walking slowly through tall, dry grass.

## What was done to them

- `brush` and `comb`: everything under 130 Hz off, swells evened out by half, single bumps
  brought down to nine times the level round them, the pieces joined with 0.15 s fades and
  set to −23 dB RMS. It's one layer on purpose: two on top of each other measure as hiss.
- `evening`: under 200 Hz off, and the insects that hold one note at 4.5 kHz down 14 dB.
- `night`: under 250 Hz off, and 6 dB less above 4.5 kHz.
- `wind`: under 200 Hz off, and 5 dB less above 5 kHz.
- The last three are loops: the end faded into the start over 2 or 3 s, and a tenth of a
  second of the loop repeated past either end, for `LOOP_FROM` in `grass.ts`.
