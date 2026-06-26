import { isValidUsername } from "./contributions";
import { PRESETS, type Theme } from "./levels";
import { MAX_ACCOUNTS } from "./parse";
import { isHexColor } from "./svg";

/**
 * The look of a quilt, resolved from request params. The single reading shared
 * by every serialization of a quilt — the embeddable `/u/[users].svg` and the
 * `/u/[users]` share page — so a given set of params always means the same
 * card, whichever route renders it. Mirrors `lookFromParams` in the client.
 */
export interface QuiltLook {
  theme: Theme;
  /** Card background (hex), if a preset or explicit `bg` set one. */
  bg?: string;
  /** Base ramp colour (hex), if a preset or explicit `color` set one. */
  color?: string;
}

/**
 * Resolve the look from URL params: `?theme=` names a preset (dracula, nord, …)
 * or the plain light theme; explicit `?color`/`?bg` hex params override the
 * preset's parts.
 */
export function parseQuiltLook(params: URLSearchParams): QuiltLook {
  const themeParam = params.get("theme") ?? "";
  const preset = Object.hasOwn(PRESETS, themeParam)
    ? PRESETS[themeParam]
    : undefined;
  const theme = preset?.theme ?? (themeParam === "light" ? "light" : "dark");
  const bgParam = params.get("bg");
  const colorParam = params.get("color");
  const bg = bgParam && isHexColor(bgParam) ? bgParam : preset?.bg;
  const color =
    colorParam && isHexColor(colorParam) ? colorParam : preset?.color;
  return { theme, bg, color };
}

/**
 * The accounts to stitch, read from the `[users]` path segment: comma-split,
 * trimmed, capped at MAX_ACCOUNTS, then validated. Same order, same cap as the
 * embed route — so the page and the snippet it offers never disagree.
 */
export function parseAccounts(usersParam: string | undefined): string[] {
  return (usersParam ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, MAX_ACCOUNTS)
    .filter(isValidUsername);
}

/** A 4-digit `?y=` year, or "last" (the trailing 12 months). */
export function parseYearParam(y: string | null): number | "last" {
  return y && /^\d{4}$/.test(y) ? Number(y) : "last";
}
