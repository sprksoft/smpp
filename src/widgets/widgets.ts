import {
  browser,
  fillObjectWithDefaults,
  getByPath,
  setByPath,
} from "../common/utils.js";
import { createButtonWithLabel } from "../main-features/appearance/ui.js";
import { liteMode } from "../main-features/main.js";
import { doneSvg, editIconSvg } from "../fixes-utils/svgs.js";
import { settingsWindow } from "../main-features/settings/main-settings.js";
import { loadQuickSettings } from "../main-features/settings/quick-settings.js";
const PANNELIP_MARGIN_PX = 20;

type PannelData = { widgets: string[] };
type WidgetLayout = { leftPannels: PannelData[]; rightPannels: PannelData[] };
type Offset = { x: number; y: number };
type WidgetDefinition = {
  template: WidgetBase;
  typeName: string;
  create: () => WidgetBase;
};

let widgetSystemCreated = false;

export let widgetEditModeInit = false;
export let widgetEditMode = false;
export let widgets: WidgetBase[] = [];

const widgetDefinitions: WidgetDefinition[] = [];
const uniqueWidgets: WidgetBase[] = [];
const usedWidgetNames = new Set<string>();

let hoveringBag = false;
let newsState = false; // Used for if the news state is changed before it could be created.
// The widget drag info of the widget currently being dragged.

let curDragInfo: WidgetDragInfo | null = null;

let widgetsContainer: HTMLElement | null = null;
let widgetBag: HTMLElement | null = null;
let widgetBagHandle: HTMLElement | null = null;
let doneButton: HTMLButtonElement | null = null;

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

