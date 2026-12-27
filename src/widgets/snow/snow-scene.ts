import {
  BRIGHT,
  clamp,
  depositSnow,
  random,
  slideSnow,
  SnowBalls,
  type SnowSurface,
  topAt,
} from "../../main-features/appearance/snow/snow-balls.js";
import {
  litSnow,
  shadeStippledPile,
} from "../../main-features/appearance/snow/snow-stipple.js";
import { WindField } from "../../main-features/appearance/snow/wind-field.js";
import { snowColor } from "../../main-features/appearance/snow-tint.js";

import { PineTree } from "./pine-tree.js";
import { type Cabin, CabinArt, drawHill, type SceneColors } from "./scenery.js";

const COLUMN = 2;
const FLAKES_PER_AREA = 1 / 850;
const REFILL_SECONDS = 45;

type Pile = SnowSurface & { capacity: Float32Array };

type Flake = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  fall: number;
  phase: number;
  alpha: number;
};

export class SnowScene {
  width = 0;
  height = 0;
  private piles: Pile[] = [];
  private flakes: Flake[] = [];
  private readonly wind = new WindField();
  private lastPointer: { x: number; y: number; time: number } | null = null;
  private time = 0;
  private cabin: Cabin = { left: 0, right: 0, roof: 0, base: 0, slab: 0 };
  private readonly cabinArt = new CabinArt();
  readonly tree: PineTree = new PineTree({
    windAt: (x, y) => this.wind.at(x, y),
    powder: (x, y, vx, vy, spread, life) =>
      this.balls.addPowder(x, y, vx, vy, spread, life),
    groundAt: (x) => {
      const ground = this.piles[0];
      return ground ? topAt(ground, clamp(x, 0, this.width)) : this.height;
    },
    drop: (x, area) => {
      const ground = this.piles[0];
      if (ground) depositSnow(ground, x, area, 20);
    },
    hitsBall: (x, y) => {
      const ball = this.balls.ballAt(x, y);
      return ball !== null && Math.hypot(ball.x - x, ball.y - y) < ball.r;
    },
  });
  readonly balls: SnowBalls = new SnowBalls({
    windAt: (x, y) => this.wind.at(x, y),
    wind: {
      push: (...args) => this.wind.push(...args),
      shock: (x, y, force) => {
        this.wind.shock(x, y, force);
        this.tree.shock(x, y, force);
      },
    },
    maxBalls: 14,
    rollStart: 30,
    growth: 0.75,
    minRadius: 11.5,
    hitObstacle: (ball) => {
      return this.tree.hitBy(ball.x, ball.y, ball.vx, ball.vy, ball.r);
    },
  });

