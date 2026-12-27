import { snowColor, type SnowRgb } from "../snow-tint.js";
import { drawStippledBall, drawStippledLump } from "./snow-stipple.js";
import {
  animateLook,
  createLook,
  drawArms,
  drawButtons,
  drawFace,
  drawScarf,
  type SnowmanLook,
} from "./snowman-look.js";

const GRAVITY = 1100;
const MAX_POWDER = 420;
const START_PART = 0.62;
const SINK_DELAY = 0.2;
const PACKED = 1.3;
const SNOWMAN_BASE = 0.5;
const SNOWMAN_HEAD = 0.34;
const ROLL_OFF = 2;
const GRIP = 0.075;
const STICK_TILT = 0.46;
const SLIP_TILT = 0.75;
const STICK_SPEED = 240;
const STRAIGHTEN = 3.5;
const CALM_WIND = 60;
const HEAD_RATIO = 0.5;
const MERGE_SECONDS = 0.24;
const ROLL_MAX_SPEED = 850;
const BURST_SPEED = 640;
const KNOCK_SPEED = 260;
const LOOSE_SECONDS = 0.7;
const JOINT = 0.8;
const EDGE_REACH = 8;
const THROW_LIMIT = 1900;
const THROW_APART_SPEED = 420;
const SWING_SPEED = 650;
const CHUNK_FROM = 15;
const CRUMBLE_IMPACT = 60;

export const BRIGHT: SnowRgb = [253, 254, 255];

export type SnowSurface = {
  id: object;
  left: number;
  right: number;
  y: number;
  column: number;
  heights: Float32Array;
  limit: number;
  ground: boolean;
  touch: () => void;
};

type Powder = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
};

export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  grainX: number;
  below: Ball | null;
  above: Ball | null;
  offset: number;
  lean: number;
  leanSpeed: number;
  headAge: number;
  fragile: boolean;
  look: SnowmanLook | null;
  crumb: boolean;
  rest: number;
  sunk: number;
  into: Ball | null;
  merged: number;
  loose: number;
  support: object | null;
};

type Drift = {
  surface: object;
  x: number;
  area: number;
  spread: number;
  seconds: number;
  age: number;
};

type Pointer = { x: number; y: number; vx: number; vy: number; time: number };

type Options = {
  windAt: (x: number, y: number) => [number, number];
  wind: {
    push: (
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      velocityX: number,
      velocityY: number
    ) => void;
    shock: (x: number, y: number, force: number) => void;
  };
  maxBalls: number;
  rollStart: number;
  growth: number;
  minRadius: number;
  hitObstacle?: (ball: Ball, speed: number) => boolean;
};

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export const random = (min: number, max: number) =>
  min + Math.random() * (max - min);

const ease = (part: number) => part * part * (3 - 2 * part);

export function heightAt(surface: SnowSurface, x: number): number {
  if (x < surface.left || x > surface.right) return 0;
  const at = (x - surface.left) / surface.column;
  const i = clamp(Math.floor(at), 0, surface.heights.length - 2);
  const part = clamp(at - i, 0, 1);
  return surface.heights[i]! * (1 - part) + surface.heights[i + 1]! * part;
}

export function topAt(surface: SnowSurface, x: number): number {
  return surface.y - heightAt(surface, x);
}

function limitAt(surface: SnowSurface, i: number): number {
  const { heights, column, limit, ground } = surface;
  const x = i * column;
  const wave = 0.86 + 0.09 * Math.sin(x / 41) + 0.05 * Math.sin(x / 17 + 2);
  if (ground) return limit * wave;
  const span = (heights.length - 1) * column;
  const round = Math.min(span / 2, limit * 3);
  const inside = clamp(Math.min(x, span - x) / round, 0, 1);
  return limit * wave * Math.sqrt(1 - (1 - inside) ** 2);
}

function roundOff(surface: SnowSurface) {
  const { heights } = surface;
  const middle = Math.floor(heights.length / 2);
  for (const direction of [1, -1]) {
    let extra = 0;
    let i = direction === 1 ? 0 : heights.length - 1;
    while (direction === 1 ? i < middle : i >= middle) {
      const limit = limitAt(surface, i);
      const room = limit - heights[i]!;
      if (room < 0) {
        extra -= room;
        heights[i] = limit;
      } else if (extra > 0) {
        const added = Math.min(extra, room * 0.1);
        heights[i] = heights[i]! + added;
        extra -= added;
      }
      i += direction;
    }
  }
}

export function depositSnow(
  surface: SnowSurface,
  x: number,
  area: number,
  spread: number
) {
  const { heights, column } = surface;
  const center = (x - surface.left) / column;
  const sigma = Math.max(1, spread / column / 2);
  const first = Math.max(0, Math.floor(center - sigma * 3));
  const last = Math.min(heights.length - 1, Math.ceil(center + sigma * 3));
  const peak = area / column / (sigma * Math.sqrt(2 * Math.PI));
  for (let i = first; i <= last; i++) {
    const added = peak * Math.exp(-0.5 * ((i - center) / sigma) ** 2);
    const limit = limitAt(surface, i);
    if (limit <= 0) continue;
    const room = Math.max(0, limit - heights[i]!);
    heights[i] = heights[i]! + room * (1 - Math.exp(-added / limit));
  }
}

export function slideSnow(surface: SnowSurface, first = 0, last = Infinity) {
  const { heights, column } = surface;
  const steepest = 0.55 * column;
  const from = Math.max(0, first);
  const to = Math.min(heights.length - 1, last);
  for (let round = 0; round < 6; round++) {
    for (let step = 0; step < to - from; step++) {
      const i = round % 2 ? to - 1 - step : from + step;
      const difference = heights[i]! - heights[i + 1]!;
      const excess = Math.abs(difference) - steepest;
      if (excess <= 0) continue;
      const moved = Math.sign(difference) * excess * 0.45;
      heights[i] = heights[i]! - moved;
      heights[i + 1] = heights[i + 1]! + moved;
    }
  }
  roundOff(surface);
}

