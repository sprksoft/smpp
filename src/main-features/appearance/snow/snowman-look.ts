import { colord } from "colord";

const PATTERNS = ["stripes", "dots", "plaid", "ends", "plain"] as const;
const HUE_STEPS = [0, 0, 20, -20, 38, -38];
const COAL = "#2a2d36";
const TWIG = "#6f5140";
const CARROT = "#e8893f";

type Pattern = (typeof PATTERNS)[number];
type Point = { x: number; y: number };
type Circle = { x: number; y: number; r: number };

export type SnowmanLook = {
  pattern: Pattern;
  hue: number;
  light: boolean;
  side: 1 | -1;
  clock: number;
  look: number;
  arms: number;
  tail: number;
  tailSpeed: number;
  lastSpeed: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
const pick = <T>(items: readonly T[]): T =>
  items[Math.floor(Math.random() * items.length)] ?? items[0]!;

let lastPattern: Pattern | null = null;

export function createLook(): SnowmanLook {
  const pattern = pick(PATTERNS.filter((name) => name !== lastPattern));
  lastPattern = pattern;
  return {
    pattern,
    hue: pick(HUE_STEPS),
    light: Math.random() < 0.5,
    side: Math.random() < 0.5 ? 1 : -1,
    clock: Math.random() * 10,
    look: 0,
    arms: 0,
    tail: 0,
    tailSpeed: 0,
    lastSpeed: 0,
  };
}

export function animateLook(
  look: SnowmanLook,
  head: Circle,
  body: { lean: number; wind: number; speed: number; pointer: Point | null },
  seconds: number
) {
  look.clock += seconds;
  const ease = 1 - Math.exp(-5 * seconds);
  const aim = body.pointer
    ? clamp((body.pointer.x - head.x) / 200, -1, 1)
    : look.side * 0.6;
  look.look += (aim - look.look) * ease;
  look.arms += (body.lean * 1.4 - look.arms) * (1 - Math.exp(-14 * seconds));
  const jolt = clamp((body.speed - look.lastSpeed) / seconds, -5000, 5000);
  look.lastSpeed = body.speed;
  look.tailSpeed +=
    (body.wind * 0.1 -
      jolt * 0.01 +
      Math.sin(look.clock * 1.2) * 0.4 -
      36 * look.tail -
      4.5 * look.tailSpeed) *
    seconds;
  look.tail = clamp(look.tail + look.tailSpeed * seconds, -1.4, 1.4);
}

function scarfColors(look: SnowmanLook, accent: string): [string, string] {
  const parsed = colord(accent);
  const { h, s, l } = parsed.isValid()
    ? parsed.toHsl()
    : { h: 215, s: 60, l: 60 };
  const hue = (h + look.hue + 360) % 360;
  const saturation = Math.min(s, 68);
  const lightness = clamp(l, 42, 62);
  return [
    colord({ h: hue, s: saturation, l: lightness }).toHex(),
    colord({
      h: hue,
      s: saturation * (look.light ? 0.7 : 1),
      l: look.light ? 88 : lightness - 17,
    }).toHex(),
  ];
}

function drawCloth(
  context: CanvasRenderingContext2D,
  points: Point[],
  width: number,
  [main, second]: [string, string],
  pattern: Pattern
) {
  const last = points.length - 1;
  const at = (i: number, across: number): [number, number] => {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(last, i + 1)]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const point = points[i]!;
    return [
      point.x - ((b.y - a.y) / length) * across * width,
      point.y + ((b.x - a.x) / length) * across * width,
    ];
  };
  const band = (from: number, to: number, low = -0.5, high = 0.5) => {
    context.beginPath();
    context.moveTo(...at(from, low));
    for (let i = from + 1; i <= to; i++) context.lineTo(...at(i, low));
    for (let i = to; i >= from; i--) context.lineTo(...at(i, high));
    context.closePath();
    context.fill();
  };
  context.fillStyle = main;
  context.strokeStyle = main;
  context.lineJoin = "round";
  context.lineWidth = width * 0.22;
  band(0, last, -0.4, 0.4);
  context.stroke();
  context.fillStyle = second;
  if (pattern === "stripes") {
    for (let i = 1; i < last; i += 2) band(i, i + 1);
  } else if (pattern === "ends") {
    if (last > 2) band(last - 2, last - 1);
  } else if (pattern === "dots") {
    for (let i = 1; i < last; i++) {
      context.beginPath();
      context.arc(...at(i, i % 2 ? 0.16 : -0.16), width * 0.12, 0, Math.PI * 2);
      context.fill();
    }
  } else if (pattern === "plaid") {
    context.save();
    context.globalAlpha *= 0.5;
    for (let i = 1; i < last; i += 2) band(i, i + 1);
    band(0, last, -0.14, 0.14);
    context.restore();
  }
}

export function popIn(age: number, delay: number): number {
  const t = clamp((age - delay) / 0.28, 0, 1);
  return 1 - (1 - t) ** 3;
}

