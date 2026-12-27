import {
  clamp,
  random,
} from "../../main-features/appearance/snow/snow-balls.js";
import {
  litSnow,
  shadeStippledSide,
} from "../../main-features/appearance/snow/snow-stipple.js";

const TIERS = 4;
const STIFFNESS = 58;
const DAMPING = 2.1;
const BOUGH_STIFFNESS = 190;
const BOUGH_DAMPING = 7;
const SNOW_SECONDS = 38;
const MAX_CLUMPS = 90;

export type TreeColors = {
  light: string;
  dark: string;
  trunk: string;
};

type Bough = {
  tier: number;
  place: number;
  load: number;
  bend: number;
  speed: number;
  grip: number;
  wait: number;
};

type Clump = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  tier: number;
};

type World = {
  windAt: (x: number, y: number) => [number, number];
  powder: (
    x: number,
    y: number,
    vx: number,
    vy: number,
    spread: number,
    life?: number
  ) => void;
  groundAt: (x: number) => number;
  drop: (x: number, area: number) => void;
  hitsBall: (x: number, y: number) => boolean;
};

export class PineTree {
  private x = 0;
  private base = 0;
  private height = 0;
  private boughs: Bough[] = [];
  private clumps: Clump[] = [];
  private lean = 0;
  private speed = 0;
  private pull: number | null = null;
  private pullFrom = 0;
  private time = random(0, 10);

  constructor(private readonly world: World) {
    for (let tier = 0; tier < TIERS; tier++) {
      const count = [6, 5, 4, 3][tier] ?? 3;
      for (let i = 0; i < count; i++) {
        this.boughs.push({
          tier,
          place: (i / (count - 1)) * 2 - 1,
          load: random(0.55, 0.95),
          bend: 0,
          speed: 0,
          grip: random(0.7, 1.35),
          wait: 0,
        });
      }
    }
  }

  get snow(): number {
    return (
      this.boughs.reduce((sum, bough) => sum + bough.load, 0) /
      this.boughs.length
    );
  }

  resize(x: number, base: number, height: number) {
    this.x = x;
    this.base = base;
    this.height = height;
    this.clumps = [];
    for (const bough of this.boughs) {
      bough.bend = bough.load * height * 0.022;
      bough.speed = 0;
    }
  }

  private halfWidth(tier: number): number {
    return this.height * (0.335 - 0.064 * tier);
  }

  private rimY(tier: number): number {
    return this.base - this.height * (0.15 + 0.195 * tier);
  }

  private apexY(tier: number): number {
    return this.rimY(tier) - this.height * (0.33 - 0.022 * tier);
  }

  private sway(x: number, y: number): [number, number] {
    const up = Math.max(0, this.base - y) / this.height;
    const shift = Math.sin(this.lean) * this.height * up * (0.35 + 0.65 * up);
    return [this.x + x + shift, y + Math.abs(shift) * this.lean * 0.3];
  }

  private tip(bough: Bough): [number, number] {
    const x = bough.place * this.halfWidth(bough.tier);
    const y =
      this.rimY(bough.tier) -
      this.height * 0.035 * bough.place * bough.place +
      this.height * 0.022 +
      bough.bend;
    return this.sway(x, y);
  }

  contains(x: number, y: number): boolean {
    const [localX] = this.sway(0, y);
    const up = (this.base - y) / this.height;
    if (up < 0 || up > 1.02) return false;
    if (up < 0.13) return Math.abs(x - localX) < this.height * 0.05;
    return Math.abs(x - localX) < this.height * 0.34 * (1.05 - up);
  }

  hitBy(x: number, y: number, vx: number, vy: number, size: number): boolean {
    const [localX] = this.sway(0, y);
    const up = (this.base - y) / this.height;
    if (up < -0.05 || up > 1) return false;
    const reach = Math.max(size * 0.5, this.height * 0.13 * (1.05 - up));
    if (Math.abs(x - localX) > reach || (localX - x) * vx < 0) return false;
    const force = clamp((Math.abs(vx) / 700) * (size / 14), 0.25, 1.35);
    this.speed += Math.sign(vx) * force * (0.55 + 0.6 * up);
    this.jolt(x, y, size * 3 + 20, 60 * force + Math.abs(vy) * 0.04);
    return true;
  }

  shock(x: number, y: number, force: number) {
    const distance = Math.hypot(x - this.x, y - (this.base - this.height / 2));
    const part = clamp(1 - distance / (this.height * 1.1), 0, 1);
    this.speed += (Math.sign(this.x - x) || 1) * part * force * 0.0016;
    this.jolt(x, y, 60, force * 0.1);
  }

