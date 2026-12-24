import type { BedSetup, LiveBed } from "./view";

/**
 * Grows a bed on this machine, or doesn't (null), and then the page shows a
 * photograph. An engine that starts and then can't is a machine that said yes
 * and meant no.
 */
export async function grow(setup: BedSetup): Promise<LiveBed | null> {
  if (setup.debug?.has("photo") || !hasGraphics()) return null;
  let bed: LiveBed | undefined;
  try {
    bed = (await import("./webgl")).start(setup);
    await bed.ready;
    return bed;
  } catch (e) {
    console.warn("quilt: no live grass here, so a photograph.", e);
    bed?.destroy();
    return null;
  }
}

function hasGraphics(): boolean {
  try {
    // The caveat is a graphics card played by the processor: it would draw
    // this, at about a frame a second.
    const gl = document.createElement("canvas").getContext("webgl2", {
      failIfMajorPerformanceCaveat: true,
    });
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}
