// Previews of widgets, for the widget tray and the command bar.
//
// A preview is the widget's own createPreview() content in the same frame
// (.smpp-widget) a placed widget has, so it picks up the same styles. It is
// inert: nothing in it can be focused or clicked.

import { type WidgetBase } from "./widgets.js";

/** The preview of `widget` at the real widget width. */
export async function createPreviewFrame(
  widget: WidgetBase
): Promise<HTMLElement> {
  const frame = document.createElement("div");
  frame.classList.add("smpp-widget", "smpp-widget-preview");
  frame.classList.add(...widget.frameClasses);
  frame.dataset["previewOf"] = widget.typeName;
  frame.inert = true;
  frame.setAttribute("aria-hidden", "true");

  let content: HTMLElement;
  try {
    content = await widget.createPreview();
  } catch (error) {
    console.error(`Preview of ${widget.name} failed:`, error);
    content = document.createElement("div");
    content.classList.add("smpp-widget-preview-placeholder");
    content.textContent = widget.displayName;
  }
  content.classList.add("smpp-widget-content");
  frame.appendChild(content);
  return frame;
}

/**
 * Shows `frame` in `area` (a fixed-size box) scaled by `scale`, the same
 * factor for every widget so text sizes and corners match. A shorter preview
 * is centred vertically; a taller one starts at the top and fades out
 * (.smpp-preview-area--overflowing). With fit "contain" it is scaled down
 * further until it fits entirely.
 */
export function fitPreview(
  area: HTMLElement,
  frame: HTMLElement,
  scale: number,
  fit: "crop" | "contain"
) {
  if (frame.parentElement !== area) area.replaceChildren(frame);
  frame.style.transform = "";
  const areaWidth = area.clientWidth;
  const areaHeight = area.clientHeight;
  const width = frame.offsetWidth;
  const height = frame.offsetHeight;
  if (!width || !height || !areaHeight) return;

  let factor = scale;
  if (fit === "contain") {
    factor = Math.min(scale, areaHeight / height);
  }
  const shownHeight = height * factor;
  const left = Math.max(0, (areaWidth - width * factor) / 2);
  const top = Math.max(0, (areaHeight - shownHeight) / 2);
  frame.style.transform = `translate(${left}px, ${top}px) scale(${factor})`;
  area.classList.toggle(
    "smpp-preview-area--overflowing",
    shownHeight > areaHeight + 1
  );
}