  brush(x: number, y: number, vx: number, vy: number) {
    if (!this.contains(x, y)) return;
    const pace = Math.hypot(vx, vy);
    if (pace > 260) this.speed += clamp(vx * 0.00022, -0.35, 0.35);
    this.jolt(x, y, 24, clamp(pace * 0.045, 0, 60));
  }

  tap(x: number) {
    this.speed += x < this.x ? 1.05 : -1.05;
  }

  startPull(x: number) {
    this.pullFrom = x;
    this.pull = 0;
  }

  movePull(x: number) {
    if (this.pull === null) return;
    this.pull = clamp((x - this.pullFrom) / this.height, -0.24, 0.24);
  }

  endPull(x: number) {
    if (this.pull === null) return;
    const wasTap = Math.abs(x - this.pullFrom) < 4;
    this.pull = null;
    if (wasTap) this.tap(x);
  }

  get pulled() {
    return this.pull !== null;
  }

  catchFlake(x: number, y: number, size: number): boolean {
    for (const bough of this.boughs) {
      if (bough.load >= 1) continue;
      const [tipX, tipY] = this.tip(bough);
      const reach = this.halfWidth(bough.tier) / 4;
      if (Math.abs(x - tipX) > reach || Math.abs(y - tipY + 3) > 3) continue;
      if (Math.random() > 0.3) continue;
      bough.load = Math.min(1, bough.load + size * 0.02);
      return true;
    }
    return false;
  }

  private jolt(x: number, y: number, reach: number, force: number) {
    if (force <= 0) return;
    for (const bough of this.boughs) {
      const [tipX, tipY] = this.tip(bough);
      const part = 1 - Math.hypot(tipX - x, tipY - y) / reach;
      if (part > 0) bough.speed += part * force;
    }
  }

  step(seconds: number) {
    this.time += seconds;
    const [windX] = this.world.windAt(this.x, this.base - this.height * 0.65);
    const breeze = Math.sin(this.time * 0.9) * 0.05;
    let push = windX * 0.011 + breeze - STIFFNESS * this.lean;
    let damping = DAMPING;
    if (this.pull !== null) {
      push = (this.pull - this.lean) * 420;
      damping = 24;
    }
    const jerk = push - damping * this.speed;
    this.speed += jerk * seconds;
    this.lean = clamp(this.lean + this.speed * seconds, -0.34, 0.34);

    for (const bough of this.boughs) {
      bough.load = Math.min(1, bough.load + seconds / SNOW_SECONDS);
      bough.wait = Math.max(0, bough.wait - seconds);
      const rest = bough.load * this.height * 0.022;
      const swing = jerk * Math.sign(bough.place) * 2.4;
      bough.speed +=
        ((rest - bough.bend) * BOUGH_STIFFNESS +
          swing -
          bough.speed * BOUGH_DAMPING) *
        seconds;
      bough.bend = clamp(
        bough.bend + bough.speed * seconds,
        -this.height * 0.05,
        this.height * 0.07
      );
      const up = (bough.tier + 1) / TIERS;
      const stress =
        Math.abs(this.speed) * (0.45 + 0.75 * up) + Math.abs(bough.speed) / 75;
      const hold = 0.42 * bough.grip * (1.45 - 0.6 * bough.load);
      if (
        bough.load > 0.14 &&
        bough.wait <= 0 &&
        stress > hold &&
        Math.random() < 11 * (stress - hold + 0.25) * seconds
      ) {
        this.release(bough);
      }
    }
    this.stepClumps(seconds);
  }

  private release(bough: Bough) {
    const part = random(0.6, 1);
    const amount = bough.load * part;
    bough.load -= amount;
    bough.wait = random(0.05, 0.25);
    bough.speed -= this.height * 0.5 * amount;
    const [x, y] = this.tip(bough);
    const width = this.halfWidth(bough.tier) / 4;
    const count = Math.round(2 + amount * 4);
    for (let i = 0; i < count && this.clumps.length < MAX_CLUMPS; i++) {
      this.clumps.push({
        x: x + random(-width, width),
        y: y - random(0, 3),
        vx: this.speed * this.height * 0.12 + random(-9, 9),
        vy: random(0, 26),
        r: this.height * random(0.008, 0.019) * (0.6 + amount * 0.7),
        tier: bough.tier,
      });
    }
    for (let i = 0; i < 5 + amount * 7; i++) {
      this.world.powder(
        x + random(-width, width),
        y - 2,
        this.speed * 25,
        4,
        16,
        random(0.9, 2.4)
      );
    }
  }

