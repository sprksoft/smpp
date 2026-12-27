// Snow that piles up while the snow weather effect is falling: a soft layer
// on the top edge of the homescreen's surfaces that grows over about two
// minutes and hangs over the edge in uneven, rounded droops, like snow on a
// cabin roof. It is only decoration: it never takes clicks.
//
// Snow lands on the widgets. A transparent widget (De Lijn, NMBS, clock,
// planner) has nothing to land on itself, so it lands on the cards, search
// bars and buttons inside it instead, but only on the first of a row of
// similar cards (the first lesson of the planner, not all of them).
//
// Every surface starts out bare when it appears and fills up on screen, the
// faster the more snow is falling. When the snow stops, it melts away.
//
// Each widget gets one canvas as a child, covering the widget and a strip
// above it, on which the snow of the widget or of its cards is drawn. It
// moves, scrolls and is dragged along with its widget, and anything that
// covers the widget (windows, popups, the widget bag) covers its snow too.

import {
  addSnowSurface,
  beginSnowSurfaces,
  startSnowPlay,
  stepSnowPlay,
  stopSnowPlay,
} from "./snow/page-snow.js";
import { grainTile } from "./snow/snow-grain.js";
import { litSnow, shadeStippledPile } from "./snow/snow-stipple.js";
import { getSnowTint, snowColor } from "./snow-tint.js";

// The look of the snow on widgets and cards:
// - "lodge": even waves on top that hang over the edge in rounded droops,
//   like snow on a cabin roof.
// - "dune" (kept for later, not in use): a thick, powdery mound in a few
//   broad swells with round ends, lit from the upper left, with a dense
//   grain and only a thin lip over the edge.
// The drifts along the bottom of the screen are always dunes.
type CapStyle = "dune" | "lodge";
const CAP_STYLE = "lodge" as CapStyle;
// Whether snow also drifts up along the bottom of the screen.
const GROUND_SNOW = true;

// How long it takes, in seconds, until the snow is fully piled up: two
// minutes with a snowfall of REFERENCE_AMOUNT (the weather overlay's amount,
// 0-500), quicker with more, slower with less, within these bounds. It
// follows the square root of the amount: heavy snow piles up quicker, but
// not that much quicker.
const FILL_SECONDS = 120;
const REFERENCE_AMOUNT = 150;
const MIN_FILL_SECONDS = 70;
const MAX_FILL_SECONDS = 420;
// How long it takes for full snow to melt away.
const MELT_SECONDS = 25;
// Snow that comes with the page has been falling a while: surfaces that
// show up within this long after the page loads start out this full.
const ARRIVAL_MS = 8000;
const ARRIVAL_FILL = 0.25;
// Room on the canvas above and beside the widget.
const ROOM_ABOVE = CAP_STYLE === "dune" ? 26 : 28;
const ROOM_SIDE = 10;
// Columns per CSS pixel of the height profile.
const RESOLUTION = 2;
// How often the snow piles up further.
const PILE_MS = 100;
// How often the cards of transparent widgets are looked for again.
const SCAN_MS = 1000;
// A card needs this size (CSS pixels) to get snow.
const MIN_WIDTH = 30;
const MIN_HEIGHT = 26;
// The most cards with snow in one transparent widget.
const MAX_CARDS = 4;
const FADE_IN_SECONDS = 1.2;
const FADE_OUT_SECONDS = 0.6;

const CANVAS_CLASS = "smpp-snow-cap";
const CAP_TINT = 0.38;
const EXCESS_KEPT = 0.996;
const END_ROUNDING = 10;
const CAP_PILE_LIMIT = 26;
const GROUND_PILE_LIMIT = 46;

// --- Snow on one surface ---------------------------------------------------

// A smooth, uneven curve: a few sine waves of unrelated lengths, which
// never quite repeat. Values roughly between 0 and 1.
type Noise = { length: number; phase: number; amount: number }[];

function makeNoise(lengths: number[]): Noise {
  const total = lengths.length;
  return lengths.map((length, i) => ({
    length: length * (0.8 + Math.random() * 0.4),
    phase: Math.random() * Math.PI * 2,
    amount: 1 / (i + 1.5) / total,
  }));
}

function noiseAt(noise: Noise, x: number): number {
  let value = 0;
  let max = 0;
  for (const wave of noise) {
    value +=
      Math.sin((x / wave.length) * Math.PI * 2 + wave.phase) * wave.amount;
    max += wave.amount;
  }
  return 0.5 + (0.5 * value) / (max || 1);
}

// The snow on one surface (a widget or a card), in its own coordinates: x
// from its left edge, y down from its top edge.
type Cap = {
  width: number;
  height: number;
  radius: number;
  room: number; // how far the snow may hang down before the content starts
  scale: number; // 1 on a widget, smaller on small cards
  ground: boolean; // the drift along the bottom of the screen
  // Where the snow starts and ends.
  from: number;
  to: number;
  // The height of the snow on top, per column, and the most it may get.
  pile: Float32Array;
  capacity: Float32Array;
  capacityTotal: number;
  // Where it droops over the edge, and how far at most.
  droops: Noise;
  drift: Noise;
  maxHang: number;
  owed: number;
  disturbed: boolean;
  revision: number;
  alpha: number;
  lastFrame: number;
};

// How far below the surface's top its top edge is at x, on the rounded
// corners.
function edgeAt(x: number, width: number, radius: number): number {
  const fromSide = Math.min(x, width - x);
  if (fromSide >= radius) return 0;
  if (fromSide <= 0) return radius;
  const d = radius - fromSide;
  return radius - Math.sqrt(Math.max(0, radius * radius - d * d));
}

