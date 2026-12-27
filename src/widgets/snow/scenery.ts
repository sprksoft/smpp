import { colord, extend } from "colord";
import mixPlugin from "colord/plugins/mix";
import type { TreeColors } from "./pine-tree.js";

extend([mixPlugin]);

export type SceneColors = {
  accent: string;
  hill: string;
  wall: string;
  roof: string;
  windowOn: string;
  windowOff: string;
  tree: TreeColors;
};

export type Cabin = {
  left: number;
  right: number;
  roof: number;
  base: number;
  slab: number;
};

const mix = (from: string, to: string, part: number) =>
  colord(from).mix(to, part).toHex();

export function readSceneColors(): SceneColors {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) => {
    const color = colord(style.getPropertyValue(name).trim());
    return color.isValid() ? color.alpha(1).toHex() : fallback;
  };
  const base = token("--color-base01", "#22243a");
  const soft = token("--color-base02", "#30334d");
  const line = token("--color-base03", "#444866");
  const accent = token("--color-accent", "#7aa2f7");
  const dark = colord(base).isDark();
  const pine = mix(mix("#3f8468", line, dark ? 0.3 : 0.2), accent, 0.12);
  return {
    accent,
    hill: mix(base, soft, 0.65),
    wall: line,
    roof: mix(line, "#000000", 0.28),
    windowOn: "#ffd58a",
    windowOff: soft,
    tree: {
      light: pine,
      dark: mix(pine, "#0c1a24", 0.2),
      trunk: mix("#6f5140", line, 0.25),
    },
  };
}

export function drawHill(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string
) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, height);
  context.lineTo(0, height * 0.8);
  context.bezierCurveTo(
    width * 0.25,
    height * 0.62,
    width * 0.5,
    height * 0.66,
    width * 0.66,
    height * 0.76
  );
  context.bezierCurveTo(
    width * 0.8,
    height * 0.83,
    width * 0.92,
    height * 0.76,
    width,
    height * 0.7
  );
  context.lineTo(width, height);
  context.closePath();
  context.fill();
}

export class CabinArt {
  lit = true;
  private glow = 1;

  private window({ left, right, roof, base }: Cabin) {
    const size = (right - left) * 0.24;
    return {
      x: (left + right) / 2 - size / 2,
      y: roof + (base - roof) * 0.3,
      size,
    };
  }

  isWindow(cabin: Cabin, x: number, y: number): boolean {
    const pane = this.window(cabin);
    return (
      x >= pane.x - 4 &&
      x <= pane.x + pane.size + 4 &&
      y >= pane.y - 4 &&
      y <= pane.y + pane.size + 4
    );
  }

  step(seconds: number) {
    this.glow +=
      ((this.lit ? 1 : 0) - this.glow) * (1 - Math.exp(-9 * seconds));
  }

  draw(context: CanvasRenderingContext2D, cabin: Cabin, colors: SceneColors) {
    const { left, right, roof, base, slab } = cabin;
    const width = right - left;
    context.fillStyle = colors.wall;
    context.fillRect(left + width * 0.1, roof, width * 0.8, base - roof);
    const pane = this.window(cabin);
    const paint = (color: string) => {
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(pane.x, pane.y, pane.size, pane.size, pane.size * 0.18);
      context.fill();
    };
    paint(colors.windowOff);
    context.globalAlpha = Math.max(0, Math.min(1, this.glow));
    paint(colors.windowOn);
    context.globalAlpha = 1;
    context.fillStyle = colors.wall;
    context.fillRect(pane.x + pane.size / 2 - 1.2, pane.y, 2.4, pane.size);
    context.fillRect(pane.x, pane.y + pane.size / 2 - 1.2, pane.size, 2.4);
    context.fillStyle = colors.roof;
    context.beginPath();
    context.roundRect(left, roof, width, slab, slab * 0.5);
    context.fill();
  }
}
