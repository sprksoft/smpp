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

// The lightness (L*, 0-100) of an sRGB color (0-255 channels).
function lightnessOfRgb(r: number, g: number, b: number): number {
  return lightness(
    0.2126 * toLinear(r / 255) +
      0.7152 * toLinear(g / 255) +
      0.0722 * toLinear(b / 255)
  );
}

// How far, in bands, the lightness may move past the edges of the band an
// element already has before it gets another one. Each band's tile keeps the
// brightness exact only in the middle of its band, so switching tiles is a
// small but visible jump in brightness: a hover from one base color to the
// next, or a check halfway through a fade, would show it on every crossing.
// Only a real change of color (to the accent, light to dark) switches.
const STICKY_BANDS = 1;

function bandFor(l: number, previous: number | null): number {
  const width = 100 / BANDS;
  if (
    previous !== null &&
    l >= (previous - STICKY_BANDS) * width &&
    l < (previous + 1 + STICKY_BANDS) * width
  )
    return previous;
  return Math.max(0, Math.min(BANDS - 1, Math.floor(l / width)));
}

// The band an element has now, from its classes.
function currentBand(element: Element): number | null {
  if (!element.classList.contains(GRAINY)) return null;
  const band = BAND_CLASSES.findIndex((name) =>
    element.classList.contains(name)
  );
  return band < 0 ? null : band;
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

// --- Deciding which elements are surfaces -----------------------------------
//
// The decision only looks at the element's resting look as far as it can,
// and is made again whenever that look may have changed, so a state that
// happened to be on screen while it was made (hover, focus, a transition
// halfway) doesn't stick:
// - class/style mutations and added nodes re-check the subtree (a "full"
//   check, which also re-reads whether the element has an image of its own);
// - hover, focus and finished transitions/animations re-check the elements
//   involved (a "state" check: only the colors can have changed).
//
// See-through backgrounds are judged by what they look like on screen: the
// color composited over what is behind it. A faint tint (hover highlights,
// selection washes, glass inside glass) over a surface that already has
// grain gets none of its own: the grain below shows through, and a second
// layer on top would double it, at a strength tuned for the wrong color.

// Below this alpha a see-through background over a grainy surface gets no
// grain of its own.
const TINT_ALPHA = 0.5;
// From this alpha a background counts as opaque.
const OPAQUE_ALPHA = 0.98;

type Rgba = [number, number, number, number];

// What one pass knows about an element, so ancestors are read once.
type Info = {
  // Its background color, or null if it has none (transparent).
  color: Rgba | null;
  // It shows a picture of its own (not our grain): what is behind it is
  // unknown.
  picture: boolean;
  // It has grain after this pass.
  grainy: boolean;
};

class Pass {
  private infos = new Map<Element, Info>();

  constructor(private readonly batch: Map<Element, boolean>) {}

  // Info for an element outside the batch: its classes stay as they are.
  private info(element: Element): Info {
    let info = this.infos.get(element);
    if (info) return info;
    const style = getComputedStyle(element);
    const grainy = element.classList.contains(GRAINY);
    info = {
      color: this.readBackground(style.backgroundColor),
      // A grainy element's image is our grain.
      picture: !grainy && style.backgroundImage !== "none",
      grainy,
    };
    this.infos.set(element, info);
    return info;
  }

  private readBackground(color: string): Rgba | null {
    if (color === "transparent") return null;
    const rgba = readColor(color);
    return rgba && rgba[3] > 0 ? rgba : null;
  }

  // Decides an element of the batch: the lightness its grain is tuned to,
  // or null for no grain. Its ancestors in the batch must have been decided
  // already (the batch is in document order).
  decide(element: Element): number | null {
    const full = this.batch.get(element) ?? true;
    const style = getComputedStyle(element);
    const wasGrainy = element.classList.contains(GRAINY);
    // In a full check our classes were taken off first, so the image is the
    // element's own. In a state check an element with grain keeps the
    // finding that it has no image of its own (images change through
    // classes and styles, which get a full check).
    const picture = (full || !wasGrainy) && style.backgroundImage !== "none";
    const color = this.readBackground(style.backgroundColor);
    const info: Info = { color, picture, grainy: false };
    this.infos.set(element, info);
    if (!element.isConnected || picture || !color || isImageLike(element))
      return null;
    const l = this.visibleLightness(element, color);
    info.grainy = l !== null;
    return l;
  }

  // The lightness the background shows on screen, or null if it is a faint
  // tint over grain.
  private visibleLightness(element: Element, color: Rgba): number | null {
    if (color[3] >= OPAQUE_ALPHA)
      return lightnessOfRgb(color[0], color[1], color[2]);
    // The layers from the element down to the first opaque one, or to a
    // picture or the top of the document.
    const layers: Rgba[] = [color];
    let overGrain = false;
    for (let parent = element.parentElement; parent;) {
      const info = this.info(parent);
      if (info.grainy) overGrain = true;
      if (info.picture) break;
      if (info.color) {
        layers.push(info.color);
        if (info.color[3] >= OPAQUE_ALPHA) break;
      }
      parent = parent.parentElement;
    }
    if (overGrain && color[3] < TINT_ALPHA) return null;
    // Composite from the bottom up. The bottom layer counts as opaque: what
    // is below it is a picture or unknown, and the grain is tuned to the
    // colors that are known.
    const bottom = layers[layers.length - 1] ?? color;
    let [r, g, b] = bottom;
    for (let i = layers.length - 2; i >= 0; i--) {
      const layer = layers[i];
      if (!layer) continue;
      const a = layer[3];
      r = layer[0] * a + r * (1 - a);
      g = layer[1] * a + g * (1 - a);
      b = layer[2] * a + b * (1 - a);
    }
    return lightnessOfRgb(r, g, b);
  }
}

// Elements to check, with whether the check is full (true) or state-only.
let pending = new Map<Element, boolean>();

function byDocumentOrder(a: Element, b: Element) {
  if (a === b) return 0;
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
    ? -1
    : 1;
}

// `batch` must be in document order, so parents are decided before their
// children. Writes, then reads, then writes, so the browser recalculates
// styles once.
function classify(batch: Map<Element, boolean>) {
  const previous = new Map<Element, number | null>();
  for (const [element, full] of batch) {
    previous.set(element, currentBand(element));
    if (full) element.classList.remove(GRAINY, ...BAND_CLASSES);
  }
  const pass = new Pass(batch);
  const decisions: [Element, number | null][] = [];
  for (const element of batch.keys()) {
    const l = pass.decide(element);
    decisions.push([
      element,
      l === null ? null : bandFor(l, previous.get(element) ?? null),
    ]);
  }
  // Only touch the classes that change.
  for (const [element, band] of decisions) {
    const bandClass = band === null ? null : BAND_CLASSES[band];
    for (const other of BAND_CLASSES) {
      if (other !== bandClass && element.classList.contains(other))
        element.classList.remove(other);
    }
    if (bandClass) {
      if (!element.classList.contains(GRAINY)) element.classList.add(GRAINY);
      if (!element.classList.contains(bandClass))
        element.classList.add(bandClass);
      if (band !== null && !tiles.has(band)) makeTile(band);
    } else if (element.classList.contains(GRAINY)) {
      element.classList.remove(GRAINY);
    }
  }
  // Our own class changes are not changes to react to.
  observer?.takeRecords();
}

// Elements whose background color is transitioning right now. Read halfway,
// a hover would get the band of a color it only shows for a moment, and then
// another one when it settles: two visible jumps instead of at most one.
function backgroundsInTransition(): Set<Element> {
  const settling = new Set<Element>();
  if (typeof document.getAnimations !== "function") return settling;
  for (const animation of document.getAnimations()) {
    if (
      animation instanceof CSSTransition &&
      animation.playState === "running" &&
      animation.transitionProperty.startsWith("background") &&
      animation.effect instanceof KeyframeEffect &&
      animation.effect.target
    )
      settling.add(animation.effect.target);
  }
  return settling;
}

function flush() {
  flushTimer = null;
  const settling = backgroundsInTransition();
  const waiting = new Map<Element, boolean>();
  const elements: Element[] = [];
  for (const [element, full] of pending) {
    if (!element.isConnected) continue;
    // Its transitionend (or transitioncancel) queues it again.
    if (settling.has(element)) waiting.set(element, full);
    else elements.push(element);
  }
  elements.sort(byDocumentOrder);
  const batch = new Map<Element, boolean>();
  for (const element of elements)
    batch.set(element, pending.get(element) ?? true);
  pending = waiting;
  classify(batch);
}

function queue(element: Element, full: boolean) {
  if (!(element instanceof HTMLElement) || SKIPPED_TAGS.has(element.tagName))
    return;
  pending.set(element, full || (pending.get(element) ?? false));
  flushTimer ??= window.setTimeout(flush, 100);
}

function queueTree(root: Element, full: boolean) {
  const elements: Element[] = [];
  collect(root, elements);
  for (const element of elements) queue(element, full);
}

function queueAncestors(element: Element) {
  for (
    let parent = element.parentElement;
    parent && parent !== document.documentElement;
    parent = parent.parentElement
  )
    queue(parent, false);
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
      // A class or a custom property can give descendants an image too, and
      // a see-through child's look depends on what is behind it.
      queueTree(target, true);
      continue;
    }
    for (const node of mutation.addedNodes) {
      if (node instanceof Element) queueTree(node, true);
    }
  }
}

