import { WindField } from "./wind-field.js";

const wind = new WindField(28, 55);
const users = new Set<object>();
let lastStep = 0;
let last: {
  x: number;
  y: number;
  time: number;
  vx: number;
  vy: number;
} | null = null;

function resize() {
  wind.resize(window.innerWidth, window.innerHeight);
}

function onPointerMove(event: PointerEvent) {
  const { clientX: x, clientY: y } = event;
  const time = performance.now();
  if (!last || time - last.time > 200) {
    last = { x, y, time, vx: 0, vy: 0 };
    return;
  }
  const seconds = Math.max(0.004, (time - last.time) / 1000);
  const vx = last.vx + ((x - last.x) / seconds - last.vx) * 0.4;
  const vy = last.vy + ((y - last.y) / seconds - last.vy) * 0.4;
  wind.push(last.x, last.y, x, y, vx, vy);
  last = { x, y, time, vx, vy };
}

export function startPageWind(user: object) {
  if (users.size === 0) {
    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, {
      capture: true,
      passive: true,
    });
  }
  users.add(user);
}

export function stopPageWind(user: object) {
  if (!users.delete(user) || users.size > 0) return;
  window.removeEventListener("resize", resize);
  window.removeEventListener("pointermove", onPointerMove, { capture: true });
  last = null;
}

export const pageWind = {
  push: wind.push.bind(wind),
  shock: wind.shock.bind(wind),
};

export function pageWindAt(
  x: number,
  y: number,
  now: number
): [number, number] {
  if (now > lastStep) {
    wind.step(Math.min(0.05, (now - lastStep) / 1000));
    lastStep = now;
  }
  return wind.at(x, y);
}
