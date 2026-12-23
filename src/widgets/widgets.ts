import {
  browser,
  fillObjectWithDefaults,
  getByPath,
  setByPath,
} from "../common/utils.js";
import { createButtonWithLabel } from "../main-features/appearance/ui.js";
import {
  editIconSvg,
  trashSvg,
  widgetGenericIcon,
  widgetSmartschoolIcon,
} from "../fixes-utils/svgs.js";
import { settingsWindow } from "../main-features/settings/main-settings.js";
import { loadQuickSettings } from "../main-features/settings/quick-settings.js";
import { createPreviewFrame } from "./widget-preview.js";

// The layout and drag system of the homepage widgets. The tray
// (widget-tray.ts) and the command bar (widget-command-bar.ts) are built on
// top of this through getWidgetCatalog(), addWidgetFromCatalog(),
// startNewWidgetDrag() and setWidgetUiHooks(); this file never imports them.

const PANNELIP_MARGIN_PX = 20;
// Height of an insertion point that isn't targeted, see core/widgets.css.
const INSERTION_POINT_PX = 4;
// How far past a widget's centre the cursor must go to move the drop spot.
const DROP_BUFFER_PX = 24;
const HIGHLIGHT_MS = 1000;

export type WidgetCategory =
  "school" | "travel" | "everyday" | "games" | "smartschool";

type PannelData = { widgets: string[] };
type WidgetLayout = { leftPannels: PannelData[]; rightPannels: PannelData[] };
type Offset = { x: number; y: number };
type WidgetDefinition = {
  template: WidgetBase;
  typeName: string;
  create: () => WidgetBase;
};

/** Something that can be added to the homepage: a widget type, or a
 * Smartschool block (which exists once). */
export type WidgetCatalogEntry = {
  /** The type name, or the block's widget name. */
  id: string;
  /** The registered template (for a block: the block's widget itself). Only
   * use it to read metadata and to create previews. */
  template: WidgetBase;
  unique: boolean;
};

/** Callbacks for the tray, which this file can't import. */
export type WidgetUiHooks = {
  editModeChanged?: (on: boolean) => void;
  dragStarted?: (kind: "move" | "new") => void;
  dragEnded?: () => void;
  layoutChanged?: () => void;
  themeChanged?: () => void;
  /** The element that removes a widget dropped on it, while dragging. */
  removeZone?: () => HTMLElement | null;
  removeHoverChanged?: (on: boolean) => void;
};

let uiHooks: WidgetUiHooks = {};

export function setWidgetUiHooks(hooks: WidgetUiHooks) {
  uiHooks = hooks;
}

let widgetSystemCreated = false;

export let widgetEditModeInit = false;
export let widgetEditMode = false;
export let widgets: WidgetBase[] = [];

const widgetDefinitions: WidgetDefinition[] = [];
const uniqueWidgets: WidgetBase[] = [];
const usedWidgetNames = new Set<string>();

let newsState = false; // Used for if the news state is changed before it could be created.

let widgetsContainer: HTMLElement | null = null;

export function registerWidget(
  widget: WidgetBase,
  options?: { unique?: boolean }
) {
  if (options?.unique) {
    widget.markUnique();
    uniqueWidgets.push(widget);
    widgets.push(widget);
    usedWidgetNames.add(widget.name);
    return;
  }

  const WidgetConstructor = widget.constructor as new () => WidgetBase;
  widget.markTemplate();
  widgetDefinitions.push({
    template: widget,
    typeName: widget.typeName,
    create: () => new WidgetConstructor(),
  });
}

function getDefinitionByType(typeName: string): WidgetDefinition | undefined {
  return widgetDefinitions.find(
    (definition) => definition.typeName === typeName
  );
}

function getDefinitionForName(name: string): WidgetDefinition | undefined {
  const typeName = name.includes("#") ? name.slice(0, name.indexOf("#")) : name;
  return getDefinitionByType(typeName);
}

function hasActiveWidgetOfType(typeName: string): boolean {
  return widgets.some((widget) => widget.typeName === typeName);
}

function allocateWidgetName(typeName: string): string {
  if (!hasActiveWidgetOfType(typeName) && !usedWidgetNames.has(typeName)) {
    return typeName;
  }
  let suffix = 1;
  while (usedWidgetNames.has(`${typeName}#${suffix}`)) {
    suffix++;
  }
  return `${typeName}#${suffix}`;
}

function createWidgetInstance(
  definition: WidgetDefinition,
  forcedName?: string
): WidgetBase {
  const widget = definition.create();
  const name = forcedName ?? allocateWidgetName(definition.typeName);
  widget.setInstanceName(name);
  widgets.push(widget);
  usedWidgetNames.add(name);
  return widget;
}

function removeActiveWidget(widget: WidgetBase) {
  const index = widgets.indexOf(widget);
  if (index !== -1) {
    widgets.splice(index, 1);
  }
  usedWidgetNames.delete(widget.name);
}

/** Everything the tray and command bar can list, in registration order. */
export function getWidgetCatalog(): WidgetCatalogEntry[] {
  return [
    ...widgetDefinitions.map((definition) => ({
      id: definition.typeName,
      template: definition.template,
      unique: false,
    })),
    ...uniqueWidgets.map((widget) => ({
      id: widget.name,
      template: widget,
      unique: true,
    })),
  ].filter((entry) => entry.template.category !== null);
}

function isPlaced(widget: WidgetBase): boolean {
  return widget.element.closest(".smpp-widget-pannel") !== null;
}

/** Whether a Smartschool block is already on the homepage. Other widgets can
 * be added any number of times. */
export function isCatalogEntryPlaced(entry: WidgetCatalogEntry): boolean {
  return entry.unique && isPlaced(entry.template);
}

