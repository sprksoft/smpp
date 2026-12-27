import { colord, extend } from "colord";
import lchPlugin from "colord/plugins/lch";

extend([lchPlugin]);

export type SnowRgb = readonly [number, number, number];

const TINT_FROM = 0.3;
const TINT_FULL = 0.65;
const BLUE_MULTIPLIER: SnowRgb = [0.52, 0.72, 0.95];

let tint = 0;

function luminance(color: string): number | null {
  const parsed = colord(color.trim());
  if (!parsed.isValid()) return null;
  const { r, g, b } = parsed.toRgb();
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function refreshSnowTint(): number {
  const style = getComputedStyle(document.documentElement);
  const levels = ["--color-base00", "--color-base01"]
    .map((name) => luminance(style.getPropertyValue(name)))
    .filter((level): level is number => level !== null);
  const level = levels.length ? Math.max(...levels) : 0;
  const t = Math.max(
    0,
    Math.min(1, (level - TINT_FROM) / (TINT_FULL - TINT_FROM))
  );
  tint = t * t * (3 - 2 * t);
  return tint;
}

export function getSnowTint(): number {
  return tint;
}

export function snowColor(color: SnowRgb, strength = 1, alpha = 1): string {
  const amount = tint * strength;
  const [r, g, b] = color.map((channel, i) =>
    Math.round(channel * (1 - amount * (1 - (BLUE_MULTIPLIER[i] ?? 1))))
  );
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
