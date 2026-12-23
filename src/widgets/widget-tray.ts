// The widget tray: a bar at the bottom of the homepage in edit mode, to browse
// widgets and drag them onto the panels (or click to add one). While a placed
// widget is dragged it collapses and becomes the place to drop it to remove it.

import { keybinds } from "../main-features/main.js";
import {
  uiChevronDownIcon,
  uiChevronLeftIcon,
  uiChevronRightIcon,
  uiChevronUpIcon,
  uiPlusIcon,
  uiSearchIcon,
} from "../fixes-utils/svgs.js";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  getListedWidgets,
} from "./widget-catalog.js";
import { createPreviewFrame, fitPreview } from "./widget-preview.js";
import {
  type WidgetCatalogEntry,
  type WidgetCategory,
  addWidgetFromCatalog,
  isCatalogEntryPlaced,
  setEditMode,
  setWidgetUiHooks,
  startNewWidgetDrag,
  widgetEditMode,
  widgetFrameWidth,
} from "./widgets.js";

type Tab = WidgetCategory | "all";
type TrayState = "hidden" | "open" | "collapsed";

// A press on a tile becomes a drag after this many pixels.
const DRAG_THRESHOLD_PX = 5;

// Showing the tray: the springy curve of animateHeight (height-animation.ts),
// it overshoots a little and settles. Hiding: a quicker plain ease-in.
const SLIDE_IN: KeyframeAnimationOptions = {
  duration: 400,
  easing: "cubic-bezier(0,.87,0,1.11)",
};
const SLIDE_OUT: KeyframeAnimationOptions = {
  duration: 220,
  easing: "cubic-bezier(.4,0,1,1)",
};
// The tray is centred with translateX(-50%), keep it in every keyframe.
const SHOWN = "translateX(-50%) translateY(0)";
const OFFSCREEN = "translateX(-50%) translateY(100%)";

let tray: HTMLElement | null = null;
let row: HTMLElement | null = null;
let tabList: HTMLElement | null = null;
let collapseButton: HTMLButtonElement | null = null;
let searchKey: HTMLElement | null = null;
let observer: IntersectionObserver | null = null;
let slide: Animation | null = null;

let state: TrayState = "hidden";
let stateBeforeDrag: TrayState | null = null;
let activeTab: Tab = "all";

// Rendered previews by catalog id. Cleared when the theme changes.
const previews = new Map<string, HTMLElement>();
const visibleTiles = new Set<HTMLElement>();
const tileEntries = new WeakMap<HTMLElement, WidgetCatalogEntry>();

// Opens the command bar; set by widget-command-bar.ts.
let openSearch: (() => void) | null = null;

export function setTraySearchHandler(handler: () => void) {
  openSearch = handler;
}

export function isTrayOpen(): boolean {
  return state === "open";
}

function button(
  className: string,
  label: string,
  html: string,
  onClick: () => void
): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.innerHTML = html;
  element.setAttribute("aria-label", label);
  element.title = label;
  element.addEventListener("click", onClick);
  return element;
}