function instantiate(entry: WidgetCatalogEntry): WidgetBase | null {
  if (entry.unique) return entry.template;
  const definition = getDefinitionByType(entry.id);
  return definition ? createWidgetInstance(definition) : null;
}

export class WidgetBase {
  element: HTMLElement;
  isActive: boolean;
  #content: HTMLElement | null;
  #removeButton: HTMLButtonElement;
  #settings: any = undefined;
  #instanceName: string | null = null;
  #isTemplate = false;
  #returnsToTray = false;

  constructor() {
    this.element = this.#createWidgetDiv();
    this.#removeButton = this.#createRemoveButton();
    this.isActive = false;
    this.#content = null;
  }

  createWidgetErrorContent(name: string): HTMLParagraphElement {
    let p = document.createElement("p");
    p.classList.add("smpp-error-widget");
    p.innerHTML =
      "<span>Probleem bij het laden van de widget: </span><code class='widgetName'></code><button>Reset widget</button>";
    const nameEl = p.querySelector<HTMLElement>(".widgetName");
    if (nameEl) {
      nameEl.innerText = name;
    }
    p.querySelector("button")?.addEventListener("click", async () => {
      this.clearWidgetSettings();
    });
    return p;
  }

  async clearWidgetSettings() {
    await browser.runtime.sendMessage({
      action: "setWidgetData",
      widget: this.name,
      data: this.defaultSettings(),
    });
    this.#settings = this.defaultSettings();
    console.log("Clearing", this.name, "'s settings");
    this.#content = null;
    await this.mount();
  }