  constructor(private readonly flakeScale = 1) {}

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.wind.resize(width, height);
    this.cabin = {
      left: width * 0.05,
      right: width * 0.4,
      roof: height * 0.58,
      base: height,
      slab: height * 0.035,
    };
    this.tree.resize(width * 0.79, height * 0.93, height * 0.7);
    this.piles = [
      this.makePile(0, width, height, height * 0.115, true),
      this.makePile(
        this.cabin.left - 2,
        this.cabin.right + 2,
        this.cabin.roof,
        height * 0.05,
        false
      ),
    ];
    const count = Math.round(
      width * height * FLAKES_PER_AREA * this.flakeScale
    );
    this.flakes = Array.from({ length: count }, () => this.makeFlake(true));
    this.balls.setSize(width, height, Math.min(height * 0.16, width * 0.13));
    this.balls.setSurfaces(this.piles);
  }

  private makePile(
    left: number,
    right: number,
    y: number,
    peak: number,
    ground: boolean
  ): Pile {
    const columns = Math.max(2, Math.ceil((right - left) / COLUMN) + 1);
    const heights = new Float32Array(columns);
    const capacity = new Float32Array(columns);
    const phase = random(0, 6);
    for (let i = 0; i < columns; i++) {
      const x = i * COLUMN;
      const wave =
        0.8 +
        0.13 * Math.sin(x / 31 + phase) +
        0.07 * Math.sin(x / 13 + phase * 2);
      const side = Math.min(x, right - left - x);
      const end = ground ? 1 : Math.sqrt(clamp(side / (peak * 1.8), 0, 1));
      capacity[i] = peak * wave * end;
      heights[i] = capacity[i]! * 0.85;
    }
    return {
      id: {},
      left,
      right,
      y,
      column: COLUMN,
      heights,
      capacity,
      limit: this.height * 0.26,
      ground,
      touch: () => {},
    };
  }

  private makeFlake(anywhere: boolean): Flake {
    const depth = Math.random() ** 1.7;
    return {
      x: random(0, this.width),
      y: anywhere ? random(-10, this.height * 0.85) : random(-24, -4),
      vx: 0,
      vy: 0,
      size: 0.8 + depth * 1.7,
      fall: 17 + depth * 26,
      phase: random(0, Math.PI * 2),
      alpha: 0.5 + depth * 0.5,
    };
  }

  movePointer(x: number, y: number, now: number) {
    const last = this.lastPointer;
    if (last && now - last.time < 200) {
      const seconds = Math.max(0.004, (now - last.time) / 1000);
      this.wind.push(
        last.x,
        last.y,
        x,
        y,
        (x - last.x) / seconds,
        (y - last.y) / seconds
      );
    }
    if (last && now - last.time < 200) {
      const seconds = Math.max(0.004, (now - last.time) / 1000);
      this.tree.brush(x, y, (x - last.x) / seconds, (y - last.y) / seconds);
    }
    this.lastPointer = { x, y, time: now };
    this.balls.movePointer(x, y, now);
  }

  isTouchable(x: number, y: number): boolean {
    return (
      this.balls.ballAt(x, y) === null &&
      (this.cabinArt.isWindow(this.cabin, x, y) || this.tree.contains(x, y))
    );
  }

  toggleWindow(x: number, y: number): boolean {
    if (!this.cabinArt.isWindow(this.cabin, x, y)) return false;
    this.cabinArt.lit = !this.cabinArt.lit;
    return true;
  }

  leavePointer() {
    this.lastPointer = null;
    this.balls.leavePointer();
  }

  step(seconds: number) {
    this.time += seconds;
    this.wind.step(seconds);
    this.stepPiles(seconds);
    this.stepFlakes(seconds);
    this.tree.step(seconds);
    this.cabinArt.step(seconds);
    this.balls.step(seconds);
  }

  private stepPiles(seconds: number) {
    for (const pile of this.piles) {
      const { heights, capacity } = pile;
      for (let i = 0; i < heights.length; i++) {
        const missing = capacity[i]! - heights[i]!;
        const pace =
          missing > 0 ? capacity[i]! / REFILL_SECONDS : missing * 0.03;
        heights[i] = Math.max(0, heights[i]! + pace * seconds);
      }
      const soft = Math.min(0.2, 2.4 * seconds) / 2;
      for (let i = 0; i < heights.length - 1; i++) {
        const slide = (heights[i]! - heights[i + 1]!) * soft;
        heights[i] = heights[i]! - slide;
        heights[i + 1] = heights[i + 1]! + slide;
      }
      slideSnow(pile);
    }
  }

  private stepFlakes(seconds: number) {
    const breeze =
      9 * Math.sin(this.time * 0.31) + 5 * Math.sin(this.time * 0.83 + 1);
    for (const flake of this.flakes) {
      const [windX, windY] = this.wind.at(flake.x, flake.y);
      const flutter = Math.sin(this.time * 1.7 + flake.phase) * 8;
      const follow = 1 - Math.exp((-7 / flake.size) * seconds);
      flake.vx += (windX + breeze + flutter - flake.vx) * follow;
      flake.vy += (windY + flake.fall - flake.vy) * follow;
      const oldY = flake.y;
      flake.x += flake.vx * seconds;
      flake.y = Math.max(-40, flake.y + flake.vy * seconds);
      if (flake.x < -6) flake.x = this.width + 5;
      if (flake.x > this.width + 6) flake.x = -5;
      const landed = this.piles.find(
        (pile) =>
          flake.x >= pile.left &&
          flake.x <= pile.right &&
          oldY - 1 <= pile.y &&
          flake.y >= topAt(pile, flake.x)
      );
      if (landed) {
        depositSnow(landed, flake.x, flake.size * flake.size * 0.5, 6);
        Object.assign(flake, this.makeFlake(false));
      } else if (
        this.balls.ballAt(flake.x, flake.y) ||
        this.tree.catchFlake(flake.x, flake.y, flake.size)
      ) {
        Object.assign(flake, this.makeFlake(false));
      }
    }
  }

  private drawFlakes(context: CanvasRenderingContext2D, near: boolean) {
    context.fillStyle = snowColor(BRIGHT);
    for (const flake of this.flakes) {
      if (flake.size > 1.45 !== near) continue;
      context.globalAlpha = flake.alpha;
      context.beginPath();
      context.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  draw(context: CanvasRenderingContext2D, colors: SceneColors) {
    context.clearRect(0, 0, this.width, this.height);
    drawHill(context, this.width, this.height, colors.hill);
    this.drawFlakes(context, false);
    this.cabinArt.draw(context, this.cabin, colors);
    this.tree.draw(context, colors.tree);
    const [ground, roof] = this.piles;
    if (roof) this.drawPile(context, roof);
    this.balls.drawBalls(context, colors.accent);
    if (ground) this.drawPile(context, ground);
    this.balls.drawPowder(context);
    this.drawFlakes(context, true);
  }

  private drawPile(context: CanvasRenderingContext2D, pile: Pile) {
    const { heights, left, right, y, ground } = pile;
    const lip = ground ? 0 : this.height * 0.022;
    context.save();
    context.beginPath();
    context.moveTo(left, y);
    for (let i = 0; i < heights.length; i++) {
      const before = heights[Math.max(0, i - 1)]!;
      const after = heights[Math.min(heights.length - 1, i + 1)]!;
      const side = Math.min(i, heights.length - 1 - i) * COLUMN;
      const end = ground ? 1 : Math.sqrt(clamp(side / 9, 0, 1));
      const h = ((before + heights[i]! * 2 + after) / 4) * end;
      context.lineTo(Math.min(right, left + i * COLUMN), y - h);
    }
    context.lineTo(right, y);
    if (!ground) {
      for (let i = heights.length - 1; i >= 0; i--) {
        const x = Math.min(right, left + i * COLUMN);
        const side = Math.min(x - left, right - x);
        const end = Math.sqrt(clamp(side / 12, 0, 1));
        const droop = lip * (0.7 + 0.5 * Math.sin(x / 9)) * end;
        context.lineTo(x, y + Math.min(droop, heights[i]! * 0.8));
      }
    }
    context.closePath();
    context.fillStyle = litSnow();
    context.fill();
    context.clip();
    shadeStippledPile(
      context,
      heights,
      COLUMN,
      left,
      y,
      y + lip * 2,
      ground ? this.height * 0.1 : this.height * 0.06
    );
    context.restore();
  }

  placeSnowman(x: number) {
    const size = this.height * 0.105;
    this.balls.placeSnowman(x, [size, size * 0.78, size * 0.66]);
  }
}
