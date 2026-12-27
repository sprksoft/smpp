import { widgetSnowIcon } from "../../fixes-utils/svgs.js";
import { animationsEnabled } from "../../main-features/appearance/height-animation.js";
import { refreshSnowTint } from "../../main-features/appearance/snow-tint.js";
import { registerWidget, WidgetBase, widgetEditMode } from "../widgets.js";
import { readSceneColors, type SceneColors } from "./scenery.js";
import { SnowScene } from "./snow-scene.js";

const HEIGHT_RATIO = 0.8;
const PREVIEW_WIDTH = 300;

function fitCanvas(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
}

class SnowWidget extends WidgetBase {
  #cleanup: (() => void) | null = null;
  #colors: SceneColors | null = null;

  override get displayName() {
    return "Sneeuw";
  }

  override get category() {
    return "games" as const;
  }

  override get description() {
    return "Rol sneeuwballen, maak een sneeuwman en schud de boom leeg.";
  }

  override get keywords() {
    return ["snow", "snowman", "snowball", "sneeuwpop", "winter", "kerst"];
  }

  override get icon() {
    return widgetSnowIcon;
  }

  override get previewFit() {
    return "contain" as const;
  }

  #build() {
    const container = document.createElement("div");
    container.classList.add("snow-widget");
    const canvas = document.createElement("canvas");
    canvas.classList.add("snow-widget-canvas");
    container.append(canvas);
    return { container, canvas };
  }

  override async createContent() {
    this.#cleanup?.();
    const { container, canvas } = this.#build();
    const context = canvas.getContext("2d");
    if (!context) return container;
    const scene = new SnowScene(animationsEnabled() ? 1 : 0.4);
    refreshSnowTint();
    this.#colors = readSceneColors();

    const observer = new ResizeObserver(() => {
      const width = canvas.clientWidth;
      if (!width) return;
      const height = Math.round(width * HEIGHT_RATIO);
      if (width === scene.width && height === scene.height) return;
      scene.resize(width, height);
      fitCanvas(canvas, context, width, height);
    });
    observer.observe(canvas);

    const position = (event: PointerEvent): [number, number] => {
      const rect = canvas.getBoundingClientRect();
      return [
        ((event.clientX - rect.left) / rect.width) * scene.width,
        ((event.clientY - rect.top) / rect.height) * scene.height,
      ];
    };
    let holding = false;
    const updateCursor = (x: number, y: number) => {
      canvas.classList.toggle("snow-widget-holding", holding);
      canvas.classList.toggle(
        "snow-widget-grabbable",
        !holding && scene.balls.ballAt(x, y) !== null
      );
      canvas.classList.toggle(
        "snow-widget-touchable",
        !holding && scene.isTouchable(x, y)
      );
    };
    canvas.addEventListener("pointermove", (event) => {
      if (widgetEditMode) return;
      const [x, y] = position(event);
      if (scene.tree.pulled) scene.tree.movePull(x);
      else scene.movePointer(x, y, performance.now());
      updateCursor(x, y);
    });
    canvas.addEventListener("pointerleave", () => scene.leavePointer());
    canvas.addEventListener("pointerdown", (event) => {
      if (widgetEditMode || event.button !== 0) return;
      const [x, y] = position(event);
      scene.movePointer(x, y, performance.now());
      holding = scene.balls.grab(x, y);
      if (!holding) {
        if (scene.toggleWindow(x, y) || !scene.tree.contains(x, y)) return;
        scene.tree.startPull(x);
      }
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      updateCursor(x, y);
    });
    const release = (event: PointerEvent) => {
      if (scene.tree.pulled) scene.tree.endPull(position(event)[0]);
      if (!holding) return;
      holding = false;
      scene.balls.release(performance.now());
      updateCursor(...position(event));
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);

    let lastTime = performance.now();
    let frame = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const seconds = clampStep((now - lastTime) / 1000);
      lastTime = now;
      if (!canvas.isConnected || !scene.width) return;
      scene.step(seconds);
      this.#colors ??= readSceneColors();
      scene.draw(context, this.#colors);
    };
    frame = requestAnimationFrame(loop);

    this.#cleanup = () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      this.#cleanup = null;
    };
    return container;
  }

  override createPreview() {
    const { container, canvas } = this.#build();
    const context = canvas.getContext("2d");
    if (!context) return container;
    const height = Math.round(PREVIEW_WIDTH * HEIGHT_RATIO);
    const scene = new SnowScene();
    refreshSnowTint();
    scene.resize(PREVIEW_WIDTH, height);
    scene.placeSnowman(PREVIEW_WIDTH * 0.52);
    fitCanvas(canvas, context, PREVIEW_WIDTH, height);
    scene.draw(context, readSceneColors());
    return container;
  }

  override async onThemeChange() {
    refreshSnowTint();
    this.#colors = readSceneColors();
  }

  override async onRemove() {
    this.#cleanup?.();
  }
}

const clampStep = (seconds: number) =>
  Math.max(0.001, Math.min(1 / 30, seconds));

registerWidget(new SnowWidget());
