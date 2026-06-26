import { track } from "@vercel/analytics";

/**
 * The share page's three affordances: copy the clean permalink, copy the README
 * embed snippet, download the card as a png. The page is otherwise static SSR;
 * this only enhances the buttons. Everything it needs is in data-* attributes,
 * so it stays in lockstep with what the server rendered.
 */
const root = document.querySelector<HTMLElement>("#quilt-actions");

const pageUrl = root?.dataset.pageUrl;
const svgPath = root?.dataset.svgPath; // same-origin, so the canvas stays untainted
const embed = root?.dataset.embed;
const pngName = root?.dataset.pngName ?? "quilt.png";

const copyLinkBtn = document.querySelector<HTMLButtonElement>("#copy-link");
const copyEmbedBtn = document.querySelector<HTMLButtonElement>("#copy-embed");
const downloadBtn = document.querySelector<HTMLButtonElement>("#download-png");

function feedback(
  button: HTMLButtonElement,
  text: string,
  idleLabel: string,
): void {
  navigator.clipboard
    .writeText(text)
    .then(() => {
      button.textContent = "copied";
      setTimeout(() => (button.textContent = idleLabel), 1500);
    })
    .catch(() => {
      button.textContent = "press ⌘C";
      setTimeout(() => (button.textContent = idleLabel), 1500);
    });
}

copyLinkBtn?.addEventListener("click", () => {
  if (!copyLinkBtn || !pageUrl) return;
  track("copy link", { surface: "share" });
  // on a phone the native sheet beats a clipboard toast
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    void navigator.share({ url: pageUrl }).catch(() => {});
    return;
  }
  feedback(copyLinkBtn, pageUrl, "copy link");
});

copyEmbedBtn?.addEventListener("click", () => {
  if (!copyEmbedBtn || !embed) return;
  track("copy embed", { surface: "share" });
  feedback(copyEmbedBtn, embed, "copy embed");
});

downloadBtn?.addEventListener("click", async () => {
  if (!downloadBtn || !svgPath) return;
  track("download png", { surface: "share" });
  const fail = () => {
    downloadBtn.textContent = "couldn't render";
    setTimeout(() => (downloadBtn.textContent = "download png"), 1500);
  };
  try {
    // rasterize the self-contained embed card: same-origin SVG → <img> →
    // canvas → png. (system font, no external refs, so the canvas is clean.)
    const res = await fetch(svgPath);
    if (!res.ok) return fail();
    const svgStr = await res.text();
    const svgUrl = URL.createObjectURL(
      new Blob([svgStr], { type: "image/svg+xml" }),
    );
    const img = new Image();
    img.onload = () => {
      const scale = 2; // crisp on retina and social-feed zoom
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth * scale;
      canvas.height = img.naturalHeight * scale;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) return;
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = pngName;
          a.click();
          URL.revokeObjectURL(a.href);
        }, "image/png");
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      fail();
    };
    img.src = svgUrl;
  } catch {
    fail();
  }
});
