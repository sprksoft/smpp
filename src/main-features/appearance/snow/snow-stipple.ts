import { getSnowTint, snowColor, type SnowRgb } from "../snow-tint.js";

const TILE = 160;
const LEVELS = 9;
const PILE_TINT = 0.38;
const LIT: SnowRgb = [248, 250, 254];
const SHADE: SnowRgb = [219, 228, 243];
const SPARSE = 0.035;

let ranks: Float32Array | null = null;
let tiles: HTMLCanvasElement[] = [];
let tilesTint = -1;

function speckRanks(): Float32Array {
  if (ranks) return ranks;
  const count = TILE * TILE;
  const raw = Float32Array.from({ length: count }, () => Math.random());
  const clumped = new Float32Array(count);
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const at = (dx: number, dy: number) =>
        raw[((y + dy + TILE) % TILE) * TILE + ((x + dx + TILE) % TILE)] ?? 0;
      clumped[y * TILE + x] =
        at(0, 0) + 0.65 * (at(1, 0) + at(0, 1) + at(-1, 0) + at(0, -1));
    }
  }
  const order = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => (clumped[a] ?? 0) - (clumped[b] ?? 0)
  );
  const result = new Float32Array(count);
  order.forEach((index, rank) => {
    result[index] = rank / count;
  });
  ranks = result;
  return result;
}

function shadeTiles(): HTMLCanvasElement[] {
  if (tilesTint === getSnowTint()) return tiles;
  tilesTint = getSnowTint();
  const values = speckRanks();
  const color = snowColor(SHADE, PILE_TINT);
  tiles = Array.from({ length: LEVELS }, (_, level) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = TILE;
    const context = canvas.getContext("2d");
    if (!context) return canvas;
    const from = level === 0 ? 0 : SPARSE + ((level - 1) / (LEVELS - 1)) * 0.93;
    const to = SPARSE + (level / (LEVELS - 1)) * 0.93;
    context.fillStyle = color;
    for (let i = 0; i < values.length; i++) {
      const value = values[i] ?? 0;
      if (value < from || value >= to) continue;
      context.fillRect(i % TILE, Math.floor(i / TILE), 1, 1);
    }
    return canvas;
  });
  return tiles;
}

export function litSnow(): string {
  return snowColor(LIT, PILE_TINT);
}

function stipple(
  context: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  x: number,
  y: number,
  angle: number
): boolean {
  const pattern = context.createPattern(tile, "repeat");
  if (!pattern) return false;
  const speck = 1.35 / Math.max(1, window.devicePixelRatio || 1);
  pattern.setTransform(
    new DOMMatrix()
      .translateSelf(x, y)
      .rotateSelf((angle * 180) / Math.PI)
      .scaleSelf(speck, speck)
  );
  context.fillStyle = pattern;
  return true;
}

export function drawStippledBall(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  seed: number
) {
  context.fillStyle = litSnow();
  context.beginPath();
  context.arc(x, y, r, 0, Math.PI * 2);
  context.fill();
  shadeTiles().forEach((tile, level) => {
    if (!stipple(context, tile, x + seed, y + seed, angle)) return;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    if (level > 0) {
      const depth = level / LEVELS;
      const lit = r * (0.78 + 0.62 * depth);
      const shift = r * (0.3 + 0.34 * depth);
      context.save();
      context.clip();
      context.beginPath();
      context.rect(x - r, y - r, r * 2, r * 2);
      context.arc(x - shift, y - shift * 1.05, lit, 0, Math.PI * 2);
      context.fill("evenodd");
      context.restore();
    } else {
      context.fill();
    }
  });
}

export function shadeStippledPile(
  context: CanvasRenderingContext2D,
  heights: Float32Array,
  column: number,
  left: number,
  base: number,
  bottom: number,
  thickness: number
) {
  const count = heights.length;
  const reach = Math.max(2, Math.round(15 / column));
  const stride = Math.max(1, Math.round(2 / column));
  const lit: [number, number][] = [];
  const at = (i: number) => heights[Math.max(0, Math.min(count - 1, i))] ?? 0;
  for (let i = 0; i < count + stride; i += stride) {
    const rise = (at(i + reach) - at(i - reach)) / (2 * reach * column);
    const facing = Math.max(-1, Math.min(1, rise * 3.2));
    lit.push([
      left + Math.min(i, count - 1) * column,
      base - at(i) + thickness * (0.42 + 0.75 * facing),
    ]);
  }
  const band = (thickness * 0.75) / LEVELS;
  const right = left + (count - 1) * column;
  shadeTiles().forEach((tile, level) => {
    if (!stipple(context, tile, left, base, 0)) return;
    context.beginPath();
    if (level === 0) {
      context.rect(left - 4, base - 300, right - left + 8, bottom - base + 300);
    } else {
      context.moveTo(left - 4, bottom);
      for (const [x, y] of lit) context.lineTo(x, y + band * level);
      context.lineTo(right + 4, bottom);
      context.closePath();
    }
    context.fill();
  });
}

export function shadeStippledSide(
  context: CanvasRenderingContext2D,
  left: number,
  right: number,
  top: number,
  bottom: number
) {
  shadeTiles().forEach((tile, level) => {
    if (!stipple(context, tile, left, top, 0)) return;
    const from = left + (right - left) * (level / LEVELS);
    context.fillRect(from, top, right - from + 60, bottom - top);
  });
}

export function drawStippledLump(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  seed: number
) {
  const count = 7;
  const points = Array.from({ length: count }, (_, i): [number, number] => {
    const turn = angle + (i / count) * Math.PI * 2;
    const reach = r * (0.92 + 0.26 * Math.sin(seed * 3.7 + i * 2.4));
    return [x + Math.cos(turn) * reach, y + Math.sin(turn) * reach * 0.85];
  });
  const shape = new Path2D();
  points.forEach((point, i) => {
    const next = points[(i + 1) % count] ?? point;
    const middle: [number, number] = [
      (point[0] + next[0]) / 2,
      (point[1] + next[1]) / 2,
    ];
    if (i === 0) {
      const last = points[count - 1] ?? point;
      shape.moveTo((last[0] + point[0]) / 2, (last[1] + point[1]) / 2);
    }
    shape.quadraticCurveTo(point[0], point[1], ...middle);
  });
  context.fillStyle = litSnow();
  context.fill(shape);
  context.save();
  context.clip(shape);
  shadeStippledSide(
    context,
    x - r * 0.2,
    x + r * 1.1,
    y - r * 1.2,
    y + r * 1.2
  );
  context.restore();
}