  private stepClumps(seconds: number) {
    this.clumps = this.clumps.filter((clump) => {
      const [windX] = this.world.windAt(clump.x, clump.y);
      clump.vy += 640 * seconds;
      clump.vy *= Math.exp(-0.7 * seconds);
      clump.vx += (windX * 0.3 - clump.vx) * 1.2 * seconds;
      clump.x += clump.vx * seconds;
      clump.y += clump.vy * seconds;
      if (Math.random() < 16 * seconds) {
        this.world.powder(
          clump.x,
          clump.y - clump.r,
          clump.vx * 0.4,
          clump.vy * 0.15,
          9,
          random(0.6, 1.5)
        );
      }
      for (const bough of this.boughs) {
        if (bough.tier >= clump.tier) continue;
        const [x, y] = this.tip(bough);
        if (clump.y < y - 2 || clump.y > y + clump.vy * seconds + 3) continue;
        if (Math.abs(clump.x - x) > this.halfWidth(bough.tier) / 5) continue;
        clump.tier = bough.tier;
        bough.speed += clump.r * 9;
        clump.vy *= 0.45;
        clump.vx += random(-22, 22);
        clump.r *= 0.88;
        if (
          bough.wait <= 0 &&
          bough.load > 0.2 &&
          Math.random() < 0.42 * bough.load
        ) {
          this.release(bough);
        }
        break;
      }
      if (this.world.hitsBall(clump.x, clump.y)) {
        for (let i = 0; i < 4; i++)
          this.world.powder(clump.x, clump.y, 0, -20, 34);
        return false;
      }
      if (clump.y < this.world.groundAt(clump.x)) return clump.r > 0.6;
      this.world.drop(clump.x, Math.PI * clump.r * clump.r * 0.6);
      for (let i = 0; i < 3; i++)
        this.world.powder(clump.x, clump.y - 1, 0, -clump.vy * 0.12, 26);
      return false;
    });
  }

  draw(context: CanvasRenderingContext2D, colors: TreeColors) {
    const { height } = this;
    const [topX, topY] = this.sway(0, this.base - height * 0.5);
    const floor = this.base + height * 0.15;
    context.fillStyle = colors.trunk;
    context.beginPath();
    context.moveTo(this.x - height * 0.046, floor);
    context.lineTo(this.x - height * 0.042, this.base);
    context.lineTo(topX - height * 0.012, topY);
    context.lineTo(topX + height * 0.012, topY);
    context.lineTo(this.x + height * 0.042, this.base);
    context.lineTo(this.x + height * 0.046, floor);
    context.closePath();
    context.fill();
    for (let tier = 0; tier < TIERS; tier++)
      this.drawTier(context, tier, colors);
    this.drawClumps(context);
  }

  private tierPath(tier: number, tips: [number, number][]): Path2D {
    const { height } = this;
    const [apexX, apexY] = this.sway(0, this.apexY(tier));
    const first = tips[0]!;
    const last = tips.at(-1)!;
    const path = new Path2D();
    path.moveTo(apexX, apexY);
    path.quadraticCurveTo(
      apexX + (first[0] - apexX) * 0.42,
      apexY + (first[1] - apexY) * 0.62,
      first[0],
      first[1]
    );
    for (let i = 1; i < tips.length; i++) {
      const a = tips[i - 1]!;
      const b = tips[i]!;
      const middle = (a[0] + b[0]) / 2;
      const notch = (a[1] + b[1]) / 2 - height * 0.034;
      path.quadraticCurveTo(a[0] + (middle - a[0]) * 0.35, a[1], middle, notch);
      path.quadraticCurveTo(b[0] - (b[0] - middle) * 0.35, b[1], b[0], b[1]);
    }
    path.quadraticCurveTo(
      apexX + (last[0] - apexX) * 0.42,
      apexY + (last[1] - apexY) * 0.62,
      apexX,
      apexY
    );
    path.closePath();
    return path;
  }

