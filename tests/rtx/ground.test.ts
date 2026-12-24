import { expect, test } from "bun:test";
import { look, shotAt } from "../../src/rtx/place/camera";
import { crumbMesh, patchesNear, patchMesh } from "../../src/rtx/webgl/ground";

const weeks = 53;
const REACH = 3.8;
const at = (height: number, aspect: number, week = 30) =>
  look(shotAt(height, week, { weeks, aspect, tall: () => 0.8 }), aspect);

for (const aspect of [1.6, 0.56, 0.46])
  test(`every bit of soil you kneel over is laid lump by lump, at ${aspect}`, () => {
    const cam = at(2, aspect);
    const { eye, fwd, right, tanX } = cam;
    const laid = new Set(
      patchesNear(cam, weeks, REACH).map(([x, z]) => `${x} ${z}`),
    );
    expect(laid.size).toBeGreaterThan(3);
    expect(laid.size).toBeLessThan(40);
    for (let x = eye[0] - 4; x < eye[0] + 4; x += 0.09)
      for (let z = -1; z < 8; z += 0.09) {
        const v = [x - eye[0], -eye[1], z - eye[2]];
        const dot = (a: readonly number[]) =>
          a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
        const deep = dot(fwd);
        if (deep < 0.05 || Math.abs(dot(right)) > deep * tanX) continue;
        if (Math.hypot(...v) < REACH)
          expect(laid).toContain(`${Math.floor(x)} ${Math.floor(z)}`);
      }
  });

test("from standing height, or off the end of the bed, there are none", () => {
  expect(patchesNear(at(1, 1.6), weeks, REACH)).toEqual([]);
  expect(patchesNear(at(0, 1.6), weeks, REACH)).toEqual([]);
  for (const [x, z] of patchesNear(at(2, 1.6, 52), weeks, REACH)) {
    expect(x).toBeLessThanOrEqual(weeks);
    expect(z).toBeLessThanOrEqual(7);
  }
});

test("a patch reaches its own edges, so two of them meet", () => {
  const { points, index } = patchMesh(20);
  expect(Math.min(...points)).toBe(0);
  expect(Math.max(...points)).toBe(1);
  expect(index.length).toBe(20 * 20 * 6);
  expect(Math.max(...index)).toBe(21 * 21 - 1);
});

test("a loose crumb is a crumb: it stands up, and it isn't a boulder", () => {
  const { points, index } = crumbMesh(40);
  const lying = new Map<string, number>();
  for (let i = 0; i < points.length; i += 5) {
    const [x, z, ...out] = points.subarray(i, i + 5);
    expect(Math.min(x, z)).toBeGreaterThanOrEqual(0);
    expect(Math.max(x, z)).toBeLessThan(1);
    // no size at all is how the shader knows it from the ground
    expect(Math.hypot(...out)).toBeGreaterThan(0);
    expect(Math.hypot(...out)).toBeLessThan(0.13);
    const at = `${x} ${z}`;
    lying.set(at, Math.max(lying.get(at) ?? 0, out[1]));
  }
  expect(lying.size).toBe(40);
  for (const high of lying.values()) expect(high).toBeGreaterThan(0.004);
  expect(Math.max(...index)).toBeLessThan(points.length / 5);
});