function getDefinitionByTemplate(template: WidgetBase) {
  return widgetDefinitions.find(
    (definition) => definition.template === template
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

class WidgetDragInfo {
  offset: Offset;
  widget: WidgetBase;
  sourceInsertionPoint: Element | null;
  targetInsertionPoint: Element | null;

  constructor(
    widget: WidgetBase,
    sourceInsertionPoint: Element | null,
    offset: Offset
  ) {
    this.widget = widget;
    this.sourceInsertionPoint = sourceInsertionPoint;
    this.targetInsertionPoint = null;
    this.offset = offset;
  }
}

export class WidgetBase {
  element: HTMLElement;
  isActive: boolean;
  #content: HTMLElement | null;
  #preview: boolean;
  #bagPlaceHolder: HTMLElement | null = null;
  #bagGroup: HTMLElement | null = null;
  #aboutToDel: boolean;
  #settings: any = undefined;
  #instanceName: string | null = null;
  #isTemplate = false;
  #movesToBag = false;

  constructor() {
    this.element = this.#createWidgetDiv();
    this.isActive = false;
    this.#content = null;
    this.#preview = false;
    this.#aboutToDel = false;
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
    this.#setPreview(false);
  }

  #createWidgetDiv() {
    let widgetDiv = document.createElement("div");
    widgetDiv.addEventListener("mousedown", (e) => {
      this.startDragging(e.clientX, e.clientY);
    });
    widgetDiv.classList.add("smpp-widget");

    return widgetDiv;
  }

  async #intoBag() {
    if (this.element.parentElement == this.#bagGroup) {
      return;
    }

    if (this.#bagPlaceHolder && this.#bagGroup) {
      this.#bagGroup.insertBefore(this.element, this.#bagPlaceHolder);
      this.#bagPlaceHolder.remove();
    } else {
      this.element.remove();
    }
    await this.#setPreview(true);
  }

  async #setPreview(preview: boolean) {
    if (this.#preview == preview && this.#content !== null) {
      return;
    }

    let newContent: HTMLElement | undefined = undefined;
    try {
      if (preview) {
        this.element.classList.remove("smpp-widget-transparent");
        this.element.classList.add("smpp-widget-preview");
        newContent = await this.createPreview();
      } else {
        this.element.classList.remove("smpp-widget-preview");

        await this.#loadSettings();

        newContent = await this.createContent();
        this.isActive = true;
      }
    } catch (e) {
      console.error("Failed to create widget content");
      console.error(e);
      newContent = this.createWidgetErrorContent(this.name);
    }
    if (!newContent) {
      console.error(
        "createContent and createPreview method's needs to return an html object. in widget impl"
      );
      newContent = this.createWidgetErrorContent(this.name);
    }
    this.#content?.remove();
    newContent.classList.add("smpp-widget-content");
    this.element.dataset["widgetName"] = this.name;
    this.element.innerHTML = "";
    this.element.appendChild(newContent);
    this.#content = newContent;
    this.#preview = preview;
  }

  async createIfNotExist() {
    if (!this.#content) {
      await this.#intoBag();
    }
  }

  async setBagPlaceHolder(group: HTMLElement, placeholder: HTMLElement) {
    this.#bagPlaceHolder = placeholder;
    this.#bagGroup = group;
  }

  async addToPannel(pannel: HTMLElement) {
    await this.#setPreview(false);
    pannel.appendChild(this.element);
    pannel.appendChild(createInsertionPointHTML(false));
  }

  aboutToDel(value: boolean) {
    this.#aboutToDel = value;
    if (value) {
      this.element.classList.add("smpp-widget-delete");
    } else {
      this.element.classList.remove("smpp-widget-delete");
    }
  }

  dragMove(x: number, y: number) {
    if (!curDragInfo || curDragInfo.widget != this) {
      return;
    }

    let el = this.element;
    let offset = curDragInfo.offset;
    el.style.left = x - offset.x + "px";
    el.style.top = y - offset.y + "px";
  }

  async drop(cancel = false) {
    if (!curDragInfo || curDragInfo.widget != this) {
      return;
    }

    let el = this.element;
    el.classList.remove("smpp-widget-dragging");
    el.style.cssText = "";

    let sourceIp = curDragInfo.sourceInsertionPoint;
    let targetIp = curDragInfo.targetInsertionPoint;

    targetIp?.classList.remove("smpp-widget-insertion-point-targeted");
    if (cancel || !targetIp) {
      // Put back were came from if targetInsertionPoint is null or when we
      // cancel
      targetIp = sourceIp;
    }
    if (!cancel && this.#aboutToDel) {
      targetIp = null;
    }
    bagHoverExit();
    curDragInfo = null;
    if (targetIp == null) {
      await this.onRemove();
      this.isActive = false;
      if (this.#movesToBag) {
        await this.#intoBag();
      } else {
        this.element.remove();
        removeActiveWidget(this);
        await browser.runtime.sendMessage({
          action: "deleteWidgetData",
          widget: this.name,
        });
      }
    } else {
      if (targetIp.classList.contains("smpp-widget-insertion-point-pannel")) {
        let pannelContainer = targetIp.parentElement;
        let pannel = await createPannelHTML({ widgets: [] });
        if (pannelContainer) {
          pannelContainer.insertBefore(
            createInsertionPointHTML(true),
            targetIp.nextElementSibling
          );
          pannelContainer.insertBefore(pannel, targetIp.nextElementSibling);
        }
        targetIp = pannel.firstElementChild;
      }

      let targetPannel = targetIp?.parentElement;
      if (targetIp && targetPannel) {
        targetPannel.style.display = "block";
        targetPannel.insertBefore(
          createInsertionPointHTML(),
          targetIp.nextElementSibling
        );
        targetPannel.insertBefore(el, targetIp.nextElementSibling);

        await this.#setPreview(false);
      }
    }
    let sourcePannel = sourceIp?.parentElement;
    if (sourcePannel && sourcePannel.childNodes.length == 1) {
      // Check if the pannel is empty (1 is because of the insertion point)
      sourcePannel.nextElementSibling?.remove();
      sourcePannel.remove();
    }

    document.body.classList.remove("smpp-widget-dragging-something");

    await saveWidgets();
  }

  async #dragNewInstanceFromTemplate(grabX: number, grabY: number) {
    const definition = getDefinitionByTemplate(this);
    if (!definition) {
      return;
    }

    const rect = this.element.getBoundingClientRect();
    const offset: Offset = { x: grabX - rect.left, y: grabY - rect.top };
    const instance = createWidgetInstance(definition);
    await instance.#setPreview(true);

    const el = instance.element;
    curDragInfo = new WidgetDragInfo(instance, null, offset);
    document.body.classList.add("smpp-widget-dragging-something");
    el.style.width = rect.width + "px";
    el.style.left = rect.left + "px";
    el.style.top = rect.top + "px";
    el.style.setProperty("transform-origin", `${offset.x}px ${offset.y}px`);
    el.classList.add("smpp-widget-dragging");
    document.body.appendChild(el);
    closeBag();
  }

  async startDragging(grabX: number, grabY: number) {
    if (!widgetEditMode || curDragInfo) {
      return;
    }
    if (this.#isTemplate) {
      await this.#dragNewInstanceFromTemplate(grabX, grabY);
      return;
    }
    const el = this.element;

    let sourceIp: Element | null = this.element.previousElementSibling;
    let rect = this.element.getBoundingClientRect();

    if (this.#bagGroup && el.parentElement == this.#bagGroup) {
      sourceIp = null;
      if (this.#bagPlaceHolder) {
        this.#bagGroup.insertBefore(this.#bagPlaceHolder, el);
      }
      el.remove();
    } else {
      el.nextElementSibling?.remove();
    }

    const offset: Offset = {
      x: grabX - rect.left,
      y: grabY - rect.top,
    };
    curDragInfo = new WidgetDragInfo(this, sourceIp, offset);
    document.body.classList.add("smpp-widget-dragging-something");
    el.style.width = rect.width + "px";
    el.style.left = rect.left + "px";
    el.style.top = rect.top + "px";
    el.style.setProperty("transform-origin", `${offset.x}px ${offset.y}px`);

    el.classList.add("smpp-widget-dragging");

    document.body.appendChild(el);

    closeBag();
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
    this.#movesToBag = true;
  }

  get isTemplate(): boolean {
    return this.#isTemplate;
  }

  get movesToBag(): boolean {
    return this.#movesToBag;
  }

  setInstanceName(name: string) {
    this.#instanceName = name;
    this.element.dataset["widgetName"] = name;
  }


  get typeName(): string {
    return this.constructor.name;
  }

  // Override us
  // Name of the widget. Unique for each placed widget.
  get name(): string {
    return this.#instanceName ?? this.typeName;
  }
  // The category the widget is in
  get category(): string | null {
    return "other";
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
  // Gets called when the preview element needs to be created (return html
  // element) NOTE: preview and content never exist at the same time
  async createPreview() {
    return await this.createContent();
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

  override get category() {
    return "smartschool";
  }

  override get name() {
    return this.constructor.name + "-" + this.smContent.id;
  }

  override async createContent() {
    return this.smContent;
  }
}

function targetInsertionPoint(target: Element | null) {
  if (!curDragInfo) {
    return;
  }
  if (target !== curDragInfo.targetInsertionPoint) {
    curDragInfo.targetInsertionPoint?.classList.remove(
      "smpp-widget-insertion-point-targeted"
    );
    curDragInfo.targetInsertionPoint = target;
    curDragInfo.targetInsertionPoint?.classList.add(
      "smpp-widget-insertion-point-targeted"
    );
  }
}

function onPannelHover(pannel: HTMLElement, e: MouseEvent) {
  if (!widgetEditMode || curDragInfo == null || hoveringBag) {
    return;
  }

  const hovered = e.target as Element | null;
  if (!hovered) {
    return;
  }

  const bounds = hovered.getBoundingClientRect();

  if (e.clientX < bounds.left + PANNELIP_MARGIN_PX) {
    targetInsertionPoint(hovered.previousElementSibling);
    return;
  }

  if (e.clientX > bounds.right - PANNELIP_MARGIN_PX) {
    targetInsertionPoint(hovered.nextElementSibling);
    return;
  }

  let target: Element | null = pannel.firstElementChild;
  for (let child of pannel.children) {
    if (!child.classList.contains("smpp-widget")) {
      continue;
    }
    const childBounds = child.getBoundingClientRect();
    let centerY =
      childBounds.top + (childBounds.bottom - childBounds.top) * 0.5;
    if (e.clientY > centerY) {
      target = child.nextElementSibling;
    }
  }
  targetInsertionPoint(target);
}

function onPannelInsertionPointHover(e: MouseEvent) {
  if (!widgetEditMode || curDragInfo == null || hoveringBag) {
    return;
  }
  targetInsertionPoint(e.target as Element | null);
}

function onCenterHover(div: HTMLElement, e: MouseEvent) {
  if (!widgetEditMode || curDragInfo == null || hoveringBag) {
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

  const button = createButtonWithLabel("smpp-widget-news-toggle", "Show News");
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

function bagHoverEnter() {
  if (!widgetBag) {
    return;
  }
  hoveringBag = true;
  if (curDragInfo) {
    targetInsertionPoint(null);
    widgetBag.classList.add("smpp-widget-bag-delete");
    curDragInfo.widget.aboutToDel(true);
  }
}

function bagHoverExit() {
  if (!widgetBag) {
    return;
  }
  hoveringBag = false;
  if (curDragInfo) {
    widgetBag.classList.remove("smpp-widget-bag-delete");
    curDragInfo.widget.aboutToDel(false);
  }
}

async function createGroup(
  bag: HTMLElement,
  name: string,
  displayName: string
) {
  let group = document.createElement("div");
  group.classList.add("smpp-widget-bag-group");
  const bagWidgets = [
    ...widgetDefinitions.map((definition) => definition.template),
    ...uniqueWidgets,
  ].filter((widget) => widget.category == name);
  for (let widget of bagWidgets) {
    let pl = document.createElement("div");
    pl.classList.add("smpp-widget-bag-placeholder");
    await widget.setBagPlaceHolder(group, pl);
    group.appendChild(pl);
  }
  for (let widget of bagWidgets) {
    await widget.createIfNotExist();
  }
  let groupTitle = document.createElement("h2");
  groupTitle.classList.add("smpp-widget-bag-group-title");
  groupTitle.innerText = displayName;
  bag.appendChild(groupTitle);
  bag.appendChild(group);
}

async function createWidgetBag(): Promise<HTMLElement> {
  let bag = document.createElement("div");
  bag.classList.add("smpp-widget-bag");

  let content = document.createElement("div");
  content.classList.add("smpp-widget-bag-content");

  let innerContent = document.createElement("div");
  innerContent.classList.add("smpp-widget-bag-inner-content");

  await createGroup(innerContent, "other", "Widgets");
  if (!liteMode) await createGroup(innerContent, "games", "Games");
  await createGroup(innerContent, "smartschool", "Smartschool Widgets");
  content.appendChild(innerContent);
  bag.appendChild(content);

  let handle = document.createElement("div");
  handle.classList.add("smpp-widget-bag-handle");
  handle.addEventListener("click", () => {
    toggleBag();
  });
  handle.innerHTML = `
<!-- Created with Inkscape (http://www.inkscape.org/) -->
<svg class="smpp-widget-bag-handle-icon" version="1.1" viewBox="0 0 448 448" xmlns="http://www.w3.org/2000/svg"><g transform="translate(-.898 -124.01)"><path d="m26.458 288.48 198.44 119.06 198.44-119.06" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="39.511"/></g></svg>
`;
  bag.appendChild(handle);

  document.body.appendChild(bag);
  return bag;
}

function isBagOpen(): boolean {
  if (!widgetBag) {
    return false;
  }
  return widgetBag.classList.contains("smpp-widget-bag-open");
}

function closeBag() {
  if (widgetBag) {
    widgetBag.classList.remove("smpp-widget-bag-open");
  }
  if (doneButton) {
    changeDoneButtonState("noBag");
    doneButton.classList.remove("smpp-widget-bag-open");
  }
  bagHoverExit();
}
function openBag() {
  if (widgetBag) {
    widgetBag.classList.add("smpp-widget-bag-open");
  }
  if (doneButton) {
    changeDoneButtonState("inBag");
    doneButton.classList.add("smpp-widget-bag-open");
  }
  if (curDragInfo) {
    bagHoverEnter();
  }
}
export function toggleBag() {
  if (isBagOpen()) {
    closeBag();
  } else {
    if (!curDragInfo) {
      openBag();
    }
  }
}

const setEditModeFalse = () => setEditMode(false);

function createWidgetsDoneButton() {
  const btn = document.createElement("button");
  btn.innerHTML = `Done ${doneSvg}`;
  btn.classList.add("widgets-done-button");
  btn.classList.add("hidden");
  btn.addEventListener("click", setEditModeFalse);
  document.body.appendChild(btn);
  doneButton = btn;
}

function changeDoneButtonState(state: "noBag" | "inBag") {
  const btn = doneButton;
  if (!btn) {
    return;
  }
  btn.removeEventListener("click", setEditModeFalse);
  btn.removeEventListener("click", toggleBag);
  switch (state) {
    case "noBag":
      btn.addEventListener("click", setEditModeFalse);
      break;
    case "inBag":
      btn.addEventListener("click", toggleBag);
      break;
  }
}

function updateDoneButtonState(value: boolean) {
  const btn = doneButton;
  if (!btn) {
    return;
  }
  requestAnimationFrame(() => {
    if (value) {
      btn.classList.remove("hidden");
    } else {
      btn.classList.add("hidden");
    }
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

  if (!doneButton) {
    createWidgetsDoneButton();
  }

  setNewsEditMode(value);
  if (value) {
    document.body.classList.add("smpp-widget-edit-mode");
    if (!widgetBag) {
      widgetBag = await createWidgetBag();
      widgetBagHandle = widgetBag.querySelector<HTMLElement>(
        ".smpp-widget-bag-handle"
      );
    }
  } else {
    if (curDragInfo) {
      await curDragInfo.widget.drop(true);
    }
    closeBag();
    document.body.classList.remove("smpp-widget-edit-mode");
  }
  updateDoneButtonState(value);
  widgetEditMode = value;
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

  document.addEventListener("mouseup", async (e) => {
    if (curDragInfo) {
      await curDragInfo.widget.drop(false);
    }
  });

  document.addEventListener("mousemove", (e) => {
    if (!curDragInfo) {
      return;
    }
    curDragInfo.widget.dragMove(e.clientX, e.clientY);

    if (!widgetBagHandle) {
      return;
    }
    let handleBounds = widgetBagHandle.getBoundingClientRect();
    if (
      e.clientY < handleBounds.bottom &&
      e.clientX > handleBounds.left &&
      e.clientX < handleBounds.right
    ) {
      bagHoverEnter();
    } else if (hoveringBag) {
      bagHoverExit();
    }
  });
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