  private drawTier(
    context: CanvasRenderingContext2D,
    tier: number,
    colors: TreeColors
  ) {
    const { height } = this;
    const boughs = this.boughs.filter((bough) => bough.tier === tier);
    const tips = boughs.map((bough) => this.tip(bough));
    const path = this.tierPath(tier, tips);
    const [apexX, apexY] = this.sway(0, this.apexY(tier));
    const [centerX, rimY] = this.sway(0, this.rimY(tier));
    const half = this.halfWidth(tier);

    context.fillStyle = colors.light;
    context.fill(path);
    context.save();
    context.clip(path);
    context.fillStyle = colors.dark;
    context.beginPath();
    context.moveTo(apexX + height * 0.01, apexY);
    context.quadraticCurveTo(
      centerX + half * 0.05,
      rimY - height * 0.08,
      centerX + half * 0.34,
      rimY + height * 0.08
    );
    context.lineTo(centerX + half * 1.4, rimY + height * 0.08);
    context.lineTo(centerX + half * 1.2, apexY);
    context.closePath();
    context.fill();
    context.restore();
    this.drawTierSnow(context, boughs, tips, half, path);
    if (tier === TIERS - 1) this.drawTop(context, boughs, path, apexX, apexY);
  }

  private drawTierSnow(
    context: CanvasRenderingContext2D,
    boughs: Bough[],
    tips: [number, number][],
    half: number,
    path: Path2D
  ) {
    const { height } = this;
    const loads = boughs.map((bough) => clamp(bough.load, 0, 1));
    if (loads.every((load) => load <= 0)) return;
    const fringe = height * 0.017;
    const crest = tips.map(([x, y], i): [number, number] => {
      const load = loads[i]!;
      const cover = height * 0.074 * load ** 0.7;
      return [x, y - fringe - cover];
    });
    const first = crest[0]!;
    const last = crest.at(-1)!;
    const bottom = Math.max(...tips.map(([, y]) => y)) + height * 0.05;
    const snow = new Path2D();
    snow.moveTo(first[0] - half * 0.2, bottom);
    snow.lineTo(first[0] - half * 0.2, first[1]);
    snow.lineTo(first[0], first[1]);
    for (let i = 1; i < crest.length; i++) {
      const a = crest[i - 1]!;
      const b = crest[i]!;
      const load = Math.min(loads[i - 1]!, loads[i]!);
      const middle = (a[0] + b[0]) / 2;
      const dip =
        (tips[i - 1]![1] + tips[i]![1]) / 2 -
        fringe -
        height * (0.022 + 0.04 * load);
      const reach = (b[0] - a[0]) * 0.26;
      snow.bezierCurveTo(a[0] + reach, a[1], middle - reach, dip, middle, dip);
      snow.bezierCurveTo(middle + reach, dip, b[0] - reach, b[1], b[0], b[1]);
    }
    snow.lineTo(last[0] + half * 0.2, last[1]);
    snow.lineTo(last[0] + half * 0.2, bottom);
    snow.closePath();
    context.save();
    context.clip(path);
    context.translate(0, -fringe);
    context.clip(path);
    context.translate(0, fringe);
    context.fillStyle = litSnow();
    context.fill(snow);
    context.clip(snow);
    const [center, rim] = this.sway(0, this.rimY(boughs[0]!.tier));
    shadeStippledSide(
      context,
      center - half * 0.35,
      center + half * 0.95,
      rim - height * 0.16,
      rim + height * 0.12
    );
    context.restore();
  }

  private drawTop(
    context: CanvasRenderingContext2D,
    boughs: Bough[],
    path: Path2D,
    x: number,
    y: number
  ) {
    const load =
      boughs.reduce((sum, bough) => sum + bough.load, 0) / boughs.length;
    if (load <= 0) return;
    const size = this.height * 0.1 * load ** 0.75;
    const puff = Math.min(1, load * 2.5);
    const wide = this.height * 0.08;
    context.save();
    context.beginPath();
    context.moveTo(x - wide, y - wide);
    context.lineTo(x + wide, y - wide);
    context.lineTo(x + wide, y + size * 0.8);
    context.quadraticCurveTo(x + size * 0.18, y + size * 1.15, x, y + size);
    context.quadraticCurveTo(
      x - size * 0.2,
      y + size * 0.75,
      x - wide,
      y + size
    );
    context.closePath();
    context.clip();
    context.fillStyle = context.strokeStyle = litSnow();
    context.lineWidth = Math.max(0.01, this.height * 0.014 * puff);
    context.lineJoin = "round";
    context.fill(path);
    context.stroke(path);
    context.restore();
  }

  private drawClumps(context: CanvasRenderingContext2D) {
    context.fillStyle = litSnow();
    for (const { x, y, r, vy } of this.clumps) {
      context.beginPath();
      context.ellipse(
        x,
        y,
        r * 0.95,
        r * (1 + clamp(vy / 900, 0, 0.35)),
        0,
        0,
        Math.PI * 2
      );
      context.fill();
    }
  }
}