// Dunes: each rises gently to its crest and falls off a bit steeper on the
// other side, in lengths and heights that vary. 0 in the troughs, up to 1.
function makeDunes(
  from: number,
  to: number,
  length: number
): (x: number) => number {
  const dunes: { start: number; length: number; height: number }[] = [];
  for (let start = from - Math.random() * length; start < to;) {
    const size = length * (0.7 + Math.random() * 0.6);
    dunes.push({ start, length: size, height: 0.55 + Math.random() * 0.45 });
    start += size;
  }
  const crest = 0.62;
  return (x) => {
    const dune = dunes.find((d) => x < d.start + d.length) ?? dunes.at(-1);
    if (!dune) return 0;
    const t = Math.max(0, Math.min(1, (x - dune.start) / dune.length));
    const shape =
      t < crest
        ? 0.5 - 0.5 * Math.cos((Math.PI * t) / crest)
        : 0.5 + 0.5 * Math.cos((Math.PI * (t - crest)) / (1 - crest));
    return shape * dune.height;
  };
}

function makeCap(
  width: number,
  height: number,
  radius: number,
  room: number,
  ground = false,
  like: Cap | null = null
): Cap {
  // A full-size widget is about 300 x 150; small cards get less snow.
  const scale = ground
    ? 1
    : Math.max(0.4, Math.min(1, height / 110, width / 260));
  radius = Math.min(radius, width / 2, height / 2);
  // Snow holds on to a rounded corner until it gets steeper than about
  // 50 degrees; on square corners it reaches a hair past the sides. The
  // ground runs on past the edges of the screen.
  // Dune snow is a soft mound with round, pillowy ends. On a rounded
  // corner it rests on the curve and ends where the curve gets steeper than
  // about 40 degrees, a little further out because the end rolls over; on a
  // nearly square corner it bulges a little past the side.
  const from = ground
    ? -20
    : CAP_STYLE === "dune"
      ? radius > 6
        ? radius * (1 - Math.sin((40 * Math.PI) / 180)) - 2
        : -(1.5 + 3 * scale)
      : radius
        ? radius * (1 - Math.cos((50 * Math.PI) / 180))
        : -2 * scale;
  const to = width - from;
  const columns = Math.max(2, Math.ceil((to - from) * RESOLUTION) + 1);
  const drift = like?.drift ?? makeNoise([220, 130]);
  const capacity =
    CAP_STYLE === "dune" || ground
      ? duneCapacity(from, to, columns, scale, ground)
      : waveCapacity(from, to, columns, scale, drift);

  return {
    width,
    height,
    radius,
    room,
    scale,
    ground,
    from,
    to,
    pile: new Float32Array(columns),
    capacity,
    capacityTotal: capacity.reduce((sum, value) => sum + value, 0),
    droops: like?.droops ?? makeNoise([95, 48]),
    drift,
    maxHang: ground
      ? 0
      : Math.max(
          2,
          Math.min(3 + 7 * scale, height * 0.2, Math.max(0, room - 2))
        ),
    owed: 0,
    disturbed: false,
    revision: (like?.revision ?? 0) + 1,
    alpha: like?.alpha ?? 0,
    lastFrame: like?.lastFrame ?? -1,
  };
}

// How high dune snow may pile up: drifts on a low base, thinning out
// towards the ends (the ground has no ends on screen).
function duneCapacity(
  from: number,
  to: number,
  columns: number,
  scale: number,
  ground: boolean
): Float32Array {
  // A thick mound in two or three broad, smooth swells.
  const maxPile = ground ? 16 : 3 + 15 * scale;
  const span = to - from;
  const dunes = makeDunes(
    from,
    to,
    ground ? 320 : Math.max(60, span / (2 + Math.random()))
  );
  // The ends are round, like the end of a pillow: a quarter ellipse.
  const endLength = Math.min(span / 2, maxPile * 1.6);
  const capacity = new Float32Array(columns);
  for (let i = 0; i < columns; i++) {
    const x = from + i / RESOLUTION;
    const fromEnd = Math.max(0, Math.min(x - from, to - x));
    const t = 1 - Math.min(1, fromEnd / endLength);
    const end = ground ? 1 : Math.sqrt(Math.max(0, 1 - t * t));
    // Near the ends the snow stays full, so they end in a round bulb
    // rather than a thin ledge.
    const full = ground ? 0 : 1 - smoothstep(endLength, endLength * 4, fromEnd);
    const shape = Math.max(dunes(x), 0.7 * full);
    capacity[i] = maxPile * (0.45 + 0.55 * shape) * end;
  }
  return capacity;
}

// How high lodge snow may pile up: soft, even waves.
function waveCapacity(
  from: number,
  to: number,
  columns: number,
  scale: number,
  drift: Noise
): Float32Array {
  // How high the snow may pile up: soft, even waves (a whole number of them
  // across the surface, so they look regular), a slow drift on top, and
  // thinning out over a long stretch towards the ends.
  const maxPile = 2 + 7 * scale;
  const span = to - from;
  const waveLength = span / Math.max(1, Math.round(span / (40 + 25 * scale)));
  const taper = Math.min((to - from) / 2, 10 + 30 * scale);
  const capacity = new Float32Array(columns);
  for (let i = 0; i < columns; i++) {
    const x = from + i / RESOLUTION;
    const fromEnd = Math.max(0, Math.min(x - from, to - x));
    const end = Math.sin((Math.min(1, fromEnd / taper) * Math.PI) / 2);
    const wave = 0.5 - 0.5 * Math.cos(((x - from) / waveLength) * Math.PI * 2);
    capacity[i] =
      maxPile *
      (0.6 + 0.4 * wave) *
      (0.88 + 0.24 * noiseAt(drift, x)) *
      end ** 0.7;
  }
  return capacity;
}

function peakOf(cap: Cap): number {
  let peak = 0;
  for (const value of cap.capacity) peak = Math.max(peak, value);
  return peak;
}

function fillOf(cap: Cap): number {
  if (cap.capacityTotal <= 0) return 0;
  let total = 0;
  for (let i = 0; i < cap.pile.length; i++) {
    total += Math.min(cap.pile[i] ?? 0, cap.capacity[i] ?? 0);
  }
  return Math.min(1, total / cap.capacityTotal);
}

