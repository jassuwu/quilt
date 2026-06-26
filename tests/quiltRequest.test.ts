import { describe, expect, test } from "bun:test";
import {
  parseAccounts,
  parseQuiltLook,
  parseYearParam,
} from "../src/lib/quiltRequest";

const look = (search: string) => parseQuiltLook(new URLSearchParams(search));

describe("parseQuiltLook", () => {
  test("defaults to the dark theme with no overrides", () => {
    expect(look("")).toEqual({
      theme: "dark",
      bg: undefined,
      color: undefined,
    });
  });

  test("reads the plain light theme", () => {
    expect(look("theme=light")).toMatchObject({ theme: "light" });
  });

  test("expands a named preset to its theme + bg + color", () => {
    expect(look("theme=dracula")).toEqual({
      theme: "dark",
      bg: "#282a36",
      color: "#bd93f9",
    });
  });

  test("explicit hex color/bg override the preset's parts", () => {
    expect(look("theme=dracula&color=ff6ac1&bg=160e23")).toEqual({
      theme: "dark",
      bg: "160e23",
      color: "ff6ac1",
    });
  });

  test("ignores invalid hex, keeping the preset value", () => {
    expect(look("theme=dracula&color=notahex")).toMatchObject({
      color: "#bd93f9",
    });
  });

  test("an unknown theme name falls back to dark with no ramp", () => {
    expect(look("theme=bogus")).toEqual({
      theme: "dark",
      bg: undefined,
      color: undefined,
    });
  });
});

describe("parseAccounts", () => {
  test("splits, trims and drops empties", () => {
    expect(parseAccounts(" jassuwu , torvalds ")).toEqual([
      "jassuwu",
      "torvalds",
    ]);
  });

  test("filters out invalid usernames", () => {
    expect(parseAccounts("jassuwu,not__valid,torvalds")).toEqual([
      "jassuwu",
      "torvalds",
    ]);
  });

  test("caps at MAX_ACCOUNTS before validating", () => {
    const many = Array.from({ length: 15 }, (_, i) => `user${i}`).join(",");
    expect(parseAccounts(many)).toHaveLength(10);
  });

  test("returns [] for missing input", () => {
    expect(parseAccounts(undefined)).toEqual([]);
  });
});

describe("parseYearParam", () => {
  test("accepts a 4-digit year", () => {
    expect(parseYearParam("2024")).toBe(2024);
  });

  test("falls back to 'last' for junk or null", () => {
    expect(parseYearParam(null)).toBe("last");
    expect(parseYearParam("last")).toBe("last");
    expect(parseYearParam("24")).toBe("last");
    expect(parseYearParam("20245")).toBe("last");
  });
});