function motionAllowed(): boolean {
  return (
    document.body.classList.contains("enableAnimations") &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Slides the tray in from below the screen, or out and then hides it.
function slideTray(element: HTMLElement, show: boolean) {
  slide?.cancel();
  slide = null;
  if (show) element.hidden = false;
  if (!motionAllowed()) {
    element.hidden = !show;
    return;
  }
  const animation = element.animate(
    { transform: show ? [OFFSCREEN, SHOWN] : [SHOWN, OFFSCREEN] },
    show ? SLIDE_IN : SLIDE_OUT
  );
  slide = animation;
  animation.addEventListener("finish", () => {
    if (slide !== animation) return;
    slide = null;
    if (!show) element.hidden = true;
  });
}

function setState(next: TrayState) {
  const previous = state;
  state = next;
  if (!tray) return;
  tray.dataset["state"] = next;
  if (previous === "hidden" && next !== "hidden") slideTray(tray, true);
  else if (previous !== "hidden" && next === "hidden") slideTray(tray, false);
  document.body.classList.toggle("smpp-tray-open", next === "open");
  document.body.classList.toggle("smpp-tray-collapsed", next === "collapsed");
  if (collapseButton) {
    const collapsed = next === "collapsed";
    const label = collapsed ? "Uitklappen" : "Inklappen";
    collapseButton.innerHTML = collapsed ? uiChevronUpIcon : uiChevronDownIcon;
    collapseButton.setAttribute("aria-label", label);
    collapseButton.title = label;
    collapseButton.setAttribute("aria-expanded", String(!collapsed));
  }
  if (next === "open") renderVisiblePreviews();
}

/** Collapses or expands the tray. Only does something in edit mode. */
export function toggleTray() {
  if (state === "open") setState("collapsed");
  else if (state === "collapsed") setState("open");
}

/** Collapses the tray to its thin bar (used by the command bar's drag). */
export function collapseTray() {
  if (state !== "hidden") setState("collapsed");
}

function updateSearchKey() {
  if (!searchKey) return;
  const key = keybinds?.widgetSearch;
  searchKey.hidden = !key || key === "None";
  searchKey.textContent = key === "Space" ? "Spatie" : String(key ?? "");
}

function build() {
  tray = document.createElement("section");
  tray.className = "smpp-tray";
  tray.setAttribute("aria-label", "Widgets toevoegen");

  const bar = document.createElement("div");
  bar.className = "smpp-tray-bar";

  tabList = document.createElement("div");
  tabList.className = "smpp-tray-tabs";
  tabList.setAttribute("role", "tablist");
  tabList.setAttribute("aria-label", "Categorieën");

  const addButton = button(
    "smpp-tray-button smpp-tray-expand",
    "Widgets toevoegen",
    `${uiPlusIcon}<span>Widgets toevoegen</span>`,
    () => setState("open")
  );

  const removeHint = document.createElement("div");
  removeHint.className = "smpp-tray-remove-hint";
  removeHint.textContent = "Sleep hierheen om te verwijderen";

  const actions = document.createElement("div");
  actions.className = "smpp-tray-actions";

  const search = button(
    "smpp-tray-button smpp-tray-search",
    "Widget zoeken",
    `${uiSearchIcon}<span>Zoeken</span>`,
    () => openSearch?.()
  );
  searchKey = document.createElement("kbd");
  searchKey.className = "smpp-tray-key";
  search.appendChild(searchKey);

  const previous = button(
    "smpp-tray-icon-button smpp-tray-previous",
    "Vorige",
    uiChevronLeftIcon,
    () => scrollRow(-1)
  );
  const next = button(
    "smpp-tray-icon-button smpp-tray-next",
    "Volgende",
    uiChevronRightIcon,
    () => scrollRow(1)
  );
  collapseButton = button(
    "smpp-tray-icon-button smpp-tray-collapse",
    "Inklappen",
    uiChevronDownIcon,
    toggleTray
  );
  const done = button(
    "smpp-tray-button smpp-tray-done",
    "Klaar",
    "Klaar",
    () => void setEditMode(false)
  );

  actions.append(search, previous, next, collapseButton, done);
  bar.append(tabList, addButton, removeHint, actions);

  row = document.createElement("div");
  row.className = "smpp-tray-row";
  row.setAttribute("role", "tabpanel");
  row.addEventListener(
    "wheel",
    (e) => {
      if (!row || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      row.scrollLeft += e.deltaY;
    },
    { passive: false }
  );

  tray.append(bar, row);
  document.body.appendChild(tray);

  observer = new IntersectionObserver(onTilesIntersect, {
    root: row,
    rootMargin: "0px 240px",
  });
}

function scrollRow(direction: 1 | -1) {
  if (!row) return;
  const smooth = document.body.classList.contains("enableAnimations");
  row.scrollBy({
    left: direction * row.clientWidth * 0.8,
    behavior: smooth ? "smooth" : "auto",
  });
}

function entriesFor(tab: Tab, entries: WidgetCatalogEntry[]) {
  return tab === "all"
    ? entries
    : entries.filter((entry) => entry.template.category === tab);
}

function renderTabs(entries: WidgetCatalogEntry[]) {
  if (!tabList) return;
  const tabs: Tab[] = [
    "all",
    ...CATEGORY_ORDER.filter((category) =>
      entries.some((entry) => entry.template.category === category)
    ),
  ];
  if (!tabs.includes(activeTab)) activeTab = "all";
  tabList.replaceChildren(
    ...tabs.map((tab) => {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "smpp-tray-tab";
      element.setAttribute("role", "tab");
      element.setAttribute("aria-selected", String(tab === activeTab));
      element.textContent = tab === "all" ? "Alles" : CATEGORY_LABELS[tab];
      element.addEventListener("click", () => {
        activeTab = tab;
        render();
        if (row) row.scrollLeft = 0;
      });
      return element;
    })
  );
}

function render() {
  if (!row) return;
  const entries = getListedWidgets();
  renderTabs(entries);
  observer?.disconnect();
  visibleTiles.clear();
  row.replaceChildren(...entriesFor(activeTab, entries).map(createTile));
  for (const tile of row.children) observer?.observe(tile);
  updatePlacedStates();
}

function createTile(entry: WidgetCatalogEntry): HTMLElement {
  const widget = entry.template;
  const tile = document.createElement("div");
  tile.className = "smpp-tray-tile";
  tileEntries.set(tile, entry);

  const header = document.createElement("div");
  header.className = "smpp-tray-tile-header";
  const icon = document.createElement("span");
  icon.className = "smpp-tray-tile-icon";
  icon.innerHTML = widget.icon;
  const name = document.createElement("span");
  name.className = "smpp-tray-tile-name";
  name.textContent = widget.displayName;
  const badge = document.createElement("span");
  badge.className = "smpp-tray-tile-badge";
  badge.textContent = "Toegevoegd";
  header.append(icon, name, badge);

  const area = document.createElement("div");
  area.className = "smpp-preview-area smpp-tray-tile-preview";

  // Covers the whole tile: one real button to click, focus or drag.
  const hit = document.createElement("button");
  hit.type = "button";
  hit.className = "smpp-tray-tile-hit";
  hit.setAttribute("aria-label", `${widget.displayName} toevoegen`);
  setUpTileInput(hit, tile, entry);

  tile.append(header, area, hit);
  return tile;
}

function setUpTileInput(
  hit: HTMLButtonElement,
  tile: HTMLElement,
  entry: WidgetCatalogEntry
) {
  let dragged = false;

  hit.addEventListener("mousedown", (down) => {
    if (down.button !== 0 || isCatalogEntryPlaced(entry)) return;
    down.preventDefault();
    hit.focus({ preventScroll: true });
    dragged = false;
    const onMove = (move: MouseEvent) => {
      const distance = Math.hypot(
        move.clientX - down.clientX,
        move.clientY - down.clientY
      );
      if (distance < DRAG_THRESHOLD_PX) return;
      stop();
      dragged = true;
      tile.classList.add("smpp-tray-tile--dragging");
      const rendered = previews.get(entry.id);
      const ghost = rendered
        ? (rendered.cloneNode(true) as HTMLElement)
        : undefined;
      ghost?.style.removeProperty("transform");
      void startNewWidgetDrag(entry, move.clientX, move.clientY, ghost);
    };
    const stop = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", stop);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", stop);
  });

  // A click without movement (or Enter / Space) adds the widget to the
  // shortest panel. A placed block is shown instead.
  hit.addEventListener("click", () => {
    if (dragged) {
      dragged = false;
      return;
    }
    void addWidgetFromCatalog(entry);
  });
}

function onTilesIntersect(records: IntersectionObserverEntry[]) {
  for (const record of records) {
    const tile = record.target as HTMLElement;
    if (record.isIntersecting) {
      visibleTiles.add(tile);
      void renderTilePreview(tile);
    } else {
      visibleTiles.delete(tile);
    }
  }
}

function renderVisiblePreviews() {
  for (const tile of visibleTiles) void renderTilePreview(tile);
}

async function renderTilePreview(tile: HTMLElement) {
  const entry = tileEntries.get(tile);
  const area = tile.querySelector<HTMLElement>(".smpp-tray-tile-preview");
  if (!entry || !area || state !== "open") return;
  if (
    area.firstElementChild &&
    previews.get(entry.id) === area.firstElementChild
  ) {
    return;
  }

  let frame = previews.get(entry.id);
  if (!frame) {
    frame = await createPreviewFrame(entry.template);
    previews.set(entry.id, frame);
    // Images (in Smartschool blocks) can change the height once loaded.
    frame.addEventListener("load", () => fit(area, frame!, entry), true);
  }
  if (!tile.isConnected) return;
  area.replaceChildren(frame);
  fit(area, frame, entry);
}

function fit(area: HTMLElement, frame: HTMLElement, entry: WidgetCatalogEntry) {
  if (!area.isConnected || frame.parentElement !== area) return;
  // One factor for every tile, from the width; see fitPreview.
  const scale = area.clientWidth / widgetFrameWidth();
  fitPreview(area, frame, scale, entry.template.previewFit);
}

function updatePlacedStates() {
  if (!row) return;
  for (const tile of row.querySelectorAll<HTMLElement>(".smpp-tray-tile")) {
    const entry = tileEntries.get(tile);
    if (!entry) continue;
    const placed = isCatalogEntryPlaced(entry);
    tile.classList.toggle("smpp-tray-tile--placed", placed);
    tile
      .querySelector(".smpp-tray-tile-hit")
      ?.setAttribute(
        "aria-label",
        placed
          ? `${entry.template.displayName}: toegevoegd, toon op de pagina`
          : `${entry.template.displayName} toevoegen`
      );
  }
}

setWidgetUiHooks({
  editModeChanged(on) {
    if (on) {
      if (!tray) build();
      updateSearchKey();
      render();
      setState("open");
    } else {
      setState("hidden");
    }
  },
  dragStarted(kind) {
    if (state === "hidden") return;
    stateBeforeDrag = state;
    setState("collapsed");
    tray?.classList.toggle("smpp-tray--remove", kind === "move");
  },
  dragEnded() {
    tray?.classList.remove("smpp-tray--remove", "smpp-tray--remove-hover");
    row
      ?.querySelectorAll(".smpp-tray-tile--dragging")
      .forEach((tile) => tile.classList.remove("smpp-tray-tile--dragging"));
    // Reopen so several widgets can be added in a row.
    if (stateBeforeDrag && widgetEditMode) setState(stateBeforeDrag);
    stateBeforeDrag = null;
  },
  layoutChanged() {
    updatePlacedStates();
  },
  themeChanged() {
    previews.clear();
    if (state === "open") {
      for (const tile of visibleTiles) {
        tile.querySelector(".smpp-tray-tile-preview")?.replaceChildren();
      }
      renderVisiblePreviews();
    }
  },
  removeZone() {
    return tray?.classList.contains("smpp-tray--remove") ? tray : null;
  },
  removeHoverChanged(on) {
    tray?.classList.toggle("smpp-tray--remove-hover", on);
  },
});