// The snow of one flake landing: a small, soft bump.
const BUMP_SIGMA = 4 * RESOLUTION;
const BUMP_AMOUNT = 0.3;
const BUMP_AREA = BUMP_AMOUNT * BUMP_SIGMA * Math.sqrt(2 * Math.PI);

function deposit(cap: Cap) {
  const center = Math.random() * cap.pile.length;
  const reach = Math.ceil(BUMP_SIGMA * 2.5);
  const from = Math.max(0, Math.floor(center - reach));
  const to = Math.min(cap.pile.length - 1, Math.ceil(center + reach));
  for (let i = from; i <= to; i++) {
    const d = (i - center) / BUMP_SIGMA;
    const current = cap.pile[i] ?? 0;
    const value = current + BUMP_AMOUNT * Math.exp(-0.5 * d * d);
    cap.pile[i] = Math.min(Math.max(current, cap.capacity[i] ?? 0), value);
  }
}

// Snow settles: bumps slide into their neighbours.
function settle(cap: Cap) {
  const h = cap.pile;
  const next = new Float32Array(h.length);
  for (let i = 0; i < h.length; i++) {
    const self = h[i] ?? 0;
    const left = h[i - 1] ?? self;
    const right = h[i + 1] ?? self;
    const capacity = cap.capacity[i] ?? 0;
    const excess = Math.max(0, self - capacity);
    next[i] = Math.min(
      capacity + excess * EXCESS_KEPT,
      self + 0.2 * (left + right - 2 * self)
    );
    if (excess > 0.05) cap.disturbed = true;
  }
  if (!cap.ground) {
    for (const end of [0, h.length - 1]) {
      next[end] = Math.min(next[end] ?? 0, cap.capacity[end] ?? 0);
    }
  }
  cap.pile = next;
}

function fillSeconds(): number {
  if (snowfall <= 0) return Infinity;
  return Math.max(
    MIN_FILL_SECONDS,
    Math.min(
      MAX_FILL_SECONDS,
      FILL_SECONDS * Math.sqrt(REFERENCE_AMOUNT / snowfall)
    )
  );
}

function pileUp(cap: Cap, seconds: number): boolean {
  if (cap.disturbed) {
    cap.disturbed = false;
    settle(cap);
    cap.revision++;
  }
  if (fillOf(cap) >= 0.995) return false;
  // Flakes per second, so the snow is about full after fillSeconds(). Some
  // snow lands where it is already full, hence the extra.
  cap.owed += ((cap.capacityTotal / BUMP_AREA) * 1.5 * seconds) / fillSeconds();
  const count = Math.floor(cap.owed);
  cap.owed -= count;
  for (let i = 0; i < count; i++) deposit(cap);
  if (count > 0) settle(cap);
  return count > 0;
}

// Snow that has already been falling for a while: piles it up the way it
// would have on screen, at the reference pace, until it is `fill` full.
function prefill(cap: Cap, fill: number) {
  const perStep = Math.max(
    1,
    Math.round(
      ((cap.capacityTotal / BUMP_AREA) * 1.5 * PILE_MS) / 1000 / FILL_SECONDS
    )
  );
  for (let round = 0; round < 3000 && fillOf(cap) < fill; round++) {
    for (let i = 0; i < perStep; i++) deposit(cap);
    settle(cap);
  }
}

// Melting: the snow sinks a little unevenly (some spots hold out longer),
// and the droops pull back as it thins, because how far they hang follows
// how full the snow is. Returns whether any snow is left.
function melt(cap: Cap, seconds: number): boolean {
  let left = false;
  const columns = cap.pile.length;
  for (let i = 0; i < columns; i++) {
    const x = cap.from + i / RESOLUTION;
    const pace = 0.7 + 0.6 * noiseAt(cap.droops, x * 1.7);
    const value =
      (cap.pile[i] ?? 0) -
      ((cap.capacity[i] ?? 0) * pace * seconds) / MELT_SECONDS;
    cap.pile[i] = Math.max(0, value);
    if (value > 0) left = true;
  }
  cap.owed = 0;
  return left && fillOf(cap) > 0.004;
}

// The surface changed size: keep how snowy it is, at the new size.
function resized(
  cap: Cap,
  width: number,
  height: number,
  radius: number,
  room: number
) {
  const fill = fillOf(cap);
  const next = makeCap(width, height, radius, room, cap.ground, cap);
  for (let i = 0; i < next.pile.length; i++)
    next.pile[i] = (next.capacity[i] ?? 0) * fill;
  return next;
}

// --- Drawing ---------------------------------------------------------------

const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// A box blur, three times (close to a Gaussian).
function blur(values: Float32Array, radius: number): Float32Array {
  let current = values;
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(current.length);
    let sum = 0;
    let count = 0;
    for (let i = -radius; i < current.length + radius; i++) {
      const add = i + radius;
      if (add < current.length) {
        sum += current[add] ?? 0;
        count++;
      }
      const drop = i - radius - 1;
      if (drop >= 0) {
        sum -= current[drop] ?? 0;
        count--;
      }
      if (i >= 0 && i < current.length) next[i] = count ? sum / count : 0;
    }
    current = next;
  }
  return current;
}

