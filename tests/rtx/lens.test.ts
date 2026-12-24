import { expect, test } from "bun:test";
import { gone, sheets } from "../../src/rtx/webgl/lens";

const most = 14;
const focus = 3;
const range = [0.08, 420] as const;
/** The same sum the shaders do: blur in pixels, then how far gone that is. */
const softness = (d: number) => {
  const t = Math.min(1, Math.max(0, (most * (1 - focus / d) - 0.8) / 2.4));
  return t * t * (3 - 2 * t);
};
/** What the sheets leave on something this far away. */
const marked = (d: number) => {
  const [near, far] = range;
  const depth = (far + near - (2 * far * near) / d) / (far - near);
  return sheets(most, focus, range).reduce(
    (was, [at, much]) => (depth > at ? much : was),
    0,
  );
};

test("a thing is as far gone as the lens says, where the lens says", () => {
  for (const much of [0.05, 0.3, 0.5, 0.8, 0.95])
    expect(softness(gone(most, focus, much))).toBeCloseTo(much, 5);
});

test("the sheets mark everything within a step of how soft it is", () => {
  for (let d = 0.1; d < 400; d *= 1.02)
    expect(Math.abs(marked(d) - softness(d))).toBeLessThan(1 / 12 + 1e-6);
});

test("what's in focus or nearer is never marked, and the sky always is", () => {
  for (const d of [0.1, 1, focus, focus * 1.03]) expect(marked(d)).toBe(0);
  expect(marked(419)).toBe(1);
});

test("a lens too small to blur anything hangs no sheets", () => {
  expect(sheets(0.5, focus, range)).toEqual([]);
  expect(gone(0, focus, 0.5)).toBe(Infinity);
});
