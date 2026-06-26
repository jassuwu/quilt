# 0006 — A share page for an account combination

Revisits [0005](0005-vercel-adapter-for-embed-endpoint.md).

## Context

`/u/{accounts}.svg` is tuned for `<img>` embeds: GitHub's camo proxy needs intrinsic
pixel dimensions, so the card hard-codes `width`/`height`. Opened **directly** in a
browser, that same file lays out as a fixed-size box in the top-left of a white page —
small and ugly. A user hit exactly this. The properties that make the file a good embed
are what make it a bad page; one SVG can't be both.

Meanwhile `/u/{accounts}` (no extension) only **302-redirected to `/?u={accounts}`** — the
query-string editor — so a human who stripped `.svg`, or guessed the URL, landed on the
tool instead of a destination.

## Decision

Treat "the merged quilt for these accounts (+ look/year)" as **one resource with two
representations**, selected by extension:

- `/u/{accounts}` → a server-rendered **share page** (HTML): one quilt rendered once (the
  responsive, background-less variant), framed on the look's background, with the merged
  numbers (total · longest streak · active days) and a per-account split. View-only and
  fully static — the address bar is the share link; copy/embed/PNG live in the tool, one
  quiet "open in quilt →" away. This is now the canonical permalink.
- `/u/{accounts}.svg` → unchanged: the fixed-size embed card for READMEs.

The look/year params are read by one shared parser (`src/lib/quiltRequest.ts`) so a given
URL means the same card whichever route renders it. The page reuses the same merge +
`src/lib/svg.ts` renderer — no second quilt. The tool's "copy link" and the embed snippet's
wrapping link emit the `/u/` permalink, not `/?u=`; the tool's format dropdown gained a
`permalink` option (and `url` → `svg url`).

## Consequences

- `/?u=` is the **editor**; `/u/{accounts}` is the **published artifact**. The redirect
  reverses: the clean URL is a real page, not a bounce to the query string.
- A non-`.svg` extension (`.png`, `.json`, …) redirects to the clean permalink rather than
  silently dropping the suffixed account; `.svg` still wins for `/u/….svg`.
- The page is SSR (`prerender = false`), so its OpenGraph/title land in the first byte and
  the permalink unfurls. The per-combo OG **image** is still the deferred `/u/{accounts}.png`
  (see [0005](0005-vercel-adapter-for-embed-endpoint.md)); the page uses the default card
  until then.
- Because the embed SVG is now also inlined into an HTML document, the renderer escapes the
  upstream `date`/`count` it interpolates (defense-in-depth for the new `set:html` surface).