// The outline of the snow: along its top from left to right, then back
// along its underside, in the surface's coordinates.
function outline(cap: Cap): [number, number][] | null {
  const fill = fillOf(cap);
  if (fill <= 0.005) return null;
  const columns = cap.pile.length;
  const pile = blur(
    cap.pile,
    (CAP_STYLE === "dune" || cap.ground ? 7 : 5) * RESOLUTION
  );
  // The blur keeps some height up to the very ends; keep the round ends
  // round by never letting it go past what may pile up there.
  if (CAP_STYLE === "dune" && !cap.ground) {
    for (let i = 0; i < columns; i++) {
      const fill = (cap.pile[i] ?? 0) / (cap.capacity[i] || 1);
      pile[i] = Math.min(
        pile[i] ?? 0,
        (cap.capacity[i] ?? 0) * Math.max(fill, 0.98)
      );
    }
  }

  // The overhang: droops start at a few spots early on, then spread and
  // deepen as more snow piles up, so it grows in unevenly, like real snow
  // creeping over an edge. Below them a thin layer covers the edge.
  // The underside is one continuous, gently rolling layer. Early on the
  // crests of the wave are exaggerated, so the first sags show at a few
  // spots; as more snow piles up it evens out into a steady wave.
  const sharpness = 3 - 1.8 * smoothstep(0.05, 0.7, fill);
  const depth = cap.maxHang * smoothstep(0.02, 0.55, fill);
  const layer = (1.5 + 2 * cap.scale) * smoothstep(0, 0.12, fill);
  // The overhang thins out towards the ends too, so they end round instead
  // of cut off.
  const taper = Math.min((cap.to - cap.from) / 2, 6 + 18 * cap.scale);
  const hang = new Float32Array(columns);
  for (let i = 0; i < columns; i++) {
    const x = cap.from + i / RESOLUTION;
    const fromEnd = Math.max(0, Math.min(x - cap.from, cap.to - x));
    const end = Math.sin((Math.min(1, fromEnd / taper) * Math.PI) / 2);
    // The wave, stretched to about 0-1 (it rarely reaches its extremes).
    const wave = Math.max(
      0,
      Math.min(1, (noiseAt(cap.droops, x) - 0.15) / 0.7)
    );
    const droop = 0.2 + 0.8 * wave ** sharpness;
    // The droops can't hang where there is no snow on top to feed them.
    const fed = Math.min(1, (pile[i] ?? 0) / (cap.capacity[i] || 1) / 0.5);
    if (cap.ground) {
      hang[i] = 0;
    } else if (CAP_STYLE === "dune") {
      // Dunes don't droop: a thin lip rolls over the edge, a little
      // thicker under the higher drifts.
      // At the ends it rolls over a little further, so the ends are round
      // all the way.
      const roll = 1 - Math.min(1, fromEnd / (peakOf(cap) * 1.6 || 1));
      hang[i] =
        Math.min(
          cap.maxHang,
          layer * 0.7 + (0.1 + 0.3 * roll * roll) * (pile[i] ?? 0)
        ) * Math.min(1, fed * 2);
    } else {
      hang[i] = end * (layer * Math.min(1, fed * 2) + depth * droop * fed);
    }
  }
  // Keeps it soft, like snow sagging rather than shapes glued on.
  const softHang = blur(hang, 5 * RESOLUTION);
  if (CAP_STYLE !== "dune" && !cap.ground) {
    const reach = Math.min((cap.to - cap.from) / 2, END_ROUNDING);
    for (let i = 0; i < columns; i++) {
      const fromEnd = Math.min(i, columns - 1 - i) / RESOLUTION;
      if (fromEnd >= reach) continue;
      const round = Math.sqrt(1 - (1 - fromEnd / reach) ** 2);
      pile[i] = (pile[i] ?? 0) * round;
      softHang[i] = (softHang[i] ?? 0) * round;
    }
  }

  const top: [number, number][] = [];
  const bottom: [number, number][] = [];
  for (let i = 0; i < columns; i++) {
    const x = cap.from + i / RESOLUTION;
    const edge = edgeAt(
      Math.max(0, Math.min(cap.width, x)),
      cap.width,
      cap.radius
    );
    // Where the snow thins out to nothing, top and underside meet in a
    // rounded end instead of a point.
    const thickness = (pile[i] ?? 0) + (softHang[i] ?? 0);
    const round = Math.sqrt(Math.min(1, thickness / 2));
    top.push([x, edge - (pile[i] ?? 0) * round]);
    bottom.push([x, edge + (softHang[i] ?? 0) * round]);
  }
  return [...top, ...bottom.reverse()];
}

function tracePath(
  context: CanvasRenderingContext2D,
  points: [number, number][],
  dx: number,
  dy: number
) {
  context.beginPath();
  points.forEach(([x, y], i) => {
    if (i === 0) context.moveTo(x + dx, y + dy);
    else context.lineTo(x + dx, y + dy);
  });
  context.closePath();
}

// Bright on top, a cool shade where it curves under, and a soft shadow on
// what it lies on. Dune snow gets a fine grain in it too.
function drawCap(
  context: CanvasRenderingContext2D,
  cap: Cap,
  x: number,
  y: number
) {
  const points = outline(cap);
  if (!points) return;
  if (CAP_STYLE === "dune") {
    drawDuneCap(context, cap, points, x, y);
    return;
  }
  const bottom = y + cap.maxHang + cap.radius + 4;
  context.save();
  tracePath(context, points, x, y);
  context.shadowColor = "rgba(10, 20, 45, 0.25)";
  context.shadowBlur = 4;
  context.shadowOffsetY = cap.ground ? 0 : 1.5;
  context.fillStyle = litSnow();
  context.fill();
  context.shadowColor = "transparent";
  context.clip();
  shadeStippledPile(
    context,
    cap.pile,
    1 / RESOLUTION,
    x + cap.from,
    y,
    bottom,
    cap.ground ? 13 : 5 + 7 * cap.scale
  );
  context.restore();
}

// Dune snow: a soft, powdery mound lit from the upper left. Slopes that
// face the light are bright, slopes that face away get a broad, pale blue
// shade, which runs down and to the left through the snow like on a real
// drift. A dense grain makes it look powdery, and the edge is soft instead
// of a crisp cut-out.
const SHADE = [200, 214, 238] as const;