  #createWidgetDiv() {
    let widgetDiv = document.createElement("div");
    widgetDiv.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      startMoveDrag(this, e.clientX, e.clientY);
    });
    widgetDiv.classList.add("smpp-widget");

    return widgetDiv;
  }

  // Shown in edit mode on hover and keyboard focus, see core/widgets.css.
  #createRemoveButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("smpp-widget-remove");
    button.setAttribute("aria-label", "Widget verwijderen");
    button.title = "Widget verwijderen";
    button.innerHTML = trashSvg;
    // Not a drag, and not the widget's own mousedown handlers.
    button.addEventListener("mousedown", (e) => e.stopPropagation());
    button.addEventListener("click", (e) => {
      e.stopPropagation();
      void removeWidget(this);
    });
    return button;
  }

  /** Creates the widget's content if it doesn't have it yet. */
  async mount() {
    if (this.#content !== null) {
      this.isActive = true;
      return;
    }

    let newContent: HTMLElement | undefined = undefined;
    try {
      this.element.classList.add(...this.frameClasses);
      await this.#loadSettings();
      newContent = await this.createContent();
      this.isActive = true;
    } catch (e) {
      console.error("Failed to create widget content");
      console.error(e);
      newContent = this.createWidgetErrorContent(this.name);
    }
    if (!newContent) {
      console.error(
        "createContent needs to return an html element. in widget impl"
      );
      newContent = this.createWidgetErrorContent(this.name);
    }
    newContent.classList.add("smpp-widget-content");
    this.element.dataset["widgetName"] = this.name;
    this.element.replaceChildren(newContent, this.#removeButton);
    this.#content = newContent;
  }

  // Swaps the widget's content for `content`. Use this instead of clearing
  // `this.element`, which also holds the widget's remove button.
  replaceContent(content: HTMLElement) {
    content.classList.add("smpp-widget-content");
    if (this.#content && this.#content.parentElement === this.element) {
      this.#content.replaceWith(content);
    } else {
      this.element.prepend(content);
    }
    this.#content = content;
    if (this.#removeButton.parentElement !== this.element) {
      this.element.appendChild(this.#removeButton);
    }
  }

  async addToPannel(pannel: HTMLElement) {
    await this.mount();
    pannel.appendChild(this.element);
    pannel.appendChild(createInsertionPointHTML(false));
  }

  /// Loads widget settings if needed.
  async #loadSettings() {
    if (this.#settings !== undefined) {
      return;
    }
    const settings = await browser.runtime.sendMessage({
      action: "getWidgetData",
      widget: this.name,
    });

    this.#settings = fillObjectWithDefaults(settings, this.defaultSettings());
  }

  // modifies a setting
  async setSetting(path: string, value: any) {
    await this.#loadSettings();
    setByPath(this.#settings, path, value);
    await browser.runtime.sendMessage({
      action: "setWidgetData",
      widget: this.name,
      data: this.#settings,
    });

    if (this.isActive) {
      await this.onSettingsChange();
    }
  }

  async getSetting(path: string) {
    await this.#loadSettings();
    return getByPath(this.#settings, path);
  }

  get settings(): any {
    if (this.#settings === undefined) {
      console.error(
        "Settings were not loaded before access. Don't use .settings outside of the widget. Call await widget.getSetting(path)"
      );
    }
    return this.#settings;
  }
  markTemplate() {
    this.#isTemplate = true;
  }

  markUnique() {
    this.#returnsToTray = true;
  }

  get isTemplate(): boolean {
    return this.#isTemplate;
  }

  get returnsToTray(): boolean {
    return this.#returnsToTray;
  }

  setInstanceName(name: string) {
    this.#instanceName = name;
    this.element.dataset["widgetName"] = name;
  }

  get typeName(): string {
    return this.constructor.name;
  }

  // Override us
  // Name of the widget. Unique for each placed widget. This is a storage key:
  // never rename a widget class, change displayName instead.
  get name(): string {
    return this.#instanceName ?? this.typeName;
  }
  // The category (tab) the widget is listed under. null: never listed.
  get category(): WidgetCategory | null {
    return "everyday";
  }
  // The name shown to users, in Dutch.
  get displayName(): string {
    return this.typeName;
  }
  // One short Dutch sentence, shown in the command bar.
  get description(): string {
    return "";
  }
  // Extra search terms, Dutch and English.
  get keywords(): string[] {
    return [];
  }
  // An SVG from fixes-utils/svgs.ts in the shared widget icon style.
  get icon(): string {
    return widgetGenericIcon;
  }
  // How the tray fits the preview in its tile: "crop" shows the top at the
  // shared scale and fades out the rest, "contain" scales it down to fit
  // entirely. Use "contain" for widgets that make no sense cropped.
  get previewFit(): "crop" | "contain" {
    return "crop";
  }
  // Classes for the widget's frame (the .smpp-widget element), e.g.
  // "smpp-widget-transparent". Also applied to the preview's frame.
  get frameClasses(): string[] {
    return [];
  }
  // Returns the default settings. (will be filled in so that you always get a valid settings object inside onSettingsChange )
  defaultSettings() {
    return {};
  }
  // (Required): Gets called when the content element of the widget needs to be
  // created (return html element). hier geen slow tasks doen aub
  async createContent(): Promise<any> {
    return;
  }
  // Returns the preview shown in the widget tray and the command bar: the
  // widget's real layout with fixed sample data. Build it with the same render
  // methods as createContent(), so it follows the widget when that changes.
  // It must have no side effects: no network requests, no storage writes, no
  // timers and no document-level listeners. It is called on the registered
  // template, so don't touch `this.element` or instance state either.
  createPreview(): HTMLElement | Promise<HTMLElement> {
    const placeholder = document.createElement("div");
    placeholder.classList.add("smpp-widget-preview-placeholder");
    placeholder.textContent = this.displayName;
    return placeholder;
  }
  // Gets called when the settings of the widget change.
  // Use this to update the widget content based on the new settings. (settings object is always valid based on the value returned by defaultSettings())
  async onSettingsChange() {}

  async onThemeChange() {}

  async onRemove() {}
}

class ErrorWidget extends WidgetBase {
  origWidgetName: string;

  constructor(origWidgetName: string) {
    super();
    this.origWidgetName = origWidgetName;
  }

  override get category() {
    return null;
  }

  override get name() {
    return this.origWidgetName;
  }

  override async createContent() {
    return this.createWidgetErrorContent(this.origWidgetName);
  }
}

class SmartschoolWidget extends WidgetBase {
  smContent: HTMLElement;

  constructor(content: HTMLElement) {
    super();
    this.smContent = content;
    this.smContent.classList.add("smpp-widget-smartschool");
  }

  override get category(): WidgetCategory {
    return "smartschool";
  }

  override get name() {
    return this.constructor.name + "-" + this.smContent.id;
  }

  // The block's own heading, e.g. "Nieuws".
  get #heading(): string {
    const heading = this.smContent.querySelector(
      ".homepage__block__top__title, h2, h3"
    );
    return heading?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  }

  override get displayName() {
    const heading = this.#heading;
    if (heading) return heading;
    // "homepage__block--student-support" -> "Student support"
    const readable = this.smContent.id
      .replace(/^homepage__block--/, "")
      .replace(/[-_]+/g, " ")
      .trim();
    return readable
      ? readable.charAt(0).toUpperCase() + readable.slice(1)
      : "Smartschool-blok";
  }

  override get description() {
    return "Een blok van de Smartschool-startpagina.";
  }

  override get keywords() {
    return ["smartschool", "blok", "block", this.#heading];
  }

  override get icon() {
    return widgetSmartschoolIcon;
  }

  override async createContent() {
    return this.smContent;
  }

  // The block exists once, so the preview is a copy without ids or scripts.
  override createPreview() {
    const copy = this.smContent.cloneNode(true) as HTMLElement;
    for (const element of [copy, ...copy.querySelectorAll("*")]) {
      element.removeAttribute("id");
      for (const attribute of [...element.attributes]) {
        if (attribute.name.startsWith("on")) {
          element.removeAttribute(attribute.name);
        }
      }
    }
    copy.querySelectorAll("script, iframe").forEach((node) => node.remove());
    return copy;
  }
}

// ---------------------------------------------------------------------------
// Dragging

type Drag = {
  /** "move": a placed widget. "new": a widget from the tray or command bar,
   * which only becomes a widget instance when it's dropped on a panel. */
  kind: "move" | "new";
  /** The element following the cursor: the widget, or a preview of it. */
  element: HTMLElement;
  widget: WidgetBase | null;
  entry: WidgetCatalogEntry | null;
  offset: Offset;
  sourceInsertionPoint: Element | null;
  targetInsertionPoint: Element | null;
  overRemoveZone: boolean;
};

let curDrag: Drag | null = null;

export function isDraggingWidget(): boolean {
  return curDrag !== null;
}

// The drop gap's size, see the drop indicator in core/widgets.css. Not
// rounded: a fraction of a pixel off makes the widgets below jump on drop.
function setDropGapSize(height: number) {
  document.body.style.setProperty("--smpp-drop-gap", `${height}px`);
  // All panels are equally wide; a new one will be too.
  const pannel = widgetsContainer?.querySelector(".smpp-widget-pannel");
  if (pannel) {
    document.body.style.setProperty(
      "--smpp-drop-pannel",
      `${pannel.getBoundingClientRect().width}px`
    );
  }
  // Without panels it keeps the width a removed one had (startMoveDrag).
}

/** Runs `change` with transitions off for `element`, for a size change
 * that must not animate. */
function withoutTransition(element: Element | null, change: () => void) {
  if (!(element instanceof HTMLElement)) {
    change();
    return;
  }
  element.style.transition = "none";
  change();
  void element.offsetHeight;
  element.style.removeProperty("transition");
}

function beginDrag(
  drag: Drag,
  left: number,
  top: number,
  width: number,
  height?: number
) {
  curDrag = drag;
  const el = drag.element;
  document.body.classList.add("smpp-widget-dragging-something");
  el.style.width = width + "px";
  el.style.left = left + "px";
  el.style.top = top + "px";
  el.style.setProperty(
    "transform-origin",
    `${drag.offset.x}px ${drag.offset.y}px`
  );
  el.classList.add("smpp-widget-dragging");
  document.body.appendChild(el);
  setDropGapSize(height ?? el.getBoundingClientRect().height);
  // A picked-up widget leaves exactly its own space behind: no animation.
  withoutTransition(drag.sourceInsertionPoint, () =>
    targetInsertionPoint(drag.sourceInsertionPoint)
  );
  uiHooks.dragStarted?.(drag.kind);
}

function startMoveDrag(widget: WidgetBase, grabX: number, grabY: number) {
  if (!widgetEditMode || curDrag || !isPlaced(widget)) {
    return;
  }
  const el = widget.element;
  const rect = el.getBoundingClientRect();
  // The insertion point below the widget goes, the one above stays as the
  // place it came from.
  let sourceIp = el.previousElementSibling;
  el.nextElementSibling?.remove();

  // The only widget of its panel: the panel goes right away, and the place
  // it came from is the spot between the panels, shown as a new-panel gap of
  // the same width. Otherwise the empty panel would stay while a new panel
  // is offered next to it, two gaps for one spot. Dropping or cancelling
  // there makes the panel again.
  const pannel = el.parentElement;
  const before = pannel?.previousElementSibling;
  if (
    pannel?.classList.contains("smpp-widget-pannel") &&
    pannel.querySelectorAll(":scope > .smpp-widget").length === 1 &&
    before?.classList.contains("smpp-widget-insertion-point-pannel")
  ) {
    document.body.style.setProperty(
      "--smpp-drop-pannel",
      `${pannel.getBoundingClientRect().width}px`
    );
    // Its insertion point after it goes with it, like removePannelIfEmpty.
    pannel.nextElementSibling?.remove();
    pannel.remove();
    sourceIp = before;
  }

  beginDrag(
    {
      kind: "move",
      element: el,
      widget,
      entry: null,
      offset: { x: grabX - rect.left, y: grabY - rect.top },
      sourceInsertionPoint: sourceIp,
      targetInsertionPoint: null,
      overRemoveZone: false,
    },
    rect.left,
    rect.top,
    rect.width,
    // Measured in the panel, before it moves to <body>.
    rect.height
  );
}

/**
 * Starts dragging a new widget from the tray or command bar. `ghost` is a
 * preview frame of it at real size (createPreviewFrame); one is made when it's
 * left out. Needs edit mode.
 */
export async function startNewWidgetDrag(
  entry: WidgetCatalogEntry,
  grabX: number,
  grabY: number,
  ghost?: HTMLElement
) {
  if (!widgetEditMode || curDrag || isCatalogEntryPlaced(entry)) {
    return;
  }
  const element = ghost ?? (await createPreviewFrame(entry.template));
  if (curDrag || !widgetEditMode) return;
  const width = widgetFrameWidth();
  const offset: Offset = { x: Math.min(width / 2, 120), y: 24 };
  beginDrag(
    {
      kind: "new",
      element,
      widget: null,
      entry,
      offset,
      sourceInsertionPoint: null,
      targetInsertionPoint: null,
      overRemoveZone: false,
    },
    grabX - offset.x,
    grabY - offset.y,
    width
  );
  // The move that started this drag already passed the panels' hover
  // handlers (before there was a drag): replay it so a quick drop that
  // follows right away still has a target.
  document.elementFromPoint(grabX, grabY)?.dispatchEvent(
    new MouseEvent("mousemove", {
      clientX: grabX,
      clientY: grabY,
      bubbles: true,
    })
  );
}

/** The width of a widget on a panel, which is also the preview width. */
export function widgetFrameWidth(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(
    "--smpp-widget-width"
  );
  return parseFloat(value) || 300;
}

function setRemoveHover(on: boolean) {
  if (!curDrag || curDrag.overRemoveZone === on) return;
  curDrag.overRemoveZone = on;
  curDrag.element.classList.toggle("smpp-widget-delete", on);
  if (on) targetInsertionPoint(null);
  uiHooks.removeHoverChanged?.(on);
}

function onDragMove(e: MouseEvent) {
  const drag = curDrag;
  if (!drag) return;
  drag.element.style.left = e.clientX - drag.offset.x + "px";
  drag.element.style.top = e.clientY - drag.offset.y + "px";

  const zone = uiHooks.removeZone?.();
  const zoneRect = zone?.getBoundingClientRect();
  const overZone =
    !!zoneRect &&
    e.clientX >= zoneRect.left &&
    e.clientX <= zoneRect.right &&
    e.clientY >= zoneRect.top &&
    e.clientY <= zoneRect.bottom;
  // Only a placed widget can be removed; a new one just isn't added.
  setRemoveHover(overZone && drag.kind === "move");
  if (overZone) {
    targetInsertionPoint(null);
    return;
  }

  // Outside the panels: no target. A new widget is then cancelled, a placed
  // one goes back where it came from.
  const bounds = widgetsContainer?.getBoundingClientRect();
  if (
    !bounds ||
    e.clientX < bounds.left ||
    e.clientX > bounds.right ||
    e.clientY < bounds.top ||
    e.clientY > bounds.bottom
  ) {
    targetInsertionPoint(null);
  }
}

async function finishDrag(cancel: boolean) {
  const drag = curDrag;
  if (!drag) {
    return;
  }
  curDrag = null;

  const el = drag.element;
  el.classList.remove("smpp-widget-dragging", "smpp-widget-delete");
  el.style.cssText = "";
  const targetIp = drag.targetInsertionPoint;
  // The open gap stays exactly as it is until the widget is in its place,
  // then goes at once: otherwise it closes (animated) while the widget opens
  // the same space again, and everything below moves twice.
  const releaseGap = holdGap(targetIp);
  targetIp?.classList.remove("smpp-widget-insertion-point-targeted");
  document.body.classList.remove("smpp-widget-dragging-something");
  const sourcePannel = drag.sourceInsertionPoint?.parentElement ?? null;

  if (drag.kind === "move" && drag.widget) {
    if (!cancel && drag.overRemoveZone) {
      releaseGap();
      uiHooks.dragEnded?.();
      await removeWidget(drag.widget, sourcePannel);
      return;
    }
    // Cancelled or dropped outside the panels: back to where it came from.
    const target = !cancel && targetIp ? targetIp : drag.sourceInsertionPoint;
    if (target) {
      await placeAt(target, drag.widget);
    }
    releaseGap();
    if (sourcePannel) removePannelIfEmpty(sourcePannel);
    uiHooks.dragEnded?.();
    await saveWidgets();
    uiHooks.layoutChanged?.();
    return;
  }

  // A new widget: only now does it become an instance. Cancelling creates
  // nothing, so no stored data is touched.
  el.remove();
  uiHooks.dragEnded?.();
  if (cancel || drag.overRemoveZone || !targetIp || !drag.entry) {
    releaseGap();
    return;
  }
  const widget = instantiate(drag.entry);
  if (!widget) {
    releaseGap();
    return;
  }
  await placeAt(targetIp, widget);
  releaseGap();
  await saveWidgets();
  widgetAdded(widget);
}

const HELD_GAP_PROPERTIES = [
  "min-height",
  "max-height",
  "min-width",
  "max-width",
  "margin",
] as const;

/** Freezes a targeted insertion point at its current size (its CSS only
 * applies during a drag). The returned function removes the gap instantly. */
function holdGap(ip: Element | null): () => void {
  if (!(ip instanceof HTMLElement)) return () => {};
  const style = getComputedStyle(ip);
  const values = HELD_GAP_PROPERTIES.map((name) =>
    style.getPropertyValue(name)
  );
  ip.style.transition = "none";
  HELD_GAP_PROPERTIES.forEach((name, i) =>
    ip.style.setProperty(name, values[i] ?? "")
  );
  return () => {
    ip.style.transition = "none";
    HELD_GAP_PROPERTIES.forEach((name) => ip.style.removeProperty(name));
    void ip.offsetHeight; // apply without a transition
    ip.style.removeProperty("transition");
  };
}

/** Puts `widget` right after insertion point `ip`. An insertion point
 * between panels gets a new panel. */
async function placeAt(ip: Element, widget: WidgetBase) {
  let target: Element | null = ip;
  if (ip.classList.contains("smpp-widget-insertion-point-pannel")) {
    const pannelContainer = ip.parentElement;
    const pannel = await createPannelHTML({ widgets: [] });
    if (pannelContainer) {
      pannelContainer.insertBefore(
        createInsertionPointHTML(true),
        ip.nextElementSibling
      );
      pannelContainer.insertBefore(pannel, ip.nextElementSibling);
    }
    target = pannel.firstElementChild;
  }

  const targetPannel = target?.parentElement;
  if (!target || !targetPannel) return;
  targetPannel.style.display = "block";
  targetPannel.insertBefore(
    createInsertionPointHTML(),
    target.nextElementSibling
  );
  targetPannel.insertBefore(widget.element, target.nextElementSibling);
  await widget.mount();
}

function removePannelIfEmpty(pannel: Element) {
  if (!pannel.classList.contains("smpp-widget-pannel")) return;
  if (pannel.querySelector(":scope > .smpp-widget")) return;
  // The insertion point after the panel goes with it.
  pannel.nextElementSibling?.remove();
  pannel.remove();
}

/**
 * Removes a placed widget. Used by the remove button and by dropping a widget
 * on the tray. A Smartschool block goes back to the tray; every other widget
 * loses its stored data.
 */
export async function removeWidget(
  widget: WidgetBase,
  pannel: Element | null = widget.element.parentElement
) {
  if (widget.element.parentElement?.classList.contains("smpp-widget-pannel")) {
    // Its insertion point goes with it.
    widget.element.nextElementSibling?.remove();
  }
  widget.element.remove();
  await widget.onRemove();
  widget.isActive = false;
  if (!widget.returnsToTray) {
    removeActiveWidget(widget);
    await browser.runtime.sendMessage({
      action: "deleteWidgetData",
      widget: widget.name,
    });
  }
  if (pannel) removePannelIfEmpty(pannel);
  await saveWidgets();
  uiHooks.layoutChanged?.();
}

function widgetAdded(widget: WidgetBase) {
  uiHooks.layoutChanged?.();
  document.dispatchEvent(
    new CustomEvent("smpp-widget-added", { detail: { name: widget.name } })
  );
}

function animationsEnabled(): boolean {
  return (
    document.body.classList.contains("enableAnimations") &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Scrolls a placed widget into view and highlights it for a moment. */
export function revealWidget(widget: WidgetBase) {
  const el = widget.element;
  el.scrollIntoView({
    block: "nearest",
    behavior: animationsEnabled() ? "smooth" : "auto",
  });
  el.classList.remove("smpp-widget-highlight");
  // Restart the highlight when it's already showing.
  void el.offsetWidth;
  el.classList.add("smpp-widget-highlight");
  setTimeout(() => el.classList.remove("smpp-widget-highlight"), HIGHLIGHT_MS);
}

function getPannels(): HTMLElement[] {
  if (!widgetsContainer) return [];
  return [
    ...widgetsContainer.querySelectorAll<HTMLElement>(
      ":scope > .smpp-widget-pannel"
    ),
  ];
}

// The panel whose widgets are the shortest together (not the panel's own
// height, which is the full scroll area). The first one wins a tie. Without
// panels, a new one is made right of the news.
async function getShortestPannel(): Promise<HTMLElement | null> {
  let best: HTMLElement | null = null;
  let bestHeight = Infinity;
  for (const pannel of getPannels()) {
    let height = 0;
    for (const child of pannel.querySelectorAll<HTMLElement>(
      ":scope > .smpp-widget"
    )) {
      height += child.offsetHeight;
    }
    if (height < bestHeight) {
      best = pannel;
      bestHeight = height;
    }
  }
  if (best || !widgetsContainer) return best;

  const news = widgetsContainer.querySelector(":scope > .smpp-news-container");
  const ip = news?.nextElementSibling;
  if (!ip) return null;
  const pannel = await createPannelHTML({ widgets: [] });
  widgetsContainer.insertBefore(createInsertionPointHTML(true), ip.nextSibling);
  widgetsContainer.insertBefore(pannel, ip.nextSibling);
  return pannel;
}

/**
 * Adds a widget without dragging: at the bottom of the shortest panel, then
 * scrolls to it and highlights it. A Smartschool block that is already placed
 * is only revealed. Works in and outside edit mode.
 */
export async function addWidgetFromCatalog(entry: WidgetCatalogEntry) {
  if (isCatalogEntryPlaced(entry)) {
    revealWidget(entry.template);
    return;
  }
  const pannel = await getShortestPannel();
  if (!pannel) return;
  const widget = instantiate(entry);
  if (!widget) return;
  pannel.style.display = "block";
  await widget.addToPannel(pannel);
  await saveWidgets();
  widgetAdded(widget);
  revealWidget(widget);
}

// ---------------------------------------------------------------------------
// Drop targets

function targetInsertionPoint(target: Element | null) {
  if (!curDrag) {
    return;
  }
  if (target !== curDrag.targetInsertionPoint) {
    curDrag.targetInsertionPoint?.classList.remove(
      "smpp-widget-insertion-point-targeted"
    );
    curDrag.targetInsertionPoint = target;
    curDrag.targetInsertionPoint?.classList.add(
      "smpp-widget-insertion-point-targeted"
    );
  }
}

function onPannelHover(pannel: HTMLElement, e: MouseEvent) {
  if (!widgetEditMode || !curDrag || curDrag.overRemoveZone) {
    return;
  }

  const bounds = pannel.getBoundingClientRect();
  if (e.clientX < bounds.left + PANNELIP_MARGIN_PX) {
    targetInsertionPoint(pannel.previousElementSibling);
    return;
  }
  if (e.clientX > bounds.right - PANNELIP_MARGIN_PX) {
    targetInsertionPoint(pannel.nextElementSibling);
    return;
  }

  // Work in the "rest" layout: where every widget would be with all gaps
  // closed. Each insertion point above the cursor that is open (or still
  // opening or closing) is taken out with its live height, so this stays
  // right while the gaps animate. A cursor inside an open gap counts as
  // being on that gap.
  const current = curDrag.targetInsertionPoint;
  let y = e.clientY;
  let shift = 0; // how much the open gaps above push the next child down
  let currentIndex: number | null = null;
  const widgets: { center: number; height: number; next: Element | null }[] =
    [];
  for (const child of pannel.children) {
    const rect = child.getBoundingClientRect();
    if (child.classList.contains("smpp-widget-insertion-point")) {
      const extra = Math.max(0, rect.height - INSERTION_POINT_PX);
      if (child === current) currentIndex = widgets.length;
      if (e.clientY >= rect.bottom) {
        y -= extra;
      } else if (e.clientY > rect.top && extra > 0) {
        // Inside this gap: right where it is in the rest layout.
        y = rect.top - shift + INSERTION_POINT_PX / 2;
      }
      shift += extra;
      continue;
    }
    if (!child.classList.contains("smpp-widget")) continue;
    widgets.push({
      center: rect.top - shift + rect.height / 2,
      height: rect.height,
      next: child.nextElementSibling,
    });
  }

  // Leaving the current spot takes passing a widget's centre by a margin, so
  // there's no single line where the target flips back and forth.
  let count = 0;
  widgets.forEach((widget, index) => {
    const buffer =
      currentIndex === null ? 0 : Math.min(DROP_BUFFER_PX, widget.height / 4);
    const threshold =
      currentIndex !== null && index < currentIndex
        ? widget.center - buffer
        : widget.center + buffer;
    if (y > threshold) count = index + 1;
  });
  const target =
    count === 0 ? pannel.firstElementChild : (widgets[count - 1]?.next ?? null);
  targetInsertionPoint(target);
}

function onPannelInsertionPointHover(e: MouseEvent) {
  if (!widgetEditMode || !curDrag || curDrag.overRemoveZone) {
    return;
  }
  targetInsertionPoint(e.currentTarget as Element | null);
}

function onCenterHover(div: HTMLElement, e: MouseEvent) {
  if (!widgetEditMode || !curDrag || curDrag.overRemoveZone) {
    return;
  }
  const bounds = div.getBoundingClientRect();
  if (e.clientX < (bounds.right - bounds.left) / 2 + bounds.left) {
    targetInsertionPoint(div.previousElementSibling);
  } else {
    targetInsertionPoint(div.nextElementSibling);
  }
}

function createInsertionPointHTML(pannel = false): HTMLElement {
  let ipoint = document.createElement("div");
  ipoint.classList.add("smpp-widget-insertion-point");
  if (pannel) {
    ipoint.classList.add("smpp-widget-insertion-point-pannel");
    ipoint.addEventListener("mouseenter", onPannelInsertionPointHover);
  }
  return ipoint;
}

async function createPannelHTML(pannel: PannelData): Promise<HTMLElement> {
  let pannelDiv = document.createElement("div");
  pannelDiv.addEventListener("mousemove", (e) => onPannelHover(pannelDiv, e));
  pannelDiv.classList.add("smpp-widget-pannel");
  pannelDiv.appendChild(createInsertionPointHTML());

  for (let widgetName of pannel.widgets) {
    let widget = getWidgetByName(widgetName);
    if (!widget) {
      const definition = getDefinitionForName(widgetName);
      if (definition) {
        widget = createWidgetInstance(definition, widgetName);
      } else {
        console.error("Widget " + widgetName + " doesn't exist.");
        widget = new ErrorWidget(widgetName);
        widgets.push(widget);
        usedWidgetNames.add(widget.name);
      }
    }
    await widget.addToPannel(pannelDiv);
  }
  return pannelDiv;
}

async function createWidgetsContainerHTML(
  widgetData: WidgetLayout,
  newsContent: HTMLElement,
  news: boolean
): Promise<HTMLElement> {
  let widgetsContainer = document.createElement("div");
  widgetsContainer.classList.add("smpp-widgets-container");

  widgetsContainer.appendChild(createInsertionPointHTML(true));

  async function createAppendPannel(pannel: PannelData) {
    let pannelDiv = await createPannelHTML(pannel);
    widgetsContainer.appendChild(pannelDiv);
    widgetsContainer.appendChild(createInsertionPointHTML(true));
  }
  for (let pannel of widgetData.leftPannels) {
    await createAppendPannel(pannel);
  }

  let newsDiv = document.createElement("div");
  newsDiv.classList.add("smpp-news-container");
  newsDiv.addEventListener("mousemove", (e) => onCenterHover(newsDiv, e));
  newsContent.id = "smpp-news-content";
  newsContent.className = "";

  if (news) {
    newsDiv.classList.add("show-news");
  }
  newsDiv.appendChild(newsContent);
  widgetsContainer.appendChild(newsDiv);

  widgetsContainer.appendChild(createInsertionPointHTML(true));
  for (let pannel of widgetData.rightPannels) {
    await createAppendPannel(pannel);
  }

  return widgetsContainer;
}

export function updateNews(value: boolean) {
  newsState = value;
  const newsCon = document.querySelector(".smpp-news-container");
  if (newsCon) {
    value
      ? newsCon.classList.add("show-news")
      : newsCon.classList.remove("show-news");
  }
}

function setNewsEditMode(value: boolean) {
  const newsCon = document.querySelector(".smpp-news-container");
  const editor = document.querySelector<HTMLElement>(".smpp-news-editor");
  if (editor) {
    editor.style.display = value ? "" : "none";
  }

  const button = document.querySelector<HTMLInputElement>(
    "#smpp-widget-news-toggle"
  );
  if (button) {
    button.checked = newsState;
  }

  if (value) {
    newsCon?.classList.add("smpp-news-editmode");
  } else {
    newsCon?.classList.remove("smpp-news-editmode");
  }
}
function initNewsEditMode() {
  const div = document.createElement("div");
  div.classList.add("smpp-news-editor");

  const button = createButtonWithLabel(
    "smpp-widget-news-toggle",
    "Nieuws tonen"
  );
  button.addEventListener("change", async (e) => {
    const input = e.target as HTMLInputElement | null;
    if (!input) {
      return;
    }
    updateNews(input.checked);
    await browser.runtime.sendMessage({
      action: "setSetting",
      name: "appearance.news",
      data: input.checked,
    });
    await settingsWindow?.loadPage();
    await loadQuickSettings();
  });
  div.appendChild(button);
  document.querySelector(".smpp-news-container")?.appendChild(div);

  setNewsEditMode(false);
}

// Notify the widget system about a theme change
export async function widgetSystemNotifyThemeChange() {
  for (let widget of widgets) {
    await widget.onThemeChange();
  }
  uiHooks.themeChanged?.();
}

export async function createWidgetSystem() {
  let container = document.getElementById("container");
  if (!container) {
    return false;
  }

  // extract dingetjes
  let news = document.getElementById("centercontainer");
  if (!news) {
    console.error(`"centercontainer" doesn't exist`);
    return false;
  }
  let widgetData: WidgetLayout = await browser.runtime.sendMessage({
    action: "getWidgetLayout",
  });
  console.log("Applying widgets with data: \n", widgetData);
  let setDefaults = false;
  if (!widgetData) {
    setDefaults = true;
    widgetData = {
      leftPannels: [{ widgets: [] }],
      rightPannels: [{ widgets: [] }],
    };
  }

  // Create smartschool default widgets
  for (let smWidget of document.querySelectorAll<HTMLElement>(
    "#rightcontainer .homepage__block"
  )) {
    let wName = "SmartschoolWidget-" + smWidget.id;
    registerWidget(new SmartschoolWidget(smWidget), { unique: true });
    if (setDefaults) {
      widgetData.rightPannels[0]?.widgets.push(wName);
    }
  }
  for (let smWidget of document.querySelectorAll<HTMLElement>(
    "#leftcontainer .homepage__block"
  )) {
    let wName = "SmartschoolWidget-" + smWidget.id;
    registerWidget(new SmartschoolWidget(smWidget), { unique: true });
    if (setDefaults) {
      widgetData.leftPannels[0]?.widgets.push(wName);
    }
  }
  if (setDefaults) {
    widgetData.rightPannels[0]?.widgets.unshift("TutorialWidget");
  }

  const containerEl = await createWidgetsContainerHTML(
    widgetData,
    news,
    newsState
  );
  widgetsContainer = containerEl;

  container.innerHTML = "";
  container.appendChild(containerEl);

  widgetSystemCreated = true;
  return true;
}

async function saveWidgets() {
  if (!widgetsContainer) {
    return;
  }
  let widgetData: WidgetLayout = { leftPannels: [], rightPannels: [] };
  let onLeftPannels = true;
  for (let pan of widgetsContainer.children) {
    if (pan.classList.contains("smpp-widget-insertion-point")) {
      continue;
    }
    if (pan.classList.contains("smpp-news-container")) {
      onLeftPannels = false;
      continue;
    }
    let pannelData: PannelData = { widgets: [] };
    for (let wid of pan.children) {
      if (wid.classList.contains("smpp-widget-insertion-point")) {
        continue;
      }
      const widgetName = (wid as HTMLElement).dataset["widgetName"];
      if (widgetName) {
        pannelData.widgets.push(widgetName);
      }
    }

    if (onLeftPannels) {
      widgetData.leftPannels.push(pannelData);
    } else {
      widgetData.rightPannels.push(pannelData);
    }
  }
  await browser.runtime.sendMessage({
    action: "setWidgetLayout",
    layout: widgetData,
  });
}

function splitWidgetNameAndSettingPath(path: string): [string, string] {
  const index = path.indexOf(".");
  const widgetName = path.slice(0, index);
  const settingPath = path.slice(index + 1);
  return [widgetName, settingPath];
}

// Gets a widget by its unique name.
// Use shorthands: setWidgetSetting/getWidgetSetting to set and get settings of a widget
function getWidgetByName(name: string): WidgetBase | null {
  for (let widget of widgets) {
    if (widget.name == name) {
      return widget;
    }
  }
  return null;
}

async function getTypeWidgetSetting(
  definition: WidgetDefinition,
  settingPath: string
) {
  const instances = widgets.filter(
    (widget) => widget.typeName === definition.typeName
  );
  const primary =
    instances.find((widget) => widget.name === definition.typeName) ??
    instances[0];
  if (primary) {
    return await primary.getSetting(settingPath);
  }

  const stored = await browser.runtime.sendMessage({
    action: "getWidgetData",
    widget: definition.typeName,
  });
  const settings = fillObjectWithDefaults(
    stored,
    definition.template.defaultSettings()
  );
  return getByPath(settings, settingPath);
}

async function setTypeWidgetSetting(
  definition: WidgetDefinition,
  settingPath: string,
  value: any
) {
  const instances = widgets.filter(
    (widget) => widget.typeName === definition.typeName
  );
  for (const widget of instances) {
    await widget.setSetting(settingPath, value);
  }

  if (!instances.some((widget) => widget.name === definition.typeName)) {
    const stored = await browser.runtime.sendMessage({
      action: "getWidgetData",
      widget: definition.typeName,
    });
    const settings = fillObjectWithDefaults(
      stored,
      definition.template.defaultSettings()
    );
    setByPath(settings, settingPath, value);
    await browser.runtime.sendMessage({
      action: "setWidgetData",
      widget: definition.typeName,
      data: settings,
    });
  }
}

// Get the value of a widget setting.
// path is: WidgetName.SettingsPath. The widget name can be a type name (for
// all copies) or the unique name of one placed widget.
export async function getWidgetSetting(path: string) {
  const [widgetName, settingPath] = splitWidgetNameAndSettingPath(path);
  const definition = getDefinitionByType(widgetName);
  if (definition) {
    return await getTypeWidgetSetting(definition, settingPath);
  }
  const widget = getWidgetByName(widgetName);
  if (!widget) {
    console.error(`Widget "${widgetName}" doesn't exist.`);
    return undefined;
  }
  return await widget.getSetting(settingPath);
}

// Set the value of a widget setting.
// path is: WidgetName.SettingsPath. The widget name can be a type name (for
// all copies) or the unique name of one placed widget.
export async function setWidgetSetting(path: string, value: any) {
  const [widgetName, settingPath] = splitWidgetNameAndSettingPath(path);
  const definition = getDefinitionByType(widgetName);
  if (definition) {
    await setTypeWidgetSetting(definition, settingPath, value);
    return;
  }

  const widget = getWidgetByName(widgetName);
  if (!widget) {
    console.error(`Widget "${widgetName}" doesn't exist.`);
    return;
  }
  await widget.setSetting(settingPath, value);
}

export async function setEditMode(value: boolean) {
  if (value && !widgetEditModeInit) {
    console.error(
      "Widget edit mode has not been initalized. setEditMode(true) has been called. (call initWidgetEditMode first) (This is a bug)"
    );
  }
  if (value === widgetEditMode) {
    return;
  }

  if (!value && curDrag) {
    await finishDrag(true);
  }
  widgetEditMode = value;
  setNewsEditMode(value);
  document.body.classList.toggle("smpp-widget-edit-mode", value);
  uiHooks.editModeChanged?.(value);
}

export function initWidgetEditMode() {
  if (widgetEditModeInit) {
    return;
  }

  if (!widgetSystemCreated) {
    console.error(
      "Widget system has not been created yet. But initWidgetEditMode has been called"
    );
    return;
  }
  widgetEditModeInit = true;

  initNewsEditMode();

  document.addEventListener("mouseup", async () => {
    if (curDrag) {
      await finishDrag(false);
    }
  });

  document.addEventListener("mousemove", onDragMove);
}

export function createWidgetEditModeButton() {
  let btn = document.createElement("button");
  btn.classList.add("topnav__btn");
  btn.classList.add("smpp-button");
  btn.id = "smpp-widget-edit-mode-btn";
  btn.addEventListener("click", async () => {
    await setEditMode(!widgetEditMode);
  });
  btn.innerHTML = editIconSvg;
  btn.title = "Ga in/uit edit mode om de positie van je widgets te veranderen.";

  return btn;
}