export class SnowBalls {
  private width = 0;
  private height = 0;
  private maxRadius = 30;
  private surfaces: SnowSurface[] = [];
  private lastPlaces = new Map<object, { left: number; y: number }>();
  private powder: Powder[] = [];
  private balls: Ball[] = [];
  private drifts: Drift[] = [];
  private pointer: Pointer | null = null;
  private held: Ball | null = null;
  private grabX = 0;
  private grabY = 0;
  private heldSpeed = 0;
  private sweep = 0;
  private time = 0;

  constructor(private readonly options: Options) {}

  get count() {
    return this.balls.length;
  }

  get isEmpty() {
    return (
      this.balls.length === 0 &&
      this.powder.length === 0 &&
      this.drifts.length === 0
    );
  }

  get grippable(): Ball | null {
    if (this.held) return this.held;
    return this.pointer ? this.ballAt(this.pointer.x, this.pointer.y) : null;
  }

  setSize(width: number, height: number, maxRadius: number) {
    if (this.width) {
      for (const ball of this.balls) ball.x *= width / this.width;
    }
    this.width = width;
    this.height = height;
    this.maxRadius = maxRadius;
  }

  setSurfaces(surfaces: SnowSurface[]) {
    const places = new Map<object, { left: number; y: number }>();
    for (const surface of surfaces) {
      places.set(surface.id, { left: surface.left, y: surface.y });
    }
    for (const ball of this.balls) {
      if (ball.below || !ball.support || ball === this.held) continue;
      const before = this.lastPlaces.get(ball.support);
      const after = places.get(ball.support);
      if (!before || !after) continue;
      for (const part of this.stackOf(ball)) {
        part.x += after.left - before.left;
        part.y += after.y - before.y;
      }
    }
    this.surfaces = surfaces;
    this.lastPlaces = places;
  }

  addPowder(
    x: number,
    y: number,
    vx: number,
    vy: number,
    spread: number,
    life = random(0.5, 1.1)
  ) {
    if (this.powder.length >= MAX_POWDER) return;
    this.powder.push({
      x,
      y,
      vx: vx + random(-spread, spread),
      vy: vy + random(-spread, spread * 0.3),
      size: random(0.7, 2.1),
      life,
    });
  }

  private restingY(surface: SnowSurface, x: number, r: number): number {
    const reach = r * 0.6;
    const average =
      (heightAt(surface, x - reach) +
        heightAt(surface, x) +
        heightAt(surface, x + reach)) /
      3;
    return surface.y - average * 0.75 - r;
  }

  private surfaceBelow(x: number, y: number): SnowSurface | null {
    let best: SnowSurface | null = null;
    for (const surface of this.surfaces) {
      if (x < surface.left || x > surface.right || surface.y < y) continue;
      if (!best || surface.y < best.y) best = surface;
    }
    return best;
  }

  private snowAt(x: number, y: number): SnowSurface | null {
    for (const surface of this.surfaces) {
      if (x < surface.left || x > surface.right) continue;
      if (y >= topAt(surface, x) - 1 && y <= surface.y + EDGE_REACH)
        return surface;
    }
    return null;
  }

  movePointer(x: number, y: number, now: number) {
    const last = this.pointer;
    if (!last || now - last.time > 200) {
      this.pointer = { x, y, vx: 0, vy: 0, time: now };
      this.sweep = 0;
      return;
    }
    const seconds = Math.max(0.004, (now - last.time) / 1000);
    const vx = clamp((x - last.x) / seconds, -2500, 2500);
    const vy = clamp((y - last.y) / seconds, -2500, 2500);
    this.pointer = {
      x,
      y,
      vx: last.vx + (vx - last.vx) * 0.45,
      vy: last.vy + (vy - last.vy) * 0.45,
      time: now,
    };
    if (!this.held) this.touchSnow(last, this.pointer);
  }

  leavePointer() {
    if (this.held) return;
    this.pointer = null;
    this.sweep = 0;
  }

  ballAt(x: number, y: number): Ball | null {
    let best: Ball | null = null;
    let nearest = Infinity;
    for (const ball of this.balls) {
      const distance = Math.hypot(ball.x - x, ball.y - y);
      if (distance <= Math.max(ball.r, 9) && distance < nearest) {
        best = ball;
        nearest = distance;
      }
    }
    return best;
  }

  grab(x: number, y: number): boolean {
    const ball = this.ballAt(x, y);
    if (!ball) return false;
    this.detach(ball);
    this.held = ball;
    ball.r *= Math.sqrt(1 - ease(ball.sunk));
    ball.r *= Math.sqrt(1 - ease(ball.merged));
    ball.into = null;
    ball.merged = 0;
    ball.sunk = 0;
    ball.rest = 0;
    ball.crumb = false;
    ball.fragile = false;
    this.heldSpeed = 0;
    this.grabX = ball.x - x;
    this.grabY = ball.y - y;
    ball.vx = ball.vy = 0;
    ball.support = null;
    return true;
  }

  release(now: number) {
    const { held, pointer } = this;
    this.held = null;
    if (!held || !pointer) return;
    const still = now - pointer.time > 90;
    held.vx = still ? 0 : clamp(pointer.vx, -THROW_LIMIT, THROW_LIMIT);
    held.vy = still ? 0 : clamp(pointer.vy, -THROW_LIMIT, THROW_LIMIT);
    if (held.above && Math.hypot(held.vx, held.vy) > THROW_APART_SPEED) {
      this.throwApart(held);
    }
  }

