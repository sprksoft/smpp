import { isFirefox } from "../main.js";

// Grain: a fine noise texture on the UI's surfaces, like the background grain
// in Zen, Arc and Yab. The noise is painted as an extra background layer of
// every element that has a background color of its own, so it scrolls and
// moves with that element instead of sitting still on top of the screen.
// The CSS is in styles/smpp/grain.css.

const GRAINY = "smpp-grainy";
// Each surface also gets the class of its lightness band, which picks its tile.
const BANDS = 10;
const BAND_CLASSES = Array.from(
  { length: BANDS },
  (_, band) => `smpp-grain-b${band}`
);

let observer: MutationObserver | null = null;
let pending = new Set<Element>();
let flushTimer: number | null = null;

// The tile is 155 CSS pixels, like Zen's grain. It is drawn at the screen's
// own pixel density so every grain is exactly one device pixel: resampling
// would blur it into blotches.
const TILE_SIZE = 155;
// How much the grain varies the lightness (CIE L*, 0-100) at slider 100.
const MAX_SPREAD = 5;

let tileStyle: HTMLStyleElement | null = null;
let spread = 0;
// Bumped on every strength change, so a tile that finishes decoding after a
// newer one was asked for is dropped.
let generation = 0;
type Tile = { css: string; blobUrl: string | null };
// The tiles that are decoded and in the stylesheet, per band.
const tiles = new Map<number, Tile>();
// Bands being made right now, with the generation they are made for.
const making = new Map<number, number>();

// --- Color math -----------------------------------------------------------

const toLinear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const fromLinear = (y: number) =>
  y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055;
// CIE L*, perceived lightness, from linear luminance.
const lightness = (y: number) =>
  y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27;
const fromLightness = (l: number) =>
  l > 8 ? ((l + 16) / 116) ** 3 : (l * 27) / 24389;

// --- The noise ------------------------------------------------------------

// One fixed set of random numbers, so changing the strength changes how
// strong the grain is, not where its specks are.
let noise: Float32Array | null = null;
function getNoise(size: number): Float32Array {
  if (noise?.length === size * size) return noise;
  noise = new Float32Array(size * size);
  for (let i = 0; i < noise.length; i++) {
    // The sum of three uniform numbers is close enough to a normal curve.
    noise[i] = (Math.random() + Math.random() + Math.random() - 1.5) * 2;
  }
  return noise;
}

// Grain like Zen's: specks of random transparency, independent per pixel (no
// clumps), laid straight over the surface. Unlike Zen's black-only specks,
// positive noise is a white speck and negative noise a black one: black
// alone is invisible on dark colors, and on light colors it has to be strong
// enough to darken the whole surface.
//
// The speck strengths are tuned per lightness band so that
// - the grain varies the lightness by `spread` (in L*, so it looks equally
//   strong on dark and light surfaces), and
// - the average light stays the same (the eye averages fine texture in
//   linear light), so the grain doesn't brighten or darken the surface.
// Near black and white one of the two can't be met exactly; the grain is
// then a little lighter or weaker there.
type Specks = { white: number; black: number };

function measure(
  gray: number,
  specks: Specks,
  sample: Float32Array
): { mean: number; spread: number } {
  let sum = 0;
  let sumL = 0;
  let sumL2 = 0;
  for (const n of sample) {
    const alpha = Math.min(1, n > 0 ? specks.white * n : -specks.black * n);
    const y = toLinear(gray * (1 - alpha) + (n > 0 ? alpha : 0));
    const l = lightness(y);
    sum += y;
    sumL += l;
    sumL2 += l * l;
  }
  const count = sample.length;
  const meanL = sumL / count;
  return {
    mean: sum / count,
    spread: Math.sqrt(Math.max(0, sumL2 / count - meanL * meanL)),
  };
}

