import { colord } from "colord";
import { pipetteSvg } from "../../fixes-utils/svgs.js";

// Magnifier: LOUPE_CELLS x LOUPE_CELLS source pixels, each drawn LOUPE_CELL_SIZE px big.
const LOUPE_CELLS = 43;
const LOUPE_CELL_SIZE = 3;
// The picked color is the average of a SAMPLE_SIZE x SAMPLE_SIZE block around
// the cursor, so noisy/grainy images still give a sensible color.
const SAMPLE_SIZE = 7;
const LOUPE_SIZE = LOUPE_CELLS * LOUPE_CELL_SIZE;
// Very large backgrounds are downscaled before sampling, which is plenty for picking colors.
const MAX_SAMPLE_SIZE = 2560;
const ANIMATION_MS = 380;
const EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)";

let activeSession: Promise<string | null> | null = null;

type EyedropperOptions = {
  // Image to pick from (data URL, extension URL or http URL).
  src: string;
  // Element the image "expands out of" (and shrinks back into).
  origin?: HTMLElement | null;
  // Where to mount the overlay. Use a dialog's wrapper so its outside-click handling ignores it.
  container?: HTMLElement;
};

async function loadSampleCanvas(src: string) {
  // fetch + createImageBitmap keeps the canvas untainted for extension and data URLs.
  const blob = await (await fetch(src)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(
    1,
    MAX_SAMPLE_SIZE / Math.max(bitmap.width, bitmap.height)
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No 2d context");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return { canvas, pixels, blob };
}

function animationsEnabled() {
  return document.body.classList.contains("enableAnimations");
}

// Transform + clip that makes the full image look exactly like the
// object-fit: cover preview it came from.
function originKeyframe(image: HTMLElement, origin: HTMLElement): Keyframe {
  const from = origin.getBoundingClientRect();
  const to = image.getBoundingClientRect();
  if (!from.width || !to.width) return { opacity: 0 };
  const scale = Math.max(from.width / to.width, from.height / to.height);
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const insetX = (to.width - from.width / scale) / 2;
  const insetY = (to.height - from.height / scale) / 2;
  const radius = parseFloat(getComputedStyle(origin).borderTopLeftRadius) || 0;
  return {
    transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
    clipPath: `inset(${insetY}px ${insetX}px round ${radius / scale}px)`,
  };
}

/**
 * Lets the user pick a color from an image. The image expands into a
 * fullscreen overlay with a magnifying loupe as cursor.
 * Resolves with a hex color, or null when cancelled.
 */
export function pickColorFromImage(
  options: EyedropperOptions
): Promise<string | null> {
  if (activeSession) return activeSession;
  activeSession = runEyedropper(options).finally(() => {
    activeSession = null;
  });
  return activeSession;
}

async function runEyedropper({
  src,
  origin,
  container = document.body,
}: EyedropperOptions): Promise<string | null> {
  const { canvas, pixels, blob } = await loadSampleCanvas(src);
  const objectUrl = URL.createObjectURL(blob);

  const overlay = document.createElement("div");
  overlay.classList.add("smpp-eyedropper-overlay");

  const image = document.createElement("img");
  image.classList.add("smpp-eyedropper-image");
  image.draggable = false;
  image.src = objectUrl;
  // Fill as much of the screen as possible, also when the source is small.
  image.style.width = `min(92vw, 160rem, calc((100vh - 10rem) * ${
    canvas.width / canvas.height
  }))`;

  const hint = document.createElement("div");
  hint.classList.add("smpp-eyedropper-hint");
  const hintIcon = document.createElement("span");
  hintIcon.classList.add("smpp-eyedropper-hint-icon");
  hintIcon.innerHTML = pipetteSvg;
  const hintText = document.createElement("span");
  hintText.textContent = "Click anywhere on the image to pick a color";
  const hintKey = document.createElement("span");
  hintKey.classList.add("smpp-eyedropper-hint-sub");
  hintKey.textContent = "Esc to cancel";
  hint.append(hintIcon, hintText, hintKey);

  const loupe = document.createElement("div");
  loupe.classList.add("smpp-eyedropper-loupe");
  const loupeCanvas = document.createElement("canvas");
  loupeCanvas.width = LOUPE_SIZE;
  loupeCanvas.height = LOUPE_SIZE;
  loupeCanvas.classList.add("smpp-eyedropper-loupe-canvas");
  const loupeLabel = document.createElement("div");
  loupeLabel.classList.add("smpp-eyedropper-loupe-label");
  const loupeSwatch = document.createElement("span");
  loupeSwatch.classList.add("smpp-eyedropper-loupe-swatch");
  const loupeHex = document.createElement("span");
  loupeLabel.append(loupeSwatch, loupeHex);
  loupe.append(loupeCanvas, loupeLabel);

  overlay.append(image, hint, loupe);
  container.appendChild(overlay);

  try {
    await image.decode();
  } catch {
    // Still usable, the layout just won't be known before the first frame.
  }

  const loupeCtx = loupeCanvas.getContext("2d");
  if (loupeCtx) loupeCtx.imageSmoothingEnabled = false;

  const animate = animationsEnabled();
  const fromFrame = origin ? originKeyframe(image, origin) : { opacity: 0 };
  const toFrame: Keyframe = {
    transform: "translate(0px, 0px) scale(1)",
    clipPath: `inset(0px 0px round ${
      parseFloat(getComputedStyle(image).borderTopLeftRadius) || 0
    }px)`,
    opacity: 1,
  };
  if (origin) origin.style.visibility = "hidden";
  overlay.classList.add("open");
  if (animate) {
    image.animate([fromFrame, toFrame], {
      duration: ANIMATION_MS,
      easing: EASING,
    });
  }

  let currentHex: string | null = null;

  function sampleAt(clientX: number, clientY: number) {
    const rect = image.getBoundingClientRect();
    const rx = (clientX - rect.left) / rect.width;
    const ry = (clientY - rect.top) / rect.height;
    if (rx < 0 || rx >= 1 || ry < 0 || ry >= 1) return null;
    const x = Math.min(canvas.width - 1, Math.floor(rx * canvas.width));
    const y = Math.min(canvas.height - 1, Math.floor(ry * canvas.height));
    const half = Math.floor(SAMPLE_SIZE / 2);
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    for (let sy = y - half; sy <= y + half; sy++) {
      if (sy < 0 || sy >= canvas.height) continue;
      for (let sx = x - half; sx <= x + half; sx++) {
        if (sx < 0 || sx >= canvas.width) continue;
        const i = (sy * canvas.width + sx) * 4;
        r += pixels[i] ?? 0;
        g += pixels[i + 1] ?? 0;
        b += pixels[i + 2] ?? 0;
        count++;
      }
    }
    const hex = colord({
      r: Math.round(r / count),
      g: Math.round(g / count),
      b: Math.round(b / count),
    }).toHex();
    return { x, y, hex };
  }

  // 0.5rem corner radius for the outlined sample block.
  const sampleRadius =
    0.5 *
    (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

  function drawLoupe(x: number, y: number) {
    if (!loupeCtx) return;
    const half = Math.floor(LOUPE_CELLS / 2);
    loupeCtx.clearRect(0, 0, LOUPE_SIZE, LOUPE_SIZE);
    loupeCtx.drawImage(
      canvas,
      x - half,
      y - half,
      LOUPE_CELLS,
      LOUPE_CELLS,
      0,
      0,
      LOUPE_SIZE,
      LOUPE_SIZE
    );
    // Outline the block that gets averaged into the picked color.
    const c = (half - Math.floor(SAMPLE_SIZE / 2)) * LOUPE_CELL_SIZE;
    const size = SAMPLE_SIZE * LOUPE_CELL_SIZE;
    loupeCtx.lineWidth = 2;
    loupeCtx.strokeStyle = "rgba(0, 0, 0, 0.6)";
    loupeCtx.beginPath();
    loupeCtx.roundRect(c - 1, c - 1, size + 2, size + 2, sampleRadius + 2);
    loupeCtx.stroke();
    loupeCtx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    loupeCtx.beginPath();
    loupeCtx.roundRect(c + 1, c + 1, size - 2, size - 2, sampleRadius);
    loupeCtx.stroke();
  }

  function update(e: PointerEvent | MouseEvent) {
    const sample = sampleAt(e.clientX, e.clientY);
    overlay.classList.toggle("over-image", !!sample);
    if (!sample) {
      currentHex = null;
      return;
    }
    currentHex = sample.hex;
    loupe.style.left = `${e.clientX}px`;
    loupe.style.top = `${e.clientY}px`;
    loupe.style.setProperty("--picked-color", sample.hex);
    loupeHex.textContent = sample.hex;
    drawLoupe(sample.x, sample.y);
  }

  return new Promise<string | null>((resolve) => {
    let finished = false;

    const stop = (e: Event) => e.stopPropagation();

    function finish(result: string | null) {
      if (finished) return;
      finished = true;
      window.removeEventListener("keydown", onKeyDown, true);
      overlay.classList.remove("open", "over-image");
      overlay.classList.add("closing");

      const cleanup = () => {
        overlay.remove();
        URL.revokeObjectURL(objectUrl);
        if (origin) origin.style.visibility = "";
      };

      if (animate && origin && origin.isConnected) {
        const back = originKeyframe(image, origin);
        image
          .animate([toFrame, back], {
            duration: ANIMATION_MS * 0.8,
            easing: EASING,
            fill: "forwards",
          })
          .finished.then(cleanup, cleanup);
      } else if (animate) {
        setTimeout(cleanup, 200);
      } else {
        cleanup();
      }
      resolve(result);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Don't let the dialog underneath close as well.
      e.stopImmediatePropagation();
      e.preventDefault();
      finish(null);
    }

    overlay.addEventListener("pointermove", update);
    // Keep the color picker's / dialog's outside-click handlers from firing.
    overlay.addEventListener("mousedown", stop);
    overlay.addEventListener("pointerdown", stop);
    overlay.addEventListener("click", (e) => {
      e.stopPropagation();
      update(e);
      finish(currentHex);
    });
    overlay.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      finish(null);
    });
    window.addEventListener("keydown", onKeyDown, true);
  });
}
