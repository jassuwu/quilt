import type { SoundSet } from "./set";
import { STRINGS } from "./strings/day";
import { createHand, REST } from "./strings/hand";
import { harp, type Harp } from "./strings/harp";

type Air = Parameters<Harp["air"]>[0];
type Said = Air | Parameters<Harp["pluck"]>;

/**
 * On the audio thread where that's allowed. Where it isn't (an old browser,
 * plain http, a strict policy) the same harp plays from this one.
 */
async function build(
  ctx: BaseAudioContext,
  seed: number,
): Promise<{ node: AudioNode; say(what: Said): void; stop(): void }> {
  try {
    const url = URL.createObjectURL(
      new Blob(
        [
          `const harp=${harp};registerProcessor("quilt-strings",class extends AudioWorkletProcessor{constructor(o){super();const{strings,seed}=o.processorOptions;this.h=harp(sampleRate,strings,seed);this.on=true;this.port.onmessage=({data:d})=>{if(d===0)this.on=false;else if(Array.isArray(d))this.h.pluck(...d);else this.h.air(d)}}process(_,[o]){this.h.render(o[0],o[1],currentFrame);return this.on}})`,
        ],
        { type: "text/javascript" },
      ),
    );
    await ctx.audioWorklet
      .addModule(url)
      .finally(() => URL.revokeObjectURL(url));
    const node = new AudioWorkletNode(ctx, "quilt-strings", {
      numberOfInputs: 0,
      outputChannelCount: [2],
      processorOptions: { strings: STRINGS, seed },
    });
    return {
      node,
      say: (what) => node.port.postMessage(what),
      stop: () => node.port.postMessage(0),
    };
  } catch {
    const h = harp(ctx.sampleRate, STRINGS, seed);
    const node = ctx.createScriptProcessor(1024, 0, 2);
    let now = 0;
    node.onaudioprocess = ({ outputBuffer: b, playbackTime }) => {
      now = Math.round(playbackTime * ctx.sampleRate);
      h.render(b.getChannelData(0), b.getChannelData(1), now);
    };
    return {
      node,
      say: (what) => (Array.isArray(what) ? h.pluck(...what) : h.air(what)),
      stop: () => (node.onaudioprocess = null),
    };
  }
}

export const set: SoundSet = {
  name: "strings",
  made: "a harp made in code. each day plucks a string, and the wind sounds the same strings",

  async start(ctx, out) {
    const { node, say, stop } = await build(ctx, (Math.random() * 2 ** 31) | 0);
    node.connect(out);
    const hand = createHand(Math.random);
    let told = -1;
    let rested = 0;

    return {
      frame(heard, at) {
        for (const p of hand(heard.hand, at, heard.dt))
          say([
            Math.round(p.at * ctx.sampleRate),
            p.string,
            p.hard,
            p.pan,
            p.stiff,
          ]);
        // A hand that rests on the strings stops them. One going by doesn't.
        const resting = heard.hand !== null && heard.hand.speed < REST;
        rested = resting ? rested + heard.dt : 0;
        // Air doesn't turn in a sixtieth of a second.
        if (at - told < 0.05) return;
        told = at;
        say({
          gust: heard.gust,
          pan: heard.gustPan,
          hour: heard.hour,
          altitude: heard.altitude,
          still: rested > 0.08 ? 1 : 0,
        });
      },
      stop() {
        stop();
        node.disconnect();
      },
    };
  },
};