function drawDuneCap(
  context: CanvasRenderingContext2D,
  cap: Cap,
  points: [number, number][],
  x: number,
  y: number
) {
  let peak = 0;
  for (const value of cap.capacity) peak = Math.max(peak, value);
  const bottom = y + Math.max(2, cap.maxHang) + cap.radius;
  const top = y - peak - 2;

  // The body: white, a touch cooler towards the base.
  const body = context.createLinearGradient(0, top, 0, bottom);
  body.addColorStop(0, snowColor([253, 254, 255], CAP_TINT));
  body.addColorStop(0.6, snowColor([244, 247, 253], CAP_TINT));
  body.addColorStop(1, snowColor([228, 235, 247], CAP_TINT));

  context.save();
  tracePath(context, points, x, y);
  // A faint shadow on what it lies on, and a soft, slightly glowing edge.
  context.shadowColor = cap.ground
    ? "rgba(10, 20, 45, 0.12)"
    : "rgba(10, 20, 45, 0.14)";
  context.shadowBlur = 6;
  context.shadowOffsetY = cap.ground ? 0 : 2;
  context.fillStyle = body;
  context.fill();
  context.shadowColor = "rgba(255, 255, 255, 0.55)";
  context.shadowBlur = 2;
  context.shadowOffsetY = 0;
  context.fill();
  context.shadowColor = "transparent";
  context.clip();

  // Light and shade from the slope of the top.
  const lighting = slopeLighting(cap, points);
  if (lighting) {
    const height = bottom - top;
    // Deeper down, the shade of a slope lies further to the left.
    const lean = 0.9;
    context.save();
    context.translate(x + cap.from, top);
    context.transform(1, 0, -lean, 1, 0, 0);
    context.imageSmoothingEnabled = true;
    context.drawImage(lighting, 0, 0, lighting.width / RESOLUTION, height);
    context.restore();
  }

  // The grain, fixed to the surface so it doesn't crawl while the snow
  // grows.
  const pattern = context.createPattern(grainTile(), "repeat");
  if (pattern) {
    // One speck per device pixel.
    const speck = 1 / Math.max(1, window.devicePixelRatio || 1);
    pattern.setTransform(new DOMMatrix([speck, 0, 0, speck, x, y]));
    context.fillStyle = pattern;
    context.fillRect(
      x + cap.from - 1,
      top,
      cap.to - cap.from + 2,
      bottom - top + 2
    );
  }
  context.restore();
}

// One row of colour per column: white where the top rises to the right
// (facing the light), pale blue where it falls. Wider than the snow on the
// right, because it is drawn leaning to the left.
let lightingCanvas: HTMLCanvasElement | null = null;
function slopeLighting(
  cap: Cap,
  points: [number, number][]
): HTMLCanvasElement | null {
  const columns = cap.pile.length;
  const extra = Math.ceil((cap.maxHang + 40) * RESOLUTION);
  const width = columns + extra;
  const slopes = new Float32Array(width);
  for (let i = 0; i < columns; i++) {
    const before = points[Math.max(0, i - 2)]?.[1] ?? 0;
    const after = points[Math.min(columns - 1, i + 2)]?.[1] ?? 0;
    const run =
      (Math.min(columns - 1, i + 2) - Math.max(0, i - 2)) / RESOLUTION;
    // Positive where the top rises to the right (y goes up).
    slopes[i] = run ? (before - after) / run : 0;
  }
  const soft = blur(slopes, 6 * RESOLUTION);
  // One canvas for all of them: each is drawn right away.
  lightingCanvas ??= document.createElement("canvas");
  const canvas = lightingCanvas;
  canvas.width = width;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const row = context.createImageData(width, 1);
  for (let i = 0; i < width; i++) {
    const slope = (soft[i] ?? 0) * 4.5;
    const o = i * 4;
    if (slope < 0) {
      row.data[o] = SHADE[0];
      row.data[o + 1] = SHADE[1];
      row.data[o + 2] = SHADE[2];
      row.data[o + 3] = Math.min(1, -slope) * 190;
    } else {
      row.data[o] = row.data[o + 1] = row.data[o + 2] = 255;
      row.data[o + 3] = Math.min(1, slope) * 150;
    }
  }
  context.putImageData(row, 0, 0);
  return canvas;
}

// --- Widgets and their cards ----------------------------------------------

type Board = {
  widget: HTMLElement;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  // The surfaces that get snow: the widget, or cards inside it.
  surfaces: HTMLElement[];
  fading: Set<HTMLElement>;
  lastScan: number;
  // What was drawn last, to only redraw when something moved or grew.
  drawnKey: string;
};

const boards = new Map<HTMLElement, Board>();
let caps = new WeakMap<HTMLElement, Cap>();
const signatures = new WeakMap<HTMLElement, string>();
let frame: number | null = null;
let lastPile = 0;
let lastFrameTime = 0;
let tick = 0;
let snowfall = 0;
let arrivedSnowing = false;

function alphaOf(color: string): number {
  if (color === "transparent") return 0;
  const match = color.match(/rgba?\(([^)]*)\)/);
  if (!match) return 1; // other color syntaxes: assume visible
  const parts = (match[1] ?? "").split(/[\s,/]+/).filter(Boolean);
  return parts.length >= 4 ? parseFloat(parts[3] ?? "1") : 1;
}

function hasSurface(style: CSSStyleDeclaration): boolean {
  return (
    alphaOf(style.backgroundColor) >= 0.1 || style.backgroundImage !== "none"
  );
}

// A card is a block of colour (or a gradient). An element that is only a
// picture (an illustration, an icon: a url() background without a colour
// under it) or that is cut to a shape by a mask is no surface snow could lie
// on. A coloured card with a texture on it (the grain) still is one.
function isCard(style: CSSStyleDeclaration): boolean {
  if (style.maskImage && style.maskImage !== "none") return false;
  if (alphaOf(style.backgroundColor) >= 0.1) return true;
  const image = style.backgroundImage;
  return image !== "none" && !image.includes("url(");
}

const SKIPPED_TAGS = new Set(["IMG", "SVG", "CANVAS", "VIDEO", "IFRAME"]);

