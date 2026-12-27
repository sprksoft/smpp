import { getExtensionImage } from "../../common/utils.js";
import { widgets, type WidgetBase } from "../../widgets/widgets.js";
import { currentThemeName } from "./themes.js";
import { isSmartschoolLook } from "./style-mode.js";
import type { Settings } from "../settings/main-settings.js";
import { setSnowfall } from "./snow-accumulation.js";
import { pageWindAt, startPageWind, stopPageWind } from "./snow/page-wind.js";
import { getSnowTint, snowColor } from "./snow-tint.js";

export type WeatherOverlay = Settings["appearance"]["weatherOverlay"];
export type WeatherOverlayType = WeatherOverlay["type"];

// Main weather groups from the OpenWeather API, string fallback for any others.
type WeatherCondition =
  | "Rain"
  | "Drizzle"
  | "Snow"
  | "Clear"
  | "Clouds"
  | "Thunderstorm"
  | (string & {});

// Only the fields of the cached weather data used in this file.
type WeatherApiResponse = {
  cod: number | string;
  weather: { main: WeatherCondition; description: string }[];
};

// Rain and snow are each one canvas with a particle system. The canvas is
// made once and kept: applying settings only changes what it aims for, so
// saving any setting (which re-applies everything) never restarts it.
// - It starts once its image has loaded, with every particle above the
//   screen, so the weather comes in instead of being there all at once.
// - More particles join from above; fewer means some finish their fall and
//   are not sent round again, so none vanish mid-air.
// - Opacity fades, and a new look (snow or blossoms, per theme) is used by
//   particles as they start a new fall.
//
// Snow is not an illustrated flake but small, slightly lumpy nuggets of
// snow, drawn here, in varying sizes and brightness (smaller ones fall
// slower and fainter, as if further away).
// - When nothing is falling any more, the canvas is removed.

type WeatherKind = "snow" | "rain";

type Particle = {
  x: number; // left edge, as a fraction of the viewport width
  y: number; // top edge, in CSS pixels
  size: number; // width in CSS pixels
  duration: number; // seconds to fall through the viewport
  sway: number; // snow: sideways movement in CSS pixels
  drift: number; // rain: sideways movement over the whole fall, in pixels
  swayPhase: number;
  rotateFrom: number; // degrees
  rotateTo: number;
  alpha: number;
  image: Sprite;
  // Not sent round again once it has fallen out of view.
  leaving: boolean;
  windX: number;
  windY: number;
};

const MAX_PARTICLES = 3000;
// How far above and below the viewport a particle's fall starts and ends,
// as a fraction of its height.
const MARGIN = 0.1;

type Sprite = HTMLImageElement | HTMLCanvasElement;

// The look of a layer: real snow, real rain, or an image from the
// extension.
const SNOW_LOOK = "snow";
const STREAKS_LOOK = "rain";
// Rain as thin, slanted streaks, or as the old raindrop.svg drops.
const RAIN_LOOK: string = STREAKS_LOOK;
// While it rains, the page gets a faint cool shade and darker edges, like a
// grey day. Kept light: the page has to stay easy to read.
const RAIN_MOOD = true;
const MOOD_STRENGTH = 1;
// The slant of the rain, in degrees from vertical (to the left).
const RAIN_SLANT = 9;

function isReady(sprite: Sprite): boolean {
  return (
    sprite instanceof HTMLCanvasElement ||
    (sprite.complete && sprite.naturalWidth > 0)
  );
}

function aspectOf(sprite: Sprite): number {
  return sprite instanceof HTMLCanvasElement
    ? sprite.height / sprite.width
    : sprite.naturalHeight / sprite.naturalWidth;
}

function imageFor(name: string): HTMLImageElement {
  const image = new Image();
  image.src = getExtensionImage(`icons/weather-overlay/${name}`);
  return image;
}

