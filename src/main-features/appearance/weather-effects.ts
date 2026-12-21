import { getExtensionImage } from "../../common/utils.js";
import { getWidgetSetting } from "../../widgets/widgets.js";
import { widgets } from "../../widgets/widgets.js";
import { currentThemeName } from "./themes.js";
import { isSmartschoolLook } from "./style-mode.js";
import type { Settings } from "../settings/main-settings.js";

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

// Rain and snow are drawn on one canvas per effect. Before, every drop was its
// own animated <img> (up to 500), each one a separate GPU layer.

type Particle = {
  x: number; // left edge, as a fraction of the viewport width
  size: number; // width in CSS pixels
  duration: number; // seconds to fall through the viewport
  offset: number; // seconds, where in its fall the particle starts
  sway: number; // snow: sideways movement in CSS pixels
  swayPhase: number;
  rotateFrom: number; // degrees
  rotateTo: number;
};

type WeatherKind = "snow" | "rain";

function createParticles(kind: WeatherKind, amount: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < amount; i++) {
    if (kind === "snow") {
      particles.push({
        x: Math.random(),
        size: Math.random() * 20 + 10,
        duration: Math.random() * 7 + 10,
        offset: Math.random() * 40,
        sway: Math.random() * 60 + 20,
        swayPhase: Math.random() * Math.PI * 2,
        rotateFrom: Math.random() * 60,
        rotateTo: Math.random() * 60 + 150,
      });
    } else {
      particles.push({
        x: Math.random(),
        size: Math.random() * 7.5 + 7.5,
        duration: Math.random() * 2 + 2,
        offset: Math.random() * 5,
        sway: 0,
        swayPhase: 0,
        rotateFrom: 0,
        rotateTo: 0,
      });
    }
  }
  return particles;
}

function startWeatherCanvas(
  id: string,
  kind: WeatherKind,
  amount: number,
  opacity: number,
  imageName: string
): void {
  document.getElementById(id)?.remove();
  amount = Math.min(amount, 3000);
  if (amount <= 0) return;

  const canvas = document.createElement("canvas");
  canvas.id = id;
  canvas.classList.add("smpp-weather-canvas");
  canvas.style.opacity = String(opacity);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const image = new Image();
  image.src = getExtensionImage(`icons/weather-overlay/${imageName}`);
  const particles = createParticles(kind, amount);

  let width = 0;
  let height = 0;
  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  const draw = (now: number) => {
    // Stops by itself once the canvas is removed (new settings, other theme).
    if (!canvas.isConnected) {
      window.removeEventListener("resize", resize);
      return;
    }
    requestAnimationFrame(draw);
    if (!image.complete || !image.naturalWidth) return;

    const aspect = image.naturalHeight / image.naturalWidth;
    const seconds = now / 1000;
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      const progress = ((seconds + p.offset) % p.duration) / p.duration;
      const w = p.size;
      const h = p.size * aspect;
      // From just above the viewport to just below it.
      const y = -0.1 * height + progress * (1.2 * height);
      let x = p.x * width;
      if (p.sway) {
        x += Math.sin(progress * Math.PI * 2 + p.swayPhase) * p.sway;
      }
      if (p.rotateFrom === p.rotateTo) {
        ctx.drawImage(image, x, y, w, h);
      } else {
        const angle =
          ((p.rotateFrom + (p.rotateTo - p.rotateFrom) * progress) * Math.PI) /
          180;
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate(angle);
        ctx.drawImage(image, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
  };
  requestAnimationFrame(draw);

  document.documentElement.appendChild(canvas);
}

function setSnowLevel(amount: number, opacity: number): void {
  startWeatherCanvas(
    "snowflakes",
    "snow",
    amount,
    opacity,
    currentThemeName == "pink" ? "blossom.svg" : "snowflake.svg"
  );
}

function setRainLevel(amount: number, opacity: number): void {
  startWeatherCanvas("raindrops", "rain", amount, opacity, "raindrop.svg");
}

async function setOverlayBasedOnConditions(
  amount: number,
  opacity: number
): Promise<void> {
  async function getWeatherDescription(
    widget: string
  ): Promise<WeatherCondition | null> {
    const weatherData = (await getWidgetSetting(
      widget + ".cache.weatherData"
    )) as WeatherApiResponse | null;
    if (weatherData == null) return null;
    if (weatherData.cod != 200) return null;
    return weatherData.weather[0]?.main ?? null;
  }

  // widgets.ts is still untyped, so describe the fields used here.
  const weatherWidgets = (
    widgets as { name: string; isActive: boolean }[]
  ).filter(
    (item) => item.name.toLowerCase().includes("weather") && item.isActive
  );
  const weathers: WeatherCondition[] = (
    await Promise.all(
      weatherWidgets.map((widget) => getWeatherDescription(widget.name))
    )
  ).filter((description): description is WeatherCondition => description != null);

  if (weathers.includes("Rain") || weathers.includes("Drizzle")) {
    setRainLevel(amount, opacity);
  }
  if (weathers.includes("Snow")) {
    setSnowLevel(amount, opacity);
  }
}

export function applyWeatherEffects(weatherOverlay: WeatherOverlay): void {
  if (isSmartschoolLook()) return;
  // Only on the page itself, frames (editors, embedded pages) would each get
  // their own overlay on top of the page's.
  if (window !== window.top) return;
  const rainDiv = document.getElementById("raindrops");
  const snowDiv = document.getElementById("snowflakes");
  const type: WeatherOverlayType = weatherOverlay.type;
  switch (type) {
    case "snow":
      if (rainDiv) rainDiv.remove();
      setSnowLevel(weatherOverlay.amount, weatherOverlay.opacity);
      break;
    case "realtime":
      if (rainDiv) rainDiv.remove();
      if (snowDiv) snowDiv.remove();
      setOverlayBasedOnConditions(
        weatherOverlay.amount,
        weatherOverlay.opacity
      );
      break;
    case "rain":
      if (snowDiv) snowDiv.remove();
      setRainLevel(weatherOverlay.amount, weatherOverlay.opacity);
      break;
    default: {
      const unknownType: never = type;
      console.error("No weather selector", unknownType);
      break;
    }
  }
}
