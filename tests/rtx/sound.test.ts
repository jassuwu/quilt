import { describe, expect, test } from "bun:test";
import { nightAt, stirOf, underOf } from "../../src/rtx/sound/grass";
import type { Heard } from "../../src/rtx/view";

type Hand = NonNullable<Heard["hand"]>;
const hand = (over: Partial<Hand>): Hand => ({
  speed: 10,
  on: "grass",
  near: 1,
  pan: 0,
  week: 3,
  weekday: 3,
  height: 0.6,
  density: 0.8,
  stiffness: 0.2,
  ...over,
});

describe("what the hand sounds like", () => {
  test("nothing, when there's no hand or it's still", () => {
    expect(stirOf(null)).toBe(0);
    expect(stirOf(hand({ speed: 0 }))).toBe(0);
  });

  test("more the faster it goes, up to a point", () => {
    const [slow, brisk, wild, wilder] = [2, 12, 40, 400].map((speed) =>
      stirOf(hand({ speed })),
    );
    expect(slow).toBeGreaterThan(0.1);
    expect(brisk).toBeGreaterThan(slow * 2);
    expect(wilder).toBe(wild);
  });

  test("tall thick grass over thin, stubble dry, soil next to nothing", () => {
    const tall = underOf(hand({ height: 1, density: 1 }));
    const thin = underOf(hand({ height: 0.2, density: 0.4 }));
    const off = underOf(hand({ on: "stubble", height: 0, density: 0 }));
    const soil = underOf(hand({ on: "soil", height: 0, density: 0 }));
    expect(tall.grass).toBeGreaterThan(thin.grass * 2);
    expect(off.grass).toBe(0);
    expect(off.dry).toBeGreaterThan(soil.dry * 4);
    expect(soil.dry).toBeGreaterThan(0);
  });

  test("less from further off", () => {
    expect(underOf(hand({ near: 0.3 })).grass).toBeLessThan(
      underOf(hand({})).grass,
    );
  });
});

test("the crickets are out at night and not at sunset", () => {
  expect(nightAt(18.67)).toBe(0);
  expect(nightAt(12)).toBe(0);
  expect(nightAt(23)).toBe(1);
  expect(nightAt(2)).toBe(1);
  expect(nightAt(20.3)).toBeGreaterThan(0.2);
  expect(nightAt(20.3)).toBeLessThan(0.8);
});