// The outermost elements with a background of their own inside a widget,
// big enough to hold snow: its cards, search bars and buttons. Of cards
// that look alike (the same first class) only the top one gets snow: a
// stack of lessons with snow on every one looks silly.
function findCards(
  widget: HTMLElement,
  known: (card: HTMLElement) => boolean
): HTMLElement[] {
  const found: HTMLElement[] = [];
  const visit = (parent: Element, onlyKnown: boolean) => {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement)) continue;
      if (SKIPPED_TAGS.has(child.tagName.toUpperCase())) continue;
      if (child.classList.contains(CANVAS_CLASS)) continue;
      const style = getComputedStyle(child);
      if (style.display === "none" || style.visibility === "hidden") continue;
      if (hasSurface(style)) {
        if (!known(child) && (onlyKnown || child.matches(":hover"))) {
          visit(child, true);
          continue;
        }
        if (
          isCard(style) &&
          child.offsetWidth >= MIN_WIDTH &&
          child.offsetHeight >= MIN_HEIGHT
        )
          found.push(child);
        // Whatever is inside a card is part of it.
        continue;
      }
      visit(child, onlyKnown);
    }
  };
  visit(widget, false);

  const tops = found.map((card) => card.getBoundingClientRect().top);
  const byTop = found
    .map((card, i) => ({ card, top: tops[i] ?? 0 }))
    .sort((a, b) => a.top - b.top);
  const seen = new Set<string>();
  const cards: HTMLElement[] = [];
  for (const { card } of byTop) {
    const kind = card.classList[0] ?? `<${card.tagName}>`;
    if (seen.has(kind)) continue;
    seen.add(kind);
    cards.push(card);
    if (cards.length >= MAX_CARDS) break;
  }
  return cards;
}

function isTransparent(widget: HTMLElement): boolean {
  return (
    widget.classList.contains("smpp-widget-transparent") ||
    !hasSurface(getComputedStyle(widget))
  );
}

function signatureOf(surface: HTMLElement): string {
  const kind = surface.classList[0] ?? surface.tagName;
  const identity =
    surface.dataset["key"] ??
    (surface.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  return `${kind}|${identity}`;
}

function scan(board: Board) {
  board.lastScan = performance.now();
  const previous = board.surfaces;
  const gone = new Map<string, Cap>();
  for (const surface of previous) {
    if (surface.isConnected) continue;
    const cap = caps.get(surface);
    const signature = signatures.get(surface);
    if (cap && signature !== undefined) gone.set(signature, cap);
  }
  const known = (card: HTMLElement) =>
    previous.includes(card) ||
    board.fading.has(card) ||
    gone.has(signatureOf(card));
  const next = isTransparent(board.widget)
    ? findCards(board.widget, known)
    : [board.widget];
  for (const surface of next) {
    const signature = signatureOf(surface);
    signatures.set(surface, signature);
    board.fading.delete(surface);
    if (caps.has(surface)) continue;
    const inherited = gone.get(signature);
    if (!inherited) continue;
    caps.set(surface, inherited);
    gone.delete(signature);
  }
  for (const surface of previous) {
    if (surface.isConnected && !next.includes(surface) && caps.has(surface))
      board.fading.add(surface);
  }
  for (const surface of board.fading) {
    if (!surface.isConnected) board.fading.delete(surface);
  }
  board.surfaces = next;
}

// How far below a surface's top its text starts: the snow hangs no further
// than that, so it never covers text. Pictures and icons may be covered a
// little (a photo widget's photo starts right at its top edge).
function roomAbove(surface: HTMLElement): number {
  let room = Infinity;
  const top = surface.getBoundingClientRect().top;
  for (const node of surface.childNodes) {
    let rect: DOMRect | null = null;
    if (node instanceof HTMLElement) {
      if (node.classList.contains(CANVAS_CLASS)) continue;
      if (!node.textContent?.trim()) continue;
      if (node.offsetWidth === 0 && node.offsetHeight === 0) continue;
      rect = node.getBoundingClientRect();
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      rect = range.getBoundingClientRect();
    }
    if (rect && rect.height > 0) room = Math.min(room, rect.top - top);
  }
  return Math.max(0, room);
}

// The snow of a surface, made or resized when needed. New surfaces start
// out bare.
function capFor(surface: HTMLElement): Cap | null {
  const width = surface.offsetWidth;
  const height = surface.offsetHeight;
  if (width < MIN_WIDTH || height < MIN_HEIGHT) return null;
  let cap = caps.get(surface);
  if (cap && cap.width === width && cap.height === height) return cap;
  // While melting, nothing new gets snow.
  if (!cap && snowfall <= 0) return null;
  const style = getComputedStyle(surface);
  const radius = parseFloat(style.borderTopLeftRadius) || 0;
  const room = roomAbove(surface);
  if (cap) {
    cap = resized(cap, width, height, radius, room);
  } else {
    cap = makeCap(width, height, radius, room);
    // Snow that was already falling when the page opened has already
    // started piling up.
    if (arrivedSnowing && performance.now() < ARRIVAL_MS)
      prefill(cap, ARRIVAL_FILL);
  }
  caps.set(surface, cap);
  return cap;
}

function createBoard(widget: HTMLElement): Board | null {
  const canvas = document.createElement("canvas");
  canvas.className = CANVAS_CLASS;
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) return null;
  const board: Board = {
    widget,
    canvas,
    context,
    surfaces: [],
    fading: new Set(),
    lastScan: 0,
    drawnKey: "",
  };
  scan(board);
  return board;
}

function layoutWidth(element: HTMLElement, style: CSSStyleDeclaration) {
  const width = parseFloat(style.width);
  if (!Number.isFinite(width) || width <= 0) return element.offsetWidth;
  if (style.boxSizing === "border-box") return width;
  return (
    width +
    (parseFloat(style.paddingLeft) || 0) +
    (parseFloat(style.paddingRight) || 0) +
    (parseFloat(style.borderLeftWidth) || 0) +
    (parseFloat(style.borderRightWidth) || 0)
  );
}

function layoutHeight(element: HTMLElement, style: CSSStyleDeclaration) {
  const height = parseFloat(style.height);
  if (!Number.isFinite(height) || height <= 0) return element.offsetHeight;
  if (style.boxSizing === "border-box") return height;
  return (
    height +
    (parseFloat(style.paddingTop) || 0) +
    (parseFloat(style.paddingBottom) || 0) +
    (parseFloat(style.borderTopWidth) || 0) +
    (parseFloat(style.borderBottomWidth) || 0)
  );
}