function bisect(low: number, high: number, tooLow: (x: number) => boolean) {
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (tooLow(middle)) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function solveSpecks(band: number, sample: Float32Array): Specks {
  // The middle of the band, as a gray.
  const y = fromLightness(((band + 0.5) * 100) / BANDS);
  const gray = fromLinear(y);
  // For a given white strength, the black strength that keeps the average.
  const balanced = (white: number): Specks => ({
    white,
    black: bisect(
      0,
      8,
      (black) => measure(gray, { white, black }, sample).mean > y
    ),
  });
  const white = bisect(
    0,
    8,
    (white) => measure(gray, balanced(white), sample).spread < spread
  );
  return balanced(white);
}

function drawTile(band: number): HTMLCanvasElement | null {
  const size = Math.round(TILE_SIZE * (window.devicePixelRatio || 1));
  const values = getNoise(size);
  const specks = solveSpecks(band, values.subarray(0, 1024));
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const image = context.createImageData(size, size);
  const data = image.data;
  for (let i = 0; i < values.length; i++) {
    const n = values[i] ?? 0;
    const alpha = Math.min(1, n > 0 ? specks.white * n : -specks.black * n);
    const value = n > 0 ? 255 : 0;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value;
    data[i * 4 + 3] = Math.round(alpha * 255);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// A short blob: URL, not the data: URL itself. The data URL is ~180 KB, and
// browsers carry that string through every style recalc of every grainy
// element: in WebKit that made each recalc of the start page ~13x slower,
// which stalled animations like the theme picker. Firefox keeps the data
// URL: a page can't load blob URLs that an extension script created there.
function encodeTile(canvas: HTMLCanvasElement): Tile & { src: string } {
  const dataUrl = canvas.toDataURL("image/png");
  if (isFirefox)
    return { css: `url("${dataUrl}")`, blobUrl: null, src: dataUrl };
  const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blobUrl = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
  return { css: `url("${blobUrl}")`, blobUrl, src: blobUrl };
}

function writeStyle() {
  if (!tileStyle) {
    tileStyle = document.createElement("style");
    tileStyle.id = "smpp-grain-tiles";
    (document.head ?? document.documentElement).appendChild(tileStyle);
  }
  let css = `:root { --smpp-grain-size: ${TILE_SIZE}px; }`;
  for (const [band, tile] of tiles) {
    css += `\n:root .${GRAINY}.${BAND_CLASSES[band]}:not(#\\#) { background-image: ${tile.css} !important; }`;
  }
  tileStyle.textContent = css;
}

function revokeLater(tile: Tile | undefined) {
  // After the new tile has been painted, so nothing flashes in between.
  if (tile?.blobUrl) {
    const url = tile.blobUrl;
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Makes the tile for a band and puts it in the stylesheet once it has
// decoded: a rule pointing at an image that is still decoding paints the
// surface without grain for a frame, which flashes.
function makeTile(band: number) {
  if (making.get(band) === generation) return;
  const forGeneration = generation;
  making.set(band, forGeneration);
  const canvas = drawTile(band);
  if (!canvas) {
    making.delete(band);
    return;
  }
  const tile = encodeTile(canvas);
  const image = new Image();
  image.src = tile.src;
  image
    .decode()
    .catch(() => {})
    .then(() => {
      // A newer strength was asked for in the meantime: its tile is coming.
      if (forGeneration !== generation || !observer) {
        if (tile.blobUrl) URL.revokeObjectURL(tile.blobUrl);
        return;
      }
      making.delete(band);
      revokeLater(tiles.get(band));
      tiles.set(band, { css: tile.css, blobUrl: tile.blobUrl });
      writeStyle();
    });
}

const SKIPPED_TAGS = new Set([
  "IMG",
  "CANVAS",
  "VIDEO",
  "IFRAME",
  "OPTION",
  "SCRIPT",
  "STYLE",
]);

// A computed color as [r, g, b] (0-255) and alpha (0-1). Plain rgb()/rgba()
// is read directly; anything else (oklch(), color(srgb ...) from color-mix,
// like the themed planner colors) is painted into a 1x1 canvas and read
// back, so the browser does the conversion. Cached per color string.
const colorCache = new Map<string, [number, number, number, number] | null>();
let colorContext: CanvasRenderingContext2D | null | undefined;
function readColor(color: string): [number, number, number, number] | null {
  const cached = colorCache.get(color);
  if (cached !== undefined) return cached;
  let result: [number, number, number, number] | null = null;
  const parts = color
    .match(/^rgba?\((.*)\)$/)?.[1]
    ?.split(",")
    .map(parseFloat);
  if (parts && parts.length >= 3 && !parts.some(isNaN)) {
    const [r = 0, g = 0, b = 0, alpha = 1] = parts;
    result = [r, g, b, alpha];
  } else {
    if (colorContext === undefined) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      colorContext = canvas.getContext("2d", { willReadFrequently: true });
    }
    if (colorContext) {
      colorContext.clearRect(0, 0, 1, 1);
      colorContext.fillStyle = color;
      colorContext.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = colorContext.getImageData(
        0,
        0,
        1,
        1
      ).data;
      // ImageData is not premultiplied: the values are the color itself.
      result = a ? [r, g, b, a / 255] : null;
    }
  }
  if (colorCache.size > 500) colorCache.clear();
  colorCache.set(color, result);
  return result;
}

// The lightness band of a computed background color, or null if it is
// transparent or can't be read. See-through colors (glass) count by their
// own color.
function bandOf(color: string): number | null {
  if (color === "transparent") return null;
  const rgba = readColor(color);
  if (!rgba || rgba[3] <= 0) return null;
  const [r, g, b] = rgba;
  const y =
    0.2126 * toLinear(r / 255) +
    0.7152 * toLinear(g / 255) +
    0.0722 * toLinear(b / 255);
  return Math.min(BANDS - 1, Math.floor((lightness(y) * BANDS) / 100));
}

// Pictures don't get grain: photos, previews, thumbnails, icons and avatars
// are often a container whose image only arrives later, and grain on a
// picture adds nothing.
const IMAGE_LIKE =
  /image|img|picture|photo|preview|thumb|avatar|pfp|icon|logo/i;
function isImageLike(element: Element): boolean {
  return (
    IMAGE_LIKE.test(element.id) ||
    IMAGE_LIKE.test(element.getAttribute("class") ?? "")
  );
}

function collect(root: Element, into: Element[]) {
  if (!(root instanceof HTMLElement) || SKIPPED_TAGS.has(root.tagName)) return;
  into.push(root);
  for (const element of root.getElementsByTagName("*")) {
    if (element instanceof HTMLElement && !SKIPPED_TAGS.has(element.tagName))
      into.push(element);
  }
}

// Writes, then reads, then writes, so the browser recalculates styles once.
function classify(elements: Element[]) {
  for (const element of elements)
    element.classList.remove(GRAINY, ...BAND_CLASSES);
  // A surface has a visible background color and no background image of its
  // own (icons, photos and gradients keep their look).
  const surfaces: [Element, number][] = [];
  for (const element of elements) {
    if (!element.isConnected || isImageLike(element)) continue;
    const style = getComputedStyle(element);
    if (style.backgroundImage !== "none") continue;
    const band = bandOf(style.backgroundColor);
    if (band !== null) surfaces.push([element, band]);
  }
  for (const [element, band] of surfaces) {
    element.classList.add(GRAINY, BAND_CLASSES[band] ?? GRAINY);
    if (!tiles.has(band)) makeTile(band);
  }
  // Our own class changes are not changes to react to.
  observer?.takeRecords();
}

function flush() {
  flushTimer = null;
  const elements: Element[] = [];
  for (const element of pending) {
    if (element.isConnected) elements.push(element);
  }
  pending.clear();
  classify(elements);
}

function queue(element: Element) {
  pending.add(element);
  flushTimer ??= window.setTimeout(flush, 100);
}

function queueTree(root: Element) {
  const elements: Element[] = [];
  collect(root, elements);
  for (const element of elements) queue(element);
}

// The inline declarations that can change whether an element or its
// descendants have a background image: backgrounds, and custom properties,
// which children inherit (theme cards get their picture through
// --background-image-local once it has loaded).
function backgroundDeclarations(style: string | null): string {
  if (!style) return "";
  return style
    .split(";")
    .map((declaration) => declaration.trim())
    .filter((declaration) => /^(--|background)/.test(declaration))
    .join(";");
}

function onMutations(mutations: MutationRecord[]) {
  for (const mutation of mutations) {
    const target = mutation.target;
    if (mutation.type === "attributes") {
      if (!(target instanceof Element)) continue;
      if (mutation.attributeName === "style") {
        // Moving, resizing and animating set inline styles all the time:
        // only re-check when something background-related changed.
        if (
          backgroundDeclarations(mutation.oldValue) ===
          backgroundDeclarations(target.getAttribute("style"))
        )
          continue;
      }
      // A class or a custom property can give descendants an image too.
      queueTree(target);
      continue;
    }
    for (const node of mutation.addedNodes) {
      if (node instanceof Element) queueTree(node);
    }
  }
}

function start() {
  const elements: Element[] = [];
  collect(document.documentElement, elements);
  observer = new MutationObserver(onMutations);
  classify(elements);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style"],
    attributeOldValue: true,
  });
}

function stop() {
  observer?.disconnect();
  observer = null;
  if (flushTimer !== null) clearTimeout(flushTimer);
  flushTimer = null;
  pending.clear();
  for (const element of [...document.getElementsByClassName(GRAINY)]) {
    element.classList.remove(GRAINY, ...BAND_CLASSES);
  }
  tileStyle?.remove();
  tileStyle = null;
  for (const tile of tiles.values()) {
    if (tile.blobUrl) URL.revokeObjectURL(tile.blobUrl);
  }
  tiles.clear();
  making.clear();
  spread = 0;
  generation++;
}

// grain: 0 (off) to 100.
export function applyGrain(grain: number) {
  if (!(grain > 0)) {
    stop();
    return;
  }
  const newSpread = (Math.min(grain, 100) / 100) * MAX_SPREAD;
  // Saving any setting lands here: keep the tiles if the grain didn't change.
  if (newSpread === spread) return;
  spread = newSpread;
  generation++;
  if (!observer) {
    start();
    return;
  }
  // The old tiles stay until their replacements have decoded. Bands still
  // being made for the old strength are made again too.
  const bands = new Set([...tiles.keys(), ...making.keys()]);
  for (const band of bands) makeTile(band);
}