// Hover and focus change the look of the element under the pointer or in
// focus, of its ancestors (:hover and :focus-within apply to them too) and
// of its descendants (`.row:hover .cell`).
// The pointer is usually over a small, deep element; over a big container
// (the page background) only the container itself is re-checked, not the
// whole page below it.
const MAX_STATE_TREE = 300;
function onStateChange(event: Event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.getElementsByTagName("*").length <= MAX_STATE_TREE)
    queueTree(target, false);
  else queue(target, false);
  queueAncestors(target);
}

// A finished transition or animation: the element now shows its resting
// colors. Checked mid-way it may have been given the band of a color in
// between.
function onSettled(event: Event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (
    event instanceof TransitionEvent &&
    !/^(background|all)/.test(event.propertyName)
  )
    return;
  queueTree(target, false);
}

const STATE_EVENTS = ["mouseover", "mouseout", "focusin", "focusout"];
const SETTLE_EVENTS = ["transitionend", "transitioncancel", "animationend"];
const LISTENER_OPTIONS = { capture: true, passive: true };

function start() {
  const elements: Element[] = [];
  collect(document.documentElement, elements);
  observer = new MutationObserver(onMutations);
  classify(new Map(elements.map((element) => [element, true])));
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "style"],
    attributeOldValue: true,
  });
  for (const type of STATE_EVENTS)
    document.addEventListener(type, onStateChange, LISTENER_OPTIONS);
  for (const type of SETTLE_EVENTS)
    document.addEventListener(type, onSettled, LISTENER_OPTIONS);
  // Make every band's tile now, not the first time a hover needs one: a tile
  // made then rewrites the grain stylesheet in the middle of the hover.
  for (let band = 0; band < BANDS; band++) {
    if (!tiles.has(band)) makeTile(band);
  }
}

function stop() {
  observer?.disconnect();
  observer = null;
  for (const type of STATE_EVENTS)
    document.removeEventListener(type, onStateChange, LISTENER_OPTIONS);
  for (const type of SETTLE_EVENTS)
    document.removeEventListener(type, onSettled, LISTENER_OPTIONS);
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