type Frame = { left: number; top: number; scaleX: number; scaleY: number };

type Placement = {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  clip: DOMRect | null;
};

function placeCard(
  widget: HTMLElement,
  frame: Frame,
  card: HTMLElement
): Placement | null {
  const rect = card.getBoundingClientRect();
  if (rect.width === 0) return null;
  const style = getComputedStyle(card);
  const width = layoutWidth(card, style);
  const height = layoutHeight(card, style);
  if (width <= 0 || height <= 0) return null;
  let clip: DOMRect | null = null;
  for (
    let parent = card.parentElement;
    parent && parent !== widget;
    parent = parent.parentElement
  ) {
    if (getComputedStyle(parent).overflowY === "visible") continue;
    const box = parent.getBoundingClientRect();
    if (rect.top < box.top - 1 || rect.top > box.bottom) return null;
    clip = box;
  }
  const toX = (x: number) => (x - frame.left) / frame.scaleX;
  const toY = (y: number) => (y - frame.top) / frame.scaleY;
  return {
    x: toX(rect.left),
    y: toY(rect.top),
    scaleX: rect.width / frame.scaleX / width,
    scaleY: rect.height / frame.scaleY / height,
    clip: clip
      ? new DOMRect(
          toX(clip.left),
          toY(clip.top) - ROOM_ABOVE,
          clip.width / frame.scaleX,
          clip.height / frame.scaleY + ROOM_ABOVE
        )
      : null,
  };
}

function fade(cap: Cap, seconds: number, visible: boolean) {
  if (cap.lastFrame < tick - 1) cap.alpha = 0;
  cap.lastFrame = tick;
  cap.alpha = visible
    ? Math.min(1, cap.alpha + seconds / FADE_IN_SECONDS)
    : Math.max(0, cap.alpha - seconds / FADE_OUT_SECONDS);
}

function keepAlive(board: Board) {
  for (const surface of [...board.surfaces, ...board.fading]) {
    const cap = caps.get(surface);
    if (cap && cap.lastFrame >= tick - 1) cap.lastFrame = tick;
  }
}

function addPlaySurface(cap: Cap, left: number, top: number, scale: number) {
  addSnowSurface({
    id: cap,
    left: left + cap.from * scale,
    right: left + cap.to * scale,
    y: top,
    column: scale / RESOLUTION,
    heights: cap.pile,
    limit: cap.ground ? GROUND_PILE_LIMIT : CAP_PILE_LIMIT,
    ground: cap.ground,
    touch: () => {
      cap.disturbed = true;
      cap.revision++;
    },
  });
}

function render(board: Board, seconds: number) {
  const { widget, canvas, context } = board;
  if (widget.classList.contains("smpp-widget-dragging")) {
    keepAlive(board);
    return;
  }
  const style = getComputedStyle(widget);
  const borderLeft = parseFloat(style.borderLeftWidth) || 0;
  const borderTop = parseFloat(style.borderTopWidth) || 0;
  const width = widget.offsetWidth + 2 * ROOM_SIDE;
  const height = widget.offsetHeight + ROOM_ABOVE;
  const widgetRect = widget.getBoundingClientRect();
  const widgetWidth = layoutWidth(widget, style);
  const widgetHeight = layoutHeight(widget, style);
  const frame: Frame = {
    left: widgetRect.left,
    top: widgetRect.top,
    scaleX: widgetWidth > 0 ? widgetRect.width / widgetWidth || 1 : 1,
    scaleY: widgetHeight > 0 ? widgetRect.height / widgetHeight || 1 : 1,
  };

  const placed: [Cap, Placement][] = [];
  const place = (surface: HTMLElement, visible: boolean) => {
    if (!surface.isConnected) return;
    const cap = visible ? capFor(surface) : (caps.get(surface) ?? null);
    if (!cap) return;
    const placement =
      surface === widget
        ? { x: 0, y: 0, scaleX: 1, scaleY: 1, clip: null }
        : placeCard(widget, frame, surface);
    if (!placement) return;
    fade(cap, seconds, visible);
    if (!visible && cap.alpha <= 0) {
      board.fading.delete(surface);
      return;
    }
    placed.push([cap, placement]);
  };
  for (const surface of board.surfaces) place(surface, true);
  for (const surface of [...board.fading]) place(surface, false);

  const panel = widget.closest(".smpp-widget-pannel")?.getBoundingClientRect();
  for (const [cap, { x, y, scaleX }] of placed) {
    const top = frame.top + y * frame.scaleY;
    if (cap.alpha < 0.5) continue;
    if (panel && (top < panel.top - 4 || top > panel.bottom)) continue;
    const scale = scaleX * frame.scaleX;
    const left = frame.left + x * frame.scaleX;
    addPlaySurface(cap, left, top, scale);
  }

  const key =
    `${getSnowTint()}|${width}x${height}|` +
    placed
      .map(
        ([cap, { x, y, scaleX, scaleY }]) =>
          `${x.toFixed(2)},${y.toFixed(2)},${scaleX.toFixed(4)},${scaleY.toFixed(4)},${cap.width},${cap.revision},${fillOf(cap).toFixed(4)},${cap.alpha.toFixed(3)}`
      )
      .join("|");
  if (key === board.drawnKey) return;
  board.drawnKey = key;

  const dpr = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  Object.assign(canvas.style, {
    width: `${width}px`,
    height: `${height}px`,
    left: `${-borderLeft - ROOM_SIDE}px`,
    top: `${-borderTop - ROOM_ABOVE}px`,
  });
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  for (const [cap, { x, y, scaleX, scaleY, clip }] of placed) {
    if (cap.alpha <= 0) continue;
    context.save();
    if (clip) {
      context.beginPath();
      context.rect(
        clip.x + ROOM_SIDE,
        clip.y + ROOM_ABOVE,
        clip.width,
        clip.height
      );
      context.clip();
    }
    context.globalAlpha = cap.alpha;
    context.translate(x + ROOM_SIDE, y + ROOM_ABOVE);
    context.scale(scaleX, scaleY);
    drawCap(context, cap, 0, 0);
    context.restore();
  }
}