// One nugget of snow: a rounded blob with a lumpy outline (never a clean
// circle or ellipse), bright in the middle and soft at the edge.
function drawNugget(): HTMLCanvasElement {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const center = size / 2;
  const radius = size * 0.34;
  // Slightly squashed in a random direction, with lumps along the edge.
  const squash = 0.8 + Math.random() * 0.2;
  const tilt = Math.random() * Math.PI;
  const count = 7 + Math.floor(Math.random() * 4);
  const points: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
    const r = radius * (0.72 + Math.random() * 0.28);
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r * squash;
    points.push([
      center + x * Math.cos(tilt) - y * Math.sin(tilt),
      center + x * Math.sin(tilt) + y * Math.cos(tilt),
    ]);
  }
  // A smooth closed curve through the midpoints, with the points as
  // control points: round lumps instead of corners.
  context.beginPath();
  points.forEach((point, i) => {
    const next = points[(i + 1) % count] ?? point;
    const midX = (point[0] + next[0]) / 2;
    const midY = (point[1] + next[1]) / 2;
    if (i === 0) {
      const last = points[count - 1] ?? point;
      context.moveTo((last[0] + point[0]) / 2, (last[1] + point[1]) / 2);
    }
    context.quadraticCurveTo(point[0], point[1], midX, midY);
  });
  context.closePath();
  const gradient = context.createRadialGradient(
    center - radius * 0.25,
    center - radius * 0.3,
    0,
    center,
    center,
    radius * 1.05
  );
  gradient.addColorStop(0, snowColor([255, 255, 255]));
  gradient.addColorStop(0.6, snowColor([246, 249, 255], 1, 0.95));
  gradient.addColorStop(1, snowColor([220, 230, 245], 1, 0.8));
  context.fillStyle = gradient;
  context.shadowColor = snowColor([255, 255, 255], 1, 0.7);
  context.shadowBlur = size * 0.12;
  context.fill();
  return canvas;
}

// One streak of rain: a thin line, faint at the top and clearest at the
// bottom, as a falling drop looks to the eye. 4 x 80, drawn scaled.
function drawStreak(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 80;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const gradient = context.createLinearGradient(0, 0, 0, 80);
  gradient.addColorStop(0, "rgba(215, 228, 242, 0)");
  gradient.addColorStop(0.7, "rgba(215, 228, 242, 0.55)");
  gradient.addColorStop(1, "rgba(235, 243, 252, 0.95)");
  context.fillStyle = gradient;
  context.beginPath();
  context.roundRect(1, 0, 2, 80, 1);
  context.fill();
  return canvas;
}

let streak: HTMLCanvasElement | null = null;
function rainStreak(): HTMLCanvasElement {
  streak ??= drawStreak();
  return streak;
}

let nuggets: HTMLCanvasElement[] | null = null;
let nuggetTint = 0;
function snowNuggets(): HTMLCanvasElement[] {
  if (!nuggets || nuggetTint !== getSnowTint()) {
    nuggetTint = getSnowTint();
    nuggets = Array.from({ length: 16 }, drawNugget);
  }
  return nuggets;
}

class WeatherLayer {
  private canvas: HTMLCanvasElement | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private particles: Particle[] = [];
  private target = 0;
  private image: HTMLImageElement | null = null;
  private look = "";
  private opacity = 1;
  private frame: number | null = null;
  private lastTime = 0;
  private nuggetPool: HTMLCanvasElement[] | null = null;
  private width = 0;
  private height = 0;

  constructor(
    private readonly id: string,
    private readonly kind: WeatherKind
  ) {}

  get falling(): boolean {
    return this.target > 0;
  }

  // What the layer aims for. Calling it again with the same values does
  // nothing.
  // `look` is SNOW_LOOK for real snow, or an image file name.
  // `onArrival` is for the page's first call: whatever it adds is already
  // falling all over the screen, so a new page doesn't start with an empty
  // sky. Later additions come in from the top.
  set(amount: number, opacity: number, look: string, onArrival = false) {
    this.target = Math.max(0, Math.min(MAX_PARTICLES, Math.round(amount)));
    this.opacity = opacity;
    if (look !== this.look) {
      this.look = look;
      this.image =
        look === SNOW_LOOK || look === STREAKS_LOOK ? null : imageFor(look);
    }
    if (this.target > 0) this.ensureCanvas(!onArrival);
    if (this.canvas) this.canvas.style.opacity = String(this.opacity);
    this.balance(onArrival);
    this.run();
  }

