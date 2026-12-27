import {
  pageWind,
  pageWindAt,
  startPageWind,
  stopPageWind,
} from "./page-wind.js";
import { SnowBalls, type SnowSurface } from "./snow-balls.js";

const PAGE_LAYER = "15";
const MAX_RADIUS = 54;
const MIN_RADIUS = 16;
const MAX_BALLS = 40;
const MELT_SECONDS = 25;
const ACCENT_MS = 1000;
const COVERING_UI =
  ".base-window, .dmenu, .smpp-popup, #quickSettings, .smpp-tray, .smpp-updates-splash, .smpp-widget-dragging";
const user = {};

let balls: SnowBalls | null = null;
let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let grip: HTMLDivElement | null = null;
let surfaces: SnowSurface[] = [];
let holding = false;
let drawn = false;
let accent = "";
let accentTime = -Infinity;
let time = 0;

export function beginSnowSurfaces() {
  surfaces = [];
}

export function addSnowSurface(surface: SnowSurface) {
  surfaces.push(surface);
}

function resize() {
  if (!canvas || !context || !balls) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  balls.setSize(window.innerWidth, window.innerHeight, MAX_RADIUS);
}

function isCovered(event: PointerEvent): boolean {
  return (
    document.querySelector(".smpp-widget-edit-mode") !== null ||
    (event.target instanceof Element &&
      event.target.closest(COVERING_UI) !== null)
  );
}

function placeGrip() {
  if (!grip || !balls) return;
  const ball = balls.grippable;
  grip.hidden = !ball;
  grip.classList.toggle("smpp-snow-grip-holding", holding);
  if (!ball) return;
  const size = Math.max(ball.r, 9) * 2;
  Object.assign(grip.style, {
    width: `${size}px`,
    height: `${size}px`,
    transform: `translate(${ball.x - size / 2}px, ${ball.y - size / 2}px)`,
  });
}

function onPointerMove(event: PointerEvent) {
  if (!balls) return;
  if (holding && event.buttons === 0) onRelease();
  if (!holding && (isCovered(event) || event.buttons !== 0)) {
    balls.leavePointer();
  } else {
    balls.movePointer(event.clientX, event.clientY, performance.now());
  }
  placeGrip();
}

function onPointerLeave() {
  balls?.leavePointer();
  placeGrip();
}

function onGrab(event: PointerEvent) {
  if (!balls || !grip || event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  balls.movePointer(event.clientX, event.clientY, performance.now());
  holding = balls.grab(event.clientX, event.clientY);
  if (holding) grip.setPointerCapture(event.pointerId);
  placeGrip();
}

function onRelease() {
  if (!holding) return;
  holding = false;
  balls?.release(performance.now());
  placeGrip();
}

export function startSnowPlay() {
  if (balls) return;
  canvas = document.createElement("canvas");
  canvas.className = "smpp-snow-balls";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.zIndex = PAGE_LAYER;
  context = canvas.getContext("2d");
  grip = document.createElement("div");
  grip.className = "smpp-snow-grip";
  grip.setAttribute("aria-hidden", "true");
  grip.style.zIndex = PAGE_LAYER;
  grip.hidden = true;
  grip.addEventListener("pointerdown", onGrab);
  document.documentElement.append(canvas, grip);
  balls = new SnowBalls({
    windAt: (x, y) => pageWindAt(x, y, time),
    wind: pageWind,
    maxBalls: MAX_BALLS,
    rollStart: 46,
    growth: 1.8,
    minRadius: MIN_RADIUS,
  });
  resize();
  startPageWind(user);
  window.addEventListener("resize", resize);
  window.addEventListener("pointerup", onRelease, true);
  window.addEventListener("pointercancel", onRelease, true);
  window.addEventListener("pointermove", onPointerMove, {
    capture: true,
    passive: true,
  });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
}

export function stepSnowPlay(
  now: number,
  seconds: number,
  melting: boolean
): boolean {
  if (!balls || !canvas || !context) return false;
  time = now;
  if (melting) balls.melt(seconds / MELT_SECONDS);
  balls.setSurfaces(surfaces);
  balls.step(seconds);
  placeGrip();
  if (now - accentTime > ACCENT_MS) {
    accentTime = now;
    accent = getComputedStyle(document.documentElement)
      .getPropertyValue("--color-accent")
      .trim();
  }
  if (!balls.isEmpty || drawn) {
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    balls.drawBalls(context, accent);
    balls.drawPowder(context);
    drawn = !balls.isEmpty;
  }
  return balls.count > 0;
}

export function stopSnowPlay() {
  if (!balls) return;
  stopPageWind(user);
  window.removeEventListener("resize", resize);
  window.removeEventListener("pointerup", onRelease, true);
  window.removeEventListener("pointercancel", onRelease, true);
  window.removeEventListener("pointermove", onPointerMove, { capture: true });
  document.documentElement.removeEventListener("pointerleave", onPointerLeave);
  canvas?.remove();
  grip?.remove();
  balls = null;
  canvas = null;
  context = null;
  grip = null;
  surfaces = [];
  holding = false;
  drawn = false;
}