// --- Running ---------------------------------------------------------------

// The widgets on the page itself, not the previews in the widget bag.
function findWidgets(): HTMLElement[] {
  return [
    ...document.querySelectorAll<HTMLElement>(
      ".smpp-widget:not(.smpp-widget-preview)"
    ),
  ];
}

// Every frame: follow the widgets and cards as they move and scroll. Every
// PILE_MS: let the snow pile up further, or melt. (Frames stop in a hidden
// tab.)
function step(now: number) {
  frame = requestAnimationFrame(step);
  tick++;
  const frameSeconds = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  const pileNow = now - lastPile >= PILE_MS;
  // After a hidden tab, go on where it was instead of catching up.
  const seconds = Math.min(0.5, (now - lastPile) / 1000);
  if (pileNow) lastPile = now;
  const melting = snowfall <= 0;
  let snowLeft = false;
  beginSnowSurfaces();

  const widgets = new Set(findWidgets());
  for (const [widget, board] of boards) {
    if (!widgets.has(widget) || !widget.isConnected) {
      board.canvas.remove();
      boards.delete(widget);
    }
  }
  for (const widget of widgets) {
    let board = boards.get(widget);
    if (!board) {
      // While melting, widgets that weren't snowy stay bare.
      if (melting) continue;
      const created = createBoard(widget);
      if (!created) continue;
      board = created;
      boards.set(widget, board);
    } else if (
      now - board.lastScan > SCAN_MS ||
      board.surfaces.some((surface) => !surface.isConnected)
    ) {
      scan(board);
    }
    // The widget's content is rebuilt with innerHTML now and then.
    if (board.canvas.parentElement !== widget) widget.appendChild(board.canvas);
    for (const surface of board.surfaces) {
      const cap = caps.get(surface);
      if (!cap) {
        if (!melting) snowLeft = true;
        continue;
      }
      if (melting) {
        if (pileNow ? melt(cap, seconds) : fillOf(cap) > 0.004) snowLeft = true;
      } else {
        snowLeft = true;
        if (pileNow && cap.lastFrame >= tick - 1) pileUp(cap, seconds);
      }
    }
    render(board, frameSeconds);
  }
  if (GROUND_SNOW && stepGround(pileNow, seconds, melting, frameSeconds))
    snowLeft = true;
  if (stepSnowPlay(now, frameSeconds, melting)) snowLeft = true;
  // All melted away.
  if (melting && !snowLeft) stopSnowAccumulation();
}

// --- The bottom of the screen ----------------------------------------------

// Drifts along the bottom edge of the screen, on a fixed canvas over the
// page (it never takes clicks). Low, so it doesn't get in the way.
const GROUND_HEIGHT = 50;

type Ground = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  cap: Cap | null;
  drawnKey: string;
};
let ground: Ground | null = null;

function stepGround(
  pileNow: boolean,
  seconds: number,
  melting: boolean,
  frameSeconds: number
): boolean {
  if (!ground) {
    if (melting) return false;
    const canvas = document.createElement("canvas");
    canvas.className = "smpp-snow-ground";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "fixed",
      left: "0",
      bottom: "0",
      zIndex: "999998",
      pointerEvents: "none",
    });
    const context = canvas.getContext("2d");
    if (!context) return false;
    ground = { canvas, context, cap: null, drawnKey: "" };
  }
  const { canvas, context } = ground;
  if (!canvas.isConnected) document.documentElement.appendChild(canvas);

  const width = document.documentElement.clientWidth || window.innerWidth;
  let cap = ground.cap;
  if (!cap || cap.width !== width) {
    if (cap) {
      cap = resized(cap, width, GROUND_HEIGHT, 0, 0);
    } else {
      cap = makeCap(width, GROUND_HEIGHT, 0, 0, true);
      if (arrivedSnowing && performance.now() < ARRIVAL_MS)
        prefill(cap, ARRIVAL_FILL);
    }
    ground.cap = cap;
  }
  let left = true;
  if (melting) {
    left = pileNow ? melt(cap, seconds) : fillOf(cap) > 0.004;
  } else if (pileNow) {
    pileUp(cap, seconds);
  }

  cap.alpha = Math.min(1, cap.alpha + frameSeconds / FADE_IN_SECONDS);
  addPlaySurface(cap, 0, window.innerHeight + 2, 1);
  const key = `${getSnowTint()}|${width}|${cap.revision}|${fillOf(cap).toFixed(4)}|${cap.alpha.toFixed(3)}`;
  if (key !== ground.drawnKey) {
    ground.drawnKey = key;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(GROUND_HEIGHT * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${GROUND_HEIGHT}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, width, GROUND_HEIGHT);
    // The ground's surface is the bottom edge of the screen, a little
    // below it so the drifts sit on it rather than on a line.
    context.globalAlpha = cap.alpha;
    drawCap(context, cap, 0, GROUND_HEIGHT + 2);
    context.globalAlpha = 1;
  }
  return left;
}

// How much snow is falling: the weather overlay's amount (0-500), or 0 when
// no snow falls. Snow piles up faster the more falls, and melts away at 0.
// `onArrival`: the snow came with the page, so it has been falling a while
// already and surfaces start out partly snowy.
export function setSnowfall(amount: number, onArrival = false) {
  if (window !== window.top) return;
  snowfall = Math.max(0, amount);
  if (snowfall > 0 && onArrival) arrivedSnowing = true;
  if (snowfall > 0 && frame === null) {
    lastPile = performance.now();
    lastFrameTime = lastPile;
    startSnowPlay();
    frame = requestAnimationFrame(step);
  }
}

function stopSnowAccumulation() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  stopSnowPlay();
  for (const board of boards.values()) board.canvas.remove();
  boards.clear();
  ground?.canvas.remove();
  ground = null;
  // When it snows again, everything starts out bare again.
  caps = new WeakMap();
}