  private ensureCanvas(fadeIn: boolean) {
    if (this.canvas?.isConnected) return;
    const canvas = document.createElement("canvas");
    canvas.id = this.id;
    canvas.classList.add("smpp-weather-canvas");
    // Fades in from nothing, unless the weather was already there.
    canvas.style.opacity = fadeIn ? "0" : String(this.opacity);
    const context = canvas.getContext("2d");
    if (!context) return;
    this.canvas = canvas;
    this.context = context;
    this.resize();
    window.addEventListener("resize", this.resize);
    if (this.kind === "snow") startPageWind(this);
    document.documentElement.appendChild(canvas);
    // After the first paint, so the fade to the real opacity shows.
    requestAnimationFrame(() => {
      canvas.style.opacity = String(this.opacity);
    });
  }

  private readonly resize = () => {
    if (!this.canvas || !this.context) return;
    const dpr = window.devicePixelRatio || 1;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // Brings the number of particles that keep falling to the target: by
  // keeping leaving ones after all, by adding new ones above the screen, or
  // by letting some leave.
  private balance(onScreen: boolean) {
    let staying = this.particles.filter((p) => !p.leaving).length;
    for (const p of this.particles) {
      if (staying >= this.target) break;
      if (p.leaving) {
        p.leaving = false;
        staying++;
      }
    }
    while (staying < this.target && this.look) {
      this.particles.push(
        this.spawn(this.image, onScreen ? "screen" : "above")
      );
      staying++;
    }
    for (
      let i = this.particles.length - 1;
      i >= 0 && staying > this.target;
      i--
    ) {
      const p = this.particles[i];
      if (p && !p.leaving) {
        p.leaving = true;
        staying--;
      }
    }
  }

  // A new particle, with the given image or, without one, as a nugget of
  // snow. "top" starts just above the screen (a particle going round again);
  // "above" spreads new ones over one fall's worth of height above it, so
  // they come in one by one, not as a wall; "screen" puts them anywhere on
  // their way down, as if they had been falling all along.
  private spawn(
    image: Sprite | null,
    where: "top" | "above" | "screen"
  ): Particle {
    const height = this.height || window.innerHeight;
    const y =
      where === "screen"
        ? -MARGIN * height + Math.random() * (1 + 2 * MARGIN) * height
        : -MARGIN * height - (where === "above" ? Math.random() * height : 0);
    const base = {
      x: Math.random(),
      y,
      swayPhase: Math.random() * Math.PI * 2,
      drift: 0,
      leaving: false,
      windX: 0,
      windY: 0,
    };
    if (!image && this.kind === "rain") {
      // Mostly far away: thin, faint and a bit slower. Near ones longer
      // and clearer. They slant with the wind, and start a bit to the
      // right so the left drift doesn't leave the right edge dry.
      const depth = Math.random() ** 1.6;
      const travel = (1 + 2 * MARGIN) * height;
      const slant = ((RAIN_SLANT + (Math.random() - 0.5) * 2) * Math.PI) / 180;
      const drift = -Math.tan(slant) * travel;
      const width = window.innerWidth || 1;
      return {
        ...base,
        x: Math.random() * (1 - drift / width),
        drift,
        // The streak is 20 times as long as wide.
        size: 0.9 + depth * 1.3,
        duration: 0.95 - depth * 0.4 + Math.random() * 0.15,
        sway: 0,
        rotateFrom: (slant * 180) / Math.PI,
        rotateTo: (slant * 180) / Math.PI,
        alpha: 0.16 + depth * 0.34,
        image: rainStreak(),
      };
    }
    if (!image) {
      // Mostly small; near ones bigger, quicker and brighter.
      const depth = Math.random() ** 1.8;
      const spin = (Math.random() - 0.5) * 240;
      const from = Math.random() * 360;
      const pool = snowNuggets();
      return {
        ...base,
        size: 3 + depth * 6 + Math.random(),
        duration: 16 - depth * 7 + Math.random() * 3,
        sway: 8 + Math.random() * 30,
        rotateFrom: from,
        rotateTo: from + spin,
        alpha: 0.55 + depth * 0.45,
        image: pool[Math.floor(Math.random() * pool.length)] ?? pool[0]!,
      };
    }
    if (this.kind === "snow") {
      // Blossoms.
      return {
        ...base,
        size: Math.random() * 20 + 10,
        duration: Math.random() * 7 + 10,
        sway: Math.random() * 60 + 20,
        rotateFrom: Math.random() * 60,
        rotateTo: Math.random() * 60 + 150,
        alpha: 1,
        image,
      };
    }
    return {
      ...base,
      size: Math.random() * 7.5 + 7.5,
      duration: Math.random() * 2 + 2,
      sway: 0,
      rotateFrom: 0,
      rotateTo: 0,
      alpha: 1,
      image,
    };
  }

  private run() {
    if (this.frame !== null || !this.canvas) return;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.draw);
  }