  private throwApart(root: Ball) {
    const { vx, vy } = root;
    const stack = this.stackOf(root);
    for (let i = stack.length - 1; i >= 1; i--) {
      const ball = stack[i]!;
      ball.fragile = true;
      this.detach(ball);
      const pace = 1 + 0.1 * i;
      ball.vx = vx * pace + random(-50, 50);
      ball.vy = vy * pace - random(0, 70);
      ball.loose = LOOSE_SECONDS;
    }
    root.loose = LOOSE_SECONDS;
    root.fragile = true;
    root.look = null;
    root.lean = root.leanSpeed = 0;
  }

  private makeBall(x: number, y: number, r: number): Ball {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      r,
      angle: 0,
      grainX: random(0, 96),
      below: null,
      above: null,
      offset: 0,
      lean: 0,
      leanSpeed: 0,
      headAge: 0,
      fragile: false,
      look: null,
      crumb: false,
      rest: 0,
      sunk: 0,
      into: null,
      merged: 0,
      loose: 0,
      support: null,
    };
  }

  private touchSnow(from: Pointer, to: Pointer) {
    const dx = to.x - from.x;
    const speed = Math.hypot(to.vx, to.vy);
    if (this.pushBall(from, to)) {
      this.sweep = 0;
      return;
    }
    const surface = this.snowAt(to.x, to.y);
    if (!surface || dx === 0) {
      this.sweep = 0;
      return;
    }
    this.plough(surface, from.x, to.x, to.y, speed);
    if (speed > ROLL_MAX_SPEED || heightAt(surface, to.x) < 0.8) {
      this.sweep = 0;
      return;
    }
    this.sweep = Math.sign(this.sweep) === Math.sign(dx) ? this.sweep + dx : dx;
    if (
      Math.abs(this.sweep) < this.options.rollStart ||
      this.balls.length >= this.options.maxBalls
    )
      return;
    this.sweep = 0;
    const radius = this.options.minRadius * START_PART;
    const ball = this.makeBall(
      to.x + Math.sign(dx) * radius,
      this.restingY(surface, to.x, radius),
      radius
    );
    ball.vx = to.vx * 0.5;
    ball.support = surface.id;
    this.balls.push(ball);
  }

  private pushBall(from: Pointer, to: Pointer): boolean {
    const dx = to.x - from.x;
    const direction = Math.sign(dx);
    if (!direction) return false;
    let pushed = false;
    for (const ball of this.balls) {
      if (ball.below || ball.above || ball.crumb || ball.into || ball.sunk > 0)
        continue;
      const lowest = ball.r < 9 ? -ball.r : ball.r * 0.4;
      if (to.y < ball.y + lowest) continue;
      if (to.y > ball.y + ball.r + 14) continue;
      const front = to.x + direction * ball.r * 0.85;
      const wasAhead = (ball.x - from.x) * direction > -ball.r * 0.5;
      const reached = (front - ball.x) * direction > 0;
      if (!wasAhead || !reached) continue;
      this.moveBall(ball, clamp(front, ball.r, this.width - ball.r));
      ball.vx = clamp(to.vx * 0.55, -420, 420);
      pushed = true;
    }
    return pushed;
  }

  private plough(
    surface: SnowSurface,
    fromX: number,
    toX: number,
    y: number,
    speed: number
  ) {
    const { heights, column } = surface;
    const direction = Math.sign(toX - fromX);
    const soft = 12;
    const left = Math.min(fromX, toX);
    const right = Math.max(fromX, toX);
    const first = Math.max(
      0,
      Math.floor((left - soft - surface.left) / column)
    );
    const last = Math.min(
      heights.length - 1,
      Math.ceil((right + soft - surface.left) / column)
    );
    const strength = clamp(speed / 900, 0.05, 0.75);
    let moved = 0;
    for (let i = first; i <= last; i++) {
      const x = surface.left + i * column;
      const outside = Math.max(0, left - x, x - right) / soft;
      const edge = outside >= 1 ? 0 : (1 - outside * outside) ** 2;
      const above = heights[i]! - Math.max(0, surface.y - y);
      if (above <= 0) continue;
      const taken = above * strength * edge;
      heights[i] = heights[i]! - taken;
      moved += taken * column;
    }
    if (moved <= 0) return;
    depositSnow(
      surface,
      clamp(toX + direction * 14, surface.left + 1, surface.right - 1),
      moved,
      16
    );
    slideSnow(
      surface,
      first - Math.ceil(50 / column),
      last + Math.ceil(50 / column)
    );
    surface.touch();
    const puffs = Math.min(7, Math.floor((moved * speed) / 26000));
    for (let i = 0; i < puffs; i++) {
      this.addPowder(
        random(left, right),
        topAt(surface, toX) - 1,
        direction * speed * random(0.1, 0.3),
        -speed * random(0.06, 0.2),
        26
      );
    }
  }

  private moveBall(ball: Ball, x: number) {
    const dx = x - ball.x;
    if (!dx) return;
    ball.x = x;
    ball.angle += dx / ball.r;
    for (const surface of this.surfaces) {
      if (x < surface.left || x > surface.right) continue;
      if (ball.y + ball.r < topAt(surface, x) - 1.5) continue;
      if (ball.y > surface.y) continue;
      this.collect(ball, surface, Math.abs(dx));
      return;
    }
  }

  private collect(ball: Ball, surface: SnowSurface, distance: number) {
    const { heights, column } = surface;
    const reach = ball.r * 0.95;
    const center = (ball.x - surface.left) / column;
    const span = reach / column;
    const first = Math.max(0, Math.floor(center - span));
    const last = Math.min(heights.length - 1, Math.ceil(center + span));
    const share = clamp((distance / (reach * 2)) * 0.75, 0, 0.6);
    const room = ball.r < this.maxRadius;
    let taken = 0;
    for (let i = first; i <= last; i++) {
      const edge = 1 - Math.min(1, ((i - center) / (span || 1)) ** 2);
      const amount = heights[i]! * share * edge * (room ? 1 : 0.15);
      heights[i] = heights[i]! - amount;
      taken += amount * column;
    }
    slideSnow(surface, first - 8, last + 8);
    surface.touch();
    if (room) {
      ball.r = Math.min(
        this.maxRadius,
        Math.sqrt(ball.r * ball.r + (taken * this.options.growth) / Math.PI)
      );
    }
    if (taken > 0.5 && Math.random() < distance * 0.03) {
      this.addPowder(ball.x, ball.y + ball.r * 0.8, ball.vx * 0.2, -22, 24);
    }
  }

  private detach(ball: Ball) {
    if (!ball.below) return;
    ball.below.above = null;
    ball.below = null;
    ball.offset = 0;
    ball.lean = 0;
    ball.leanSpeed = 0;
  }

  private rootOf(ball: Ball): Ball {
    let root = ball;
    while (root.below) root = root.below;
    return root;
  }

  private stackOf(root: Ball): Ball[] {
    const stack = [root];
    for (let ball = root.above; ball; ball = ball.above) stack.push(ball);
    return stack;
  }

  private burst(ball: Ball) {
    if (ball.above) {
      const above = ball.above;
      this.detach(above);
      above.vx = ball.vx * 0.4;
      above.loose = LOOSE_SECONDS;
    }
    this.detach(ball);
    this.balls = this.balls.filter((other) => other !== ball);
    this.options.wind.shock(ball.x, ball.y, 120 + ball.r * 11);
    this.shake(ball);
    if (ball.r > CHUNK_FROM) this.breakUp(ball);
    const count = Math.min(60, Math.round(12 + ball.r * 1.8));
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2);
      const from = random(0, ball.r);
      this.addPowder(
        ball.x + Math.cos(angle) * from,
        ball.y + Math.sin(angle) * from,
        Math.cos(angle) * 60 + ball.vx * 0.18,
        Math.sin(angle) * 60 - Math.abs(ball.vy) * 0.15,
        55
      );
    }
    const surface = this.surfaceBelow(ball.x, ball.y);
    if (surface) {
      this.drift(
        surface,
        ball.x,
        Math.PI * ball.r * ball.r * PACKED,
        ball.r * 3
      );
    }
  }

  private drift(surface: SnowSurface, x: number, area: number, spread: number) {
    this.drifts.push({
      surface: surface.id,
      x,
      area,
      spread,
      seconds: 0.3 + spread / 400,
      age: 0,
    });
  }

  private stepDrifts(seconds: number) {
    const touched = new Set<SnowSurface>();
    this.drifts = this.drifts.filter((drift) => {
      const surface = this.surfaces.find((item) => item.id === drift.surface);
      if (!surface) return false;
      const before = ease(drift.age);
      drift.age = Math.min(1, drift.age + seconds / drift.seconds);
      const part = ease(drift.age) - before;
      depositSnow(surface, drift.x, drift.area * part, drift.spread);
      touched.add(surface);
      return drift.age < 1;
    });
    for (const surface of touched) {
      slideSnow(surface);
      surface.touch();
    }
  }

  private breakUp(ball: Ball) {
    const pieces = ball.r > 26 && !ball.fragile ? 3 : 2;
    for (let i = 0; i < pieces; i++) {
      if (this.balls.length >= this.options.maxBalls) return;
      const r = ball.r * random(0.2, 0.32);
      const angle = Math.PI * (1.12 + (0.76 * (i + random(0.2, 0.8))) / pieces);
      const speed = random(130, 260);
      const chunk = this.makeBall(
        clamp(ball.x + Math.cos(angle) * ball.r * 0.6, r, this.width - r),
        ball.y + Math.sin(angle) * ball.r * 0.5,
        r
      );
      chunk.vx = Math.cos(angle) * speed + ball.vx * 0.22;
      chunk.vy = Math.sin(angle) * speed;
      chunk.crumb = true;
      this.balls.push(chunk);
    }
  }

  private shake(source: Ball) {
    const reach = 60 + source.r * 4;
    for (const ball of this.balls) {
      const distance = Math.hypot(ball.x - source.x, ball.y - source.y);
      if (distance > reach || ball === this.held) continue;
      const force = (1 - distance / reach) * (source.r / 20);
      const side = Math.sign(ball.x - source.x) || 1;
      if (ball.below) {
        this.rootOf(ball).leanSpeed += side * force * 1.4;
      } else if (!ball.above) {
        ball.vx += (side * force * 190 * 14) / Math.max(8, ball.r);
        ball.vy -= force * 110;
      }
    }
  }

  private sticks(top: Ball, bottom: Ball): boolean {
    const distance = Math.hypot(top.x - bottom.x, top.y - bottom.y) || 1;
    const tilt = Math.abs(top.x - bottom.x) / distance;
    const speed = Math.abs(top.vx - bottom.vx);
    return speed < STICK_SPEED * (1 - (tilt / STICK_TILT) ** 2);
  }

  private canStack(top: Ball, bottom: Ball): boolean {
    return (
      this.rootOf(bottom).r >= this.maxRadius * SNOWMAN_BASE &&
      top.r >= this.maxRadius * SNOWMAN_HEAD &&
      top.r >= bottom.r * HEAD_RATIO &&
      !bottom.above &&
      !top.below &&
      top.loose <= 0 &&
      bottom.loose <= 0 &&
      top.y < bottom.y &&
      top.r >= this.options.minRadius &&
      !top.crumb &&
      !top.fragile &&
      !bottom.fragile &&
      !bottom.crumb &&
      top.r <= bottom.r &&
      this.sticks(top, bottom) &&
      top.vy >= 0
    );
  }

  private canMerge(top: Ball, bottom: Ball): boolean {
    return (
      !top.above &&
      !top.below &&
      !top.fragile &&
      !bottom.fragile &&
      top.loose <= 0 &&
      bottom.loose <= 0 &&
      top.y < bottom.y &&
      (top.r < bottom.r * HEAD_RATIO ||
        (top.r <= bottom.r &&
          (top.r < this.maxRadius * SNOWMAN_HEAD ||
            this.rootOf(bottom).r < this.maxRadius * SNOWMAN_BASE))) &&
      this.sticks(top, bottom) &&
      top.vy >= 0
    );
  }

  private stack(top: Ball, bottom: Ball) {
    const root = this.rootOf(bottom);
    const impact = clamp(top.vy / 600, 0, 1);
    const miss = clamp((top.x - bottom.x) / bottom.r, -0.8, 0.8);
    bottom.above = top;
    top.below = bottom;
    top.offset = miss * bottom.r * 0.45;
    top.vy = 0;
    top.support = null;
    root.look ??= bottom.look ?? top.look ?? createLook();
    if (bottom !== root) bottom.look = null;
    top.look = null;
    if (!bottom.below) bottom.vx = 0;
    root.leanSpeed += miss * (0.6 + impact);
  }

  melt(part: number) {
    for (const ball of [...this.balls]) {
      ball.r -= this.maxRadius * part * (ball.above ? 0.8 : 1);
      if (ball.r > 2.5) continue;
      if (ball === this.held) this.held = null;
      if (ball.above) this.detach(ball.above);
      this.detach(ball);
      this.balls = this.balls.filter((other) => other !== ball);
    }
  }

  private isTiny(ball: Ball): boolean {
    return (
      (ball.crumb || ball.fragile || ball.r < this.options.minRadius) &&
      !ball.below &&
      !ball.above &&
      ball !== this.held &&
      !ball.into &&
      ball.loose <= 0
    );
  }

  private remove(ball: Ball) {
    this.balls = this.balls.filter((other) => other !== ball);
  }

  private merge(small: Ball, target: Ball) {
    small.into = target;
    small.merged = 0;
    small.support = null;
    this.balls = [small, ...this.balls.filter((other) => other !== small)];
    for (let i = 0; i < 5; i++) {
      this.addPowder(small.x, small.y + small.r * 0.7, 0, -12, 24);
    }
  }

  private grow(ball: Ball, area: number) {
    const limit = Math.min(
      this.maxRadius,
      ball.below?.r ?? Infinity,
      ball.above ? ball.above.r / HEAD_RATIO : Infinity
    );
    const wanted = Math.sqrt(ball.r * ball.r + area / Math.PI);
    const next = Math.max(ball.r, Math.min(limit, wanted));
    const left = area - Math.PI * (next * next - ball.r * ball.r);
    ball.r = next;
    const surface = this.surfaceBelow(ball.x, ball.y);
    if (left > 0.1 && surface) {
      depositSnow(surface, ball.x, left, ball.r * 2.5);
      surface.touch();
    }
  }

  private stepMerges(seconds: number) {
    for (const ball of [...this.balls]) {
      const target = ball.into;
      if (!target) continue;
      if (!this.balls.includes(target)) {
        ball.r *= Math.sqrt(1 - ease(ball.merged));
        ball.into = null;
        ball.merged = 0;
        continue;
      }
      const before = ease(ball.merged);
      ball.merged = Math.min(1, ball.merged + seconds / MERGE_SECONDS);
      const after = ease(ball.merged);
      const follow = before < 1 ? (after - before) / (1 - before) : 1;
      ball.x += (target.x - ball.x) * follow;
      ball.y += (target.y - ball.y) * follow;
      this.grow(target, Math.PI * ball.r * ball.r * (after - before));
      if (ball.merged >= 1) this.remove(ball);
    }
  }

  private sinkTiny(seconds: number) {
    for (const ball of [...this.balls]) {
      if (!this.isTiny(ball)) {
        ball.rest = 0;
        continue;
      }
      if (ball.sunk > 0) {
        ball.sunk += seconds / (0.28 + ball.r / 130);
        if (ball.sunk >= 1) this.remove(ball);
        continue;
      }
      if (!ball.support || Math.abs(ball.vx) > (ball.crumb ? 110 : 30)) {
        ball.rest = 0;
        continue;
      }
      const inUse =
        !ball.crumb &&
        !ball.fragile &&
        this.pointer !== null &&
        performance.now() - this.pointer.time < 900 &&
        Math.hypot(this.pointer.x - ball.x, this.pointer.y - ball.y) < 45;
      if (inUse) continue;
      ball.rest += seconds;
      if (ball.rest < (ball.crumb ? 0.03 : SINK_DELAY)) continue;
      ball.sunk = 0.001;
      const surface = this.surfaces.find((item) => item.id === ball.support);
      if (!surface) continue;
      this.drift(
        surface,
        ball.x,
        Math.PI * ball.r * ball.r * PACKED,
        ball.r * 3
      );
    }
  }

  private animateLooks(seconds: number) {
    for (const root of this.balls) {
      if (root.below) continue;
      if (!root.above) {
        root.look = null;
        continue;
      }
      const head = this.stackOf(root).at(-1)!;
      root.look ??= createLook();
      animateLook(
        root.look,
        head,
        {
          lean: root.lean,
          wind: this.options.windAt(head.x, head.y)[0],
          speed: root.vx,
          pointer: this.pointer,
        },
        seconds
      );
    }
  }

  step(seconds: number) {
    this.time += seconds;
    this.stepPowder(seconds);
    const rounds = 3;
    for (let i = 0; i < rounds; i++) this.stepBalls(seconds / rounds);
    this.stepMerges(seconds);
    this.sinkTiny(seconds);
    this.stepDrifts(seconds);
    this.animateLooks(seconds);
    if (this.pointer && performance.now() - this.pointer.time > 60) {
      const calm = Math.exp(-9 * seconds);
      this.pointer.vx *= calm;
      this.pointer.vy *= calm;
    }
  }

  private stepPowder(seconds: number) {
    if (!this.powder.length) return;
    const follow = 1 - Math.exp(-3.2 * seconds);
    this.powder = this.powder.filter((grain) => {
      const [windX, windY] = this.options.windAt(grain.x, grain.y);
      grain.vx += (windX - grain.vx) * follow;
      grain.vy += (windY + 70 - grain.vy) * follow;
      grain.x += grain.vx * seconds;
      grain.y += grain.vy * seconds;
      grain.life -= seconds;
      return grain.life > 0 && grain.y < this.height;
    });
  }

  private stepBalls(seconds: number) {
    for (const ball of [...this.balls]) {
      ball.loose = Math.max(0, ball.loose - seconds);
      if (ball.below || ball.into || !this.balls.includes(ball)) continue;
      if (ball === this.held) this.stepHeld(ball, seconds);
      else this.stepFree(ball, seconds);
    }
    this.collideBalls();
    for (const ball of [...this.balls]) {
      if (ball.below) continue;
      const stack = this.stackOf(ball);
      for (const part of stack) {
        part.headAge = part.below && !part.above ? part.headAge + seconds : 0;
      }
      if (stack.length > 1) this.stepStack(stack, seconds);
    }
  }

  private stepStack(stack: Ball[], seconds: number) {
    const root = stack[0]!;
    const joints = stack.length - 1;
    const stiffness = 170 / joints ** 1.15;
    const wobble = 0.25 * joints * clamp((joints - 3) / 4, 0.08, 1);
    let force = Math.sin(this.time * 1.3 + root.grainX) * wobble;
    const upright = Math.exp(-STRAIGHTEN * seconds);
    for (let i = 1; i < stack.length; i++) {
      const part = stack[i]!;
      const [windX] = this.options.windAt(part.x, part.y);
      const gust = Math.sign(windX) * Math.max(0, Math.abs(windX) - CALM_WIND);
      force += (gust * 0.075) / joints;
      part.offset *= upright;
    }
    if (root === this.held) {
      const push = clamp((root.vx - this.heldSpeed) / seconds, -6000, 6000);
      this.heldSpeed = root.vx;
      force -= push * 0.003;
    }
    root.leanSpeed +=
      (force -
        stiffness * root.lean -
        (9 / Math.sqrt(joints)) * root.leanSpeed) *
      seconds;
    root.lean += root.leanSpeed * seconds;
    const limit = this.leanLimit(joints);
    if (Math.abs(root.lean) > limit) {
      this.topple(stack);
      return;
    }
    const settle = 1 - Math.exp(-26 * seconds);
    for (let i = 1; i < stack.length; i++) {
      const lower = stack[i - 1]!;
      const upper = stack[i]!;
      const angle = root.lean * (0.35 + (0.65 * i) / joints);
      const gap = (lower.r + upper.r) * JOINT;
      const x = lower.x + upper.offset + Math.sin(angle) * gap;
      const y = lower.y - Math.cos(angle) * gap;
      upper.x += (x - upper.x) * settle;
      upper.y += (y - upper.y) * settle;
      upper.angle *= 1 - settle;
      upper.vx = lower.vx;
      upper.vy = 0;
    }
    root.angle = Math.atan2(Math.sin(root.angle), Math.cos(root.angle));
    root.angle *= Math.exp(-6 * seconds);
  }

  private topple(stack: Ball[]) {
    const root = stack[0]!;
    const side = Math.sign(root.lean) || 1;
    root.lean = 0;
    root.leanSpeed = 0;
    for (let i = stack.length - 1; i >= 1; i--) {
      const ball = stack[i]!;
      ball.fragile = true;
      this.detach(ball);
      ball.loose = LOOSE_SECONDS + 0.1 * i;
      ball.vx = side * (70 + 38 * i) * random(0.8, 1.2);
      ball.vy = -random(10, 60);
      this.addPowder(ball.x, ball.y + ball.r * 0.8, side * 30, -20, 40);
      this.addPowder(ball.x, ball.y + ball.r * 0.8, side * 30, -20, 40);
    }
  }

  private stepHeld(ball: Ball, seconds: number) {
    if (!this.pointer) return;
    const follow = 1 - Math.exp(-28 * seconds);
    const x = clamp(this.pointer.x + this.grabX, ball.r, this.width - ball.r);
    const y = clamp(this.pointer.y + this.grabY, ball.r, this.height - ball.r);
    const oldX = ball.x;
    ball.y += (y - ball.y) * follow;
    const nextX = ball.x + (x - ball.x) * follow;
    const ground = this.surfaces.find((surface) => surface.ground);
    if (ground) {
      ball.y = Math.min(ball.y, this.restingY(ground, nextX, ball.r));
    }
    if (ball.above) ball.x = nextX;
    else this.moveBall(ball, nextX);
    ball.vx = (ball.x - oldX) / seconds;
    ball.vy = 0;
  }

  private stepFree(ball: Ball, seconds: number) {
    const oldBottom = ball.y + ball.r;
    ball.vy += GRAVITY * seconds;
    const [windX] = this.options.windAt(ball.x, ball.y);
    ball.vx += (windX * 0.25 * seconds) / Math.max(1, ball.r / 6);
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 380) this.trail(ball, speed, seconds);
    if (speed > 200 && this.options.hitObstacle?.(ball, speed)) {
      if (speed > BURST_SPEED * 0.75) {
        if (ball.above) this.throwApart(ball);
        this.burst(ball);
        return;
      }
      ball.vx *= -0.35;
    }
    const nextX = ball.x + ball.vx * seconds;
    if (nextX < ball.r || nextX > this.width - ball.r) {
      if ((ball.fragile || Math.abs(ball.vx) > BURST_SPEED) && !ball.above) {
        this.burst(ball);
        return;
      }
      ball.vx *= -0.35;
    }
    this.moveBall(ball, clamp(nextX, ball.r, this.width - ball.r));
    ball.y += ball.vy * seconds;
    ball.support = null;
    let landing: SnowSurface | null = null;
    for (const surface of this.surfaces) {
      if (ball.x < surface.left || ball.x > surface.right) continue;
      const rest = this.restingY(surface, ball.x, ball.r);
      if (ball.y < rest || ball.vy < 0) continue;
      if (!surface.ground && oldBottom > rest + ball.r + 4 + ball.r * 0.4)
        continue;
      if (!landing || surface.y < landing.y) landing = surface;
    }
    if (landing) this.land(ball, landing, seconds);
  }

  private trail(ball: Ball, speed: number, seconds: number) {
    this.options.wind.push(
      ball.x - ball.vx * seconds,
      ball.y - ball.vy * seconds,
      ball.x,
      ball.y,
      ball.vx * 0.9,
      ball.vy * 0.9
    );
    if (Math.random() < speed * seconds * 0.06) {
      this.addPowder(
        ball.x - (ball.vx / speed) * ball.r,
        ball.y - (ball.vy / speed) * ball.r,
        ball.vx * 0.25,
        ball.vy * 0.25,
        22
      );
    }
  }

  private land(ball: Ball, surface: SnowSurface, seconds: number) {
    const rest = this.restingY(surface, ball.x, ball.r);
    const impact = ball.vy;
    const limit = ball.fragile ? CRUMBLE_IMPACT : BURST_SPEED + 260;
    if (impact > limit && !ball.above) {
      this.burst(ball);
      return;
    }
    if (impact > 130) {
      for (let i = 0; i < Math.min(12, impact / 40); i++) {
        this.addPowder(
          ball.x + random(-ball.r, ball.r),
          rest + ball.r,
          0,
          -impact * 0.16,
          50
        );
      }
      if (ball.above) ball.leanSpeed += random(-1, 1) * (impact / 250);
    }
    ball.y = rest;
    ball.support = surface.id;
    ball.vy = impact > 170 && !ball.crumb ? -impact * 0.16 : 0;
    const slope =
      this.restingY(surface, ball.x + ball.r * 0.5, ball.r) -
      this.restingY(surface, ball.x - ball.r * 0.5, ball.r);
    if (Math.abs(slope) > ball.r * 0.25) {
      ball.vx += (slope / ball.r) * 90 * seconds;
    }
    ball.vx *= Math.exp((ball.above ? -14 : ball.crumb ? -9 : -3.4) * seconds);
    if (Math.abs(ball.vx) < 3) ball.vx = 0;
  }

  private collideBalls() {
    for (const a of [...this.balls]) {
      for (const b of [...this.balls]) {
        if (a === b || !this.balls.includes(a) || !this.balls.includes(b))
          continue;
        if (a.into || b.into) continue;
        if (a.crumb || b.crumb || a.sunk > 0 || b.sunk > 0) continue;
        if (this.balls.indexOf(a) > this.balls.indexOf(b)) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const touching = a.r + b.r;
        if (Math.abs(dx) > touching || Math.abs(dy) > touching) continue;
        const rootA = this.rootOf(a);
        const rootB = this.rootOf(b);
        if (rootA === rootB) continue;
        if (rootA === this.held || rootB === this.held) {
          this.swing(rootA === this.held ? b : a, dx, dy);
          continue;
        }
        const distance = Math.hypot(dx, dy) || 0.01;
        const overlap = touching - distance;
        if (overlap <= 0) continue;
        const tiny = a.r < b.r ? a : b;
        if (this.isTiny(tiny)) {
          this.merge(tiny, tiny === a ? b : a);
          continue;
        }
        const top = a.y < b.y ? a : b;
        const bottom = top === a ? b : a;
        if (this.canStack(top, bottom)) {
          this.stack(top, bottom);
          continue;
        }
        if (this.canMerge(top, bottom)) {
          this.merge(top, bottom);
          continue;
        }
        const speed = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        if (a.loose > 0 && b.loose > 0) continue;
        const thrown = Math.hypot(a.vx, a.vy) > Math.hypot(b.vx, b.vy) ? a : b;
        const target = thrown === a ? b : a;
        if (speed > KNOCK_SPEED && !thrown.above && thrown.loose <= 0) {
          this.knock(thrown, target);
          continue;
        }
        this.separate(a, b, dx / distance, dy / distance, overlap);
      }
    }
  }

  private swing(target: Ball, dx: number, dy: number) {
    const { held, pointer } = this;
    if (!held || !pointer || target.loose > 0) return;
    if (Math.hypot(dx, dy) > held.r + target.r) return;
    const speed = Math.hypot(pointer.vx, pointer.vy);
    if (speed < SWING_SPEED) return;
    this.scatter(target, pointer.vx * 0.55, pointer.vy * 0.55 - 60);
    this.addPowder(target.x, target.y, pointer.vx * 0.2, -30, 60);
    this.options.wind.shock(target.x, target.y, 160);
  }

  private scatter(target: Ball, vx: number, vy: number) {
    const root = this.rootOf(target);
    const stack = this.stackOf(target);
    const wasStacked = root !== target || stack.length > 1;
    for (let i = stack.length - 1; i >= 0; i--) {
      const ball = stack[i]!;
      ball.fragile = wasStacked;
      this.detach(ball);
      const share = clamp(1 - i * 0.16, 0.35, 1) * clamp(18 / ball.r, 0.6, 1.3);
      ball.vx = vx * share + random(-70, 70);
      ball.vy = vy * share - random(20, 120);
      ball.loose = LOOSE_SECONDS;
      ball.support = null;
    }
    if (root !== target) root.leanSpeed += clamp(vx * 0.006, -4, 4);
  }

  private knock(thrown: Ball, target: Ball) {
    const { vx, vy } = thrown;
    const power = clamp(thrown.r / target.r, 0.3, 1.2) * 0.6;
    if (target.below || Math.hypot(vx, vy) > SWING_SPEED) {
      this.scatter(target, vx * power, vy * power * 0.6 - 50);
    } else {
      this.rootOf(target).leanSpeed += clamp(vx * 0.008, -5, 5);
      target.vx += vx * power;
    }
    this.burst(thrown);
  }

  private separate(
    a: Ball,
    b: Ball,
    normalX: number,
    normalY: number,
    overlap: number
  ) {
    const rootA = this.rootOf(a);
    const rootB = this.rootOf(b);
    const weight = (ball: Ball) =>
      1 / this.stackOf(ball).reduce((sum, part) => sum + part.r * part.r, 0);
    const lightA = weight(rootA);
    const lightB = weight(rootB);
    const steep = Math.abs(normalY) > 0.5;
    const restsOnB = steep && normalY > 0 && rootB.support !== null;
    const restsOnA = steep && normalY < 0 && rootA.support !== null;
    const shareA = restsOnB ? 1 : restsOnA ? 0 : lightA / (lightA + lightB);
    if (restsOnB) rootA.vx -= (Math.sign(normalX) || 1) * ROLL_OFF;
    if (restsOnA) rootB.vx += (Math.sign(normalX) || 1) * ROLL_OFF;
    const shareB = 1 - shareA;
    for (const part of this.stackOf(rootA))
      part.x -= normalX * overlap * shareA;
    for (const part of this.stackOf(rootB))
      part.x += normalX * overlap * shareB;
    if (!a.below) a.y -= normalY * overlap * shareA;
    if (!b.below) b.y += normalY * overlap * shareB;
    const grip = GRIP * clamp(1 - (normalX / SLIP_TILT) ** 2, 0, 1);
    const slide =
      a.fragile || b.fragile
        ? 0
        : (b.vx - a.vx) * -normalY + (b.vy - a.vy) * normalX;
    rootA.vx += slide * -normalY * grip * shareA;
    rootB.vx -= slide * -normalY * grip * shareB;
    if (steep) {
      if (!a.below) a.vy += slide * normalX * grip * shareA;
      if (!b.below) b.vy -= slide * normalX * grip * shareB;
    }
    const approach = (b.vx - a.vx) * normalX + (b.vy - a.vy) * normalY;
    if (approach >= 0) return;
    const push = -approach;
    rootA.vx -= normalX * push * shareA;
    rootB.vx += normalX * push * shareB;
    if (!a.below) a.vy -= normalY * push * shareA;
    if (!b.below) b.vy += normalY * push * shareB;
  }

  placeSnowman(x: number, sizes: number[]) {
    const ground = this.surfaces.find((surface) => surface.ground);
    if (!ground) return;
    let below: Ball | null = null;
    for (const r of sizes) {
      const y: number = below
        ? below.y - (below.r + r) * JOINT
        : this.restingY(ground, x, r);
      const ball: Ball = this.makeBall(x, y, r);
      if (!below) {
        ball.look = createLook();
      }
      ball.below = below;
      ball.headAge = 5;
      if (below) below.above = ball;
      this.balls.push(ball);
      below = ball;
    }
  }

  drawBalls(context: CanvasRenderingContext2D, accent: string) {
    for (const ball of this.balls) {
      if (ball.below || ball === this.held) continue;
      this.drawStack(context, ball, accent);
    }
    if (this.held) this.drawStack(context, this.held, accent);
  }

  drawPowder(context: CanvasRenderingContext2D) {
    context.fillStyle = snowColor(BRIGHT);
    for (const grain of this.powder) {
      context.globalAlpha = clamp(grain.life * 2, 0, 0.9);
      context.beginPath();
      context.arc(grain.x, grain.y, grain.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  private drawStack(
    context: CanvasRenderingContext2D,
    root: Ball,
    accent: string
  ) {
    const stack = this.stackOf(root);
    const head = stack.at(-1)!;
    const chest = stack.at(-2);
    const { look } = root;
    if (!chest || !look) {
      this.drawBall(context, root);
      return;
    }
    drawArms(context, look, chest, head.headAge);
    stack.forEach((part, i) => {
      this.drawBall(context, part);
      const upper = stack[i + 1];
      if (upper) this.drawSeam(context, part, upper);
    });
    for (const part of stack) {
      if (part === head || (part === root && part !== chest)) continue;
      drawButtons(context, part, head.headAge);
    }
    const tilt = Math.atan2(head.x - chest.x, chest.y - head.y);
    drawScarf(context, look, head, chest, accent, head.headAge);
    drawFace(context, look, head, tilt, head.headAge);
  }

  private drawSeam(
    context: CanvasRenderingContext2D,
    lower: Ball,
    upper: Ball
  ) {
    context.save();
    context.beginPath();
    context.arc(lower.x, lower.y, lower.r, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = snowColor([120, 142, 184], 0.38, 0.16);
    context.beginPath();
    context.arc(
      upper.x + upper.r * 0.05,
      upper.y + upper.r * 0.1,
      upper.r,
      0,
      Math.PI * 2
    );
    context.fill();
    context.restore();
  }

  private drawBall(context: CanvasRenderingContext2D, ball: Ball) {
    const draw = ball.crumb ? drawStippledLump : drawStippledBall;
    if (ball.sunk <= 0) {
      draw(context, ball.x, ball.y, ball.r, ball.angle, ball.grainX);
      return;
    }
    const part = ease(Math.min(1, ball.sunk));
    context.save();
    context.translate(ball.x, ball.y + ball.r);
    context.scale(1 + part * 0.7, 1 - part);
    draw(context, 0, -ball.r, ball.r, ball.angle, ball.grainX);
    context.restore();
  }

  private leanLimit(joints: number): number {
    return 0.66 / Math.sqrt(joints);
  }
}