function coal(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  context.fillStyle = COAL;
  context.beginPath();
  context.arc(x, y, Math.max(0, size), 0, Math.PI * 2);
  context.fill();
}

export function drawArms(
  context: CanvasRenderingContext2D,
  look: SnowmanLook,
  chest: Circle,
  age: number
) {
  const length = clamp(chest.r, 9, 34) * 0.95 * popIn(age, 0.1);
  if (length <= 0) return;
  context.strokeStyle = TWIG;
  context.lineCap = "round";
  context.lineWidth = clamp(chest.r * 0.08, 1.4, 3);
  for (const side of [-1, 1] as const) {
    const raise = 0.5 + side * look.arms * -0.5;
    const x = chest.x + side * chest.r * 0.82;
    const y = chest.y - chest.r * 0.2;
    const point = (part: number, bend = 0): [number, number] => [
      x + side * Math.cos(raise + bend) * length * part,
      y - Math.sin(raise + bend) * length * part,
    ];
    const [forkX, forkY] = point(0.62);
    context.beginPath();
    context.moveTo(...point(-0.15));
    context.lineTo(...point(1));
    context.moveTo(forkX, forkY);
    context.lineTo(
      forkX + side * Math.cos(raise + 0.8) * length * 0.32,
      forkY - Math.sin(raise + 0.8) * length * 0.32
    );
    context.stroke();
  }
}

export function drawButtons(
  context: CanvasRenderingContext2D,
  part: Circle,
  age: number
) {
  const size = clamp(part.r * 0.075, 1.1, 3.4) * popIn(age, 0.05);
  coal(context, part.x, part.y + part.r * 0.05, size);
  coal(context, part.x, part.y + part.r * 0.42, size);
}

export function drawScarf(
  context: CanvasRenderingContext2D,
  look: SnowmanLook,
  head: Circle,
  chest: Circle,
  accent: string,
  age: number
) {
  const grow = popIn(age, 0.15);
  if (grow <= 0) return;
  const gap = Math.hypot(head.x - chest.x, head.y - chest.y) || 1;
  const up = (gap * gap - head.r * head.r + chest.r * chest.r) / (2 * gap);
  const half = Math.max(
    head.r * 0.55,
    Math.sqrt(Math.max(0, chest.r * chest.r - up * up))
  );
  const colors = scarfColors(look, accent);
  const width = head.r * 0.34 * grow;
  context.save();
  context.translate(
    chest.x + ((head.x - chest.x) * up) / gap,
    chest.y + ((head.y - chest.y) * up) / gap
  );
  context.rotate(Math.atan2(head.x - chest.x, chest.y - head.y));
  const sag = head.r * 0.17;
  const startX = look.side * half * 0.5;
  const tail: Point[] = [];
  let x = startX;
  let y = sag * 0.6;
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    tail.push({ x, y });
    const angle = look.tail * (0.4 + 0.12 * i) + look.side * 0.1;
    x += (Math.sin(angle) * head.r * 0.95 * grow) / steps;
    y += (Math.cos(angle) * head.r * 0.95 * grow) / steps;
  }
  drawCloth(context, tail, width * 0.9, colors, look.pattern);
  const wrap = Array.from({ length: 12 }, (_, i) => {
    const t = (i / 11) * 2 - 1;
    return { x: t * half, y: sag * (1 - t * t) };
  });
  drawCloth(
    context,
    wrap,
    width,
    colors,
    look.pattern === "ends" ? "plain" : look.pattern
  );
  context.restore();
}

export function drawFace(
  context: CanvasRenderingContext2D,
  look: SnowmanLook,
  head: Circle,
  tilt: number,
  age: number
) {
  const { r } = head;
  const grow = popIn(age, 0);
  context.save();
  context.translate(head.x, head.y);
  context.rotate(tilt + look.look * 0.05);
  context.translate(look.look * r * 0.2, 0);
  coal(context, -r * 0.28, -r * 0.24, r * 0.095 * grow);
  coal(context, r * 0.28, -r * 0.24, r * 0.095 * grow);
  for (let i = -2; i <= 2; i++) {
    coal(
      context,
      i * r * 0.17,
      r * (0.44 - Math.abs(i) ** 1.6 * 0.045),
      r * 0.052 * grow
    );
  }
  const tip = look.look * r * 0.58 * grow;
  const drop = r * (0.09 + 0.1 * (1 - Math.abs(look.look)));
  const thick = r * 0.1 * grow;
  context.fillStyle = CARROT;
  context.strokeStyle = CARROT;
  context.lineJoin = "round";
  context.lineWidth = r * 0.05;
  context.beginPath();
  context.arc(0, r * 0.03, thick, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.moveTo(0, r * 0.03 - thick * 0.8);
  context.lineTo(tip, drop);
  context.lineTo(0, r * 0.03 + thick * 0.8);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
}