  private stop() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    window.removeEventListener("resize", this.resize);
    if (this.kind === "snow") stopPageWind(this);
    this.canvas?.remove();
    this.canvas = null;
    this.context = null;
    this.particles = [];
  }

  private blow(p: Particle, dt: number, now: number) {
    const progress = (p.y + MARGIN * this.height) / this.height;
    const sway =
      Math.sin((progress / (1 + 2 * MARGIN)) * Math.PI * 2 + p.swayPhase) *
      p.sway;
    const [windX, windY] = pageWindAt(p.x * this.width + sway, p.y, now);
    if (!windX && !windY && !p.windX && !p.windY) return;
    const follow = 1 - Math.exp(-Math.min(6, 16 / p.size) * dt);
    p.windX += (windX - p.windX) * follow;
    p.windY += (windY - p.windY) * follow;
    if (Math.abs(p.windX) + Math.abs(p.windY) < 0.2) p.windX = p.windY = 0;
    p.x += (p.windX * dt) / (this.width || 1);
    p.y = Math.max(-MARGIN * this.height, p.y + p.windY * dt);
    if (p.x < -0.06) p.x = 1.05;
    if (p.x > 1.06) p.x = -0.05;
  }

  private readonly draw = (now: number) => {
    this.frame = null;
    const { canvas, context } = this;
    if (!canvas || !context || !canvas.isConnected) {
      this.stop();
      return;
    }
    // Long gaps (a hidden tab) go on where they were instead of jumping.
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const { width, height } = this;
    const travel = (1 + 2 * MARGIN) * height;
    const bottom = (1 + MARGIN) * height;
    // A new image is only handed out once it has loaded, so nothing blinks.
    const lookReady = !this.image || isReady(this.image);

    const pool = this.kind === "snow" ? snowNuggets() : null;
    if (pool && pool !== this.nuggetPool) {
      this.nuggetPool = pool;
      for (const p of this.particles) {
        if (!(p.image instanceof HTMLCanvasElement)) continue;
        p.image = pool[Math.floor(Math.random() * pool.length)] ?? p.image;
      }
    }

    context.clearRect(0, 0, width, height);
    const kept: Particle[] = [];
    for (const p of this.particles) {
      // A particle waits until its image has loaded: the weather starts
      // once it can be seen.
      if (!isReady(p.image)) {
        kept.push(p);
        continue;
      }
      p.y += (travel / p.duration) * dt;
      if (this.kind === "snow") this.blow(p, dt, now);
      if (p.y > bottom) {
        if (p.leaving) continue;
        // Round again from the top, with the current look once it can be
        // drawn.
        Object.assign(
          p,
          this.spawn(lookReady ? this.image : spriteKind(p.image), "top")
        );
      }
      kept.push(p);
      if (p.y + p.size < -1 || p.y > height + 1) continue;

      const progress = (p.y + MARGIN * height) / travel;
      const aspect = aspectOf(p.image);
      context.globalAlpha = p.alpha;
      const w = p.size;
      const h = p.size * aspect;
      let x = p.x * width + p.drift * progress;
      if (p.sway) {
        x += Math.sin(progress * Math.PI * 2 + p.swayPhase) * p.sway;
      }
      if (p.rotateFrom === 0 && p.rotateTo === 0) {
        context.drawImage(p.image, x, p.y, w, h);
      } else {
        const angle =
          ((p.rotateFrom + (p.rotateTo - p.rotateFrom) * progress) * Math.PI) /
          180;
        context.save();
        context.translate(x + w / 2, p.y + h / 2);
        context.rotate(angle);
        context.drawImage(p.image, -w / 2, -h / 2, w, h);
        context.restore();
      }
    }
    context.globalAlpha = 1;
    this.particles = kept;

    // Everything has fallen out and nothing more is wanted.
    if (kept.length === 0 && this.target === 0) {
      this.stop();
      return;
    }
    this.frame = requestAnimationFrame(this.draw);
  };
}

// What to keep using while a new look loads: the particle's own image, or
// null for a nugget (spawn picks a nugget then).
function spriteKind(sprite: Sprite): Sprite | null {
  return sprite instanceof HTMLCanvasElement ? null : sprite;
}

const snowLayer = new WeatherLayer("snowflakes", "snow");
const rainLayer = new WeatherLayer("raindrops", "rain");

function rainLook(): string {
  return RAIN_LOOK === STREAKS_LOOK ? STREAKS_LOOK : "raindrop.svg";
}

// The shade over the page while it rains: a hint of cool grey, and edges
// that are a little darker. It fades in and out with the rain.
let mood: HTMLDivElement | null = null;
let moodTarget = 0;
// False until the shade has been painted once at opacity 0, so its first
// fade in shows.
let moodPainted = false;
function setMood(strength: number) {
  moodTarget = Math.max(0, Math.min(1, strength));
  if (!mood) {
    if (moodTarget <= 0) return;
    const element = document.createElement("div");
    element.className = "smpp-weather-mood";
    element.setAttribute("aria-hidden", "true");
    element.style.opacity = "0";
    document.documentElement.appendChild(element);
    mood = element;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        moodPainted = true;
        element.style.opacity = String(moodTarget);
      });
    });
    return;
  }
  if (moodPainted) mood.style.opacity = String(moodTarget);
}

function snowLook(): string {
  return currentThemeName == "pink" ? "blossom.svg" : SNOW_LOOK;
}

async function currentConditions(): Promise<WeatherCondition[]> {
  async function getWeatherDescription(
    widget: WidgetBase
  ): Promise<WeatherCondition | null> {
    const weatherData = (await widget.getSetting(
      "cache.weatherData"
    )) as WeatherApiResponse | null;
    if (weatherData == null) return null;
    if (weatherData.cod != 200) return null;
    return weatherData.weather[0]?.main ?? null;
  }

  const weatherWidgets = widgets.filter(
    (item) => item.name.toLowerCase().includes("weather") && item.isActive
  );
  return (
    await Promise.all(
      weatherWidgets.map((widget) => getWeatherDescription(widget))
    )
  ).filter(
    (description): description is WeatherCondition => description != null
  );
}

// How long after the page loads weather still counts as already going.
const ARRIVAL_MS = 6000;
// Whether any weather has fallen on this page yet.
let startedHere = false;

// Each call gets a number; an older realtime lookup that finishes after a
// newer call is ignored.
let applyCount = 0;

function setLayers(
  snow: boolean,
  rain: boolean,
  overlay: WeatherOverlay,
  onArrival: boolean
) {
  const { amount, opacity } = overlay;
  snowLayer.set(snow ? amount : 0, opacity, snowLook(), onArrival);
  rainLayer.set(rain ? amount : 0, opacity, rainLook(), onArrival);
  setMood(rainLayer.falling && RAIN_MOOD ? opacity * MOOD_STRENGTH : 0);
  if (snowLayer.falling || rainLayer.falling) startedHere = true;
  // Snow piles up on the widgets while it falls, the faster the more falls,
  // and melts away when it stops. Blossoms don't pile up.
  setSnowfall(
    snowLayer.falling && snowLook() === SNOW_LOOK ? amount : 0,
    onArrival
  );
}

// Safe to call as often as you like (it is called on every settings change):
// only what changed changes, and nothing restarts.
export function applyWeatherEffects(weatherOverlay: WeatherOverlay): void {
  if (isSmartschoolLook()) return;
  // Only on the page itself, frames (editors, embedded pages) would each get
  // their own overlay on top of the page's.
  if (window !== window.top) return;
  const call = ++applyCount;
  // Weather that starts with the page (on load, or once the weather widget
  // knows the realtime weather) was already going: it doesn't wait to fall
  // in from the top.
  const onArrival = !startedHere && performance.now() < ARRIVAL_MS;
  const type: WeatherOverlayType = weatherOverlay.type;
  switch (type) {
    case "snow":
      setLayers(true, false, weatherOverlay, onArrival);
      break;
    case "rain":
      setLayers(false, true, weatherOverlay, onArrival);
      break;
    case "realtime":
      // What is falling keeps falling until the weather is known.
      currentConditions().then((weathers) => {
        if (call !== applyCount) return;
        setLayers(
          weathers.includes("Snow"),
          weathers.includes("Rain") || weathers.includes("Drizzle"),
          weatherOverlay,
          onArrival
        );
      });
      break;
    default: {
      const unknownType: never = type;
      console.error("No weather selector", unknownType);
      break;
    }
  }
}
