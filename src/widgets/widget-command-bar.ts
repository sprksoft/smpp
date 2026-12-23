// The widget command bar: a search window to add a widget by typing its name
// and pressing Enter, with a full-size preview that can also be dragged onto
// the homepage. Opens with the widgetSearch key (default W), in and outside
// edit mode, and from the tray's search button.

import { keybinds } from "../main-features/main.js";
import {
  uiChevronDownIcon,
  uiChevronUpIcon,
  uiGripIcon,
} from "../fixes-utils/svgs.js";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  getListedWidgets,
  searchWidgets,
} from "./widget-catalog.js";
import { createPreviewFrame } from "./widget-preview.js";
import { collapseTray, setTraySearchHandler } from "./widget-tray.js";
import {
  type WidgetCatalogEntry,
  addWidgetFromCatalog,
  isCatalogEntryPlaced,
  isDraggingWidget,
  setEditMode,
  startNewWidgetDrag,
  widgetEditMode,
  widgetEditModeInit,
} from "./widgets.js";

const DRAG_THRESHOLD_PX = 5;

let backdrop: HTMLElement | null = null;
let input: HTMLInputElement | null = null;
let list: HTMLElement | null = null;
let empty: HTMLElement | null = null;
let previewName: HTMLElement | null = null;
let previewDescription: HTMLElement | null = null;
let previewIcon: HTMLElement | null = null;
let previewState: HTMLElement | null = null;
let previewBody: HTMLElement | null = null;
let addButton: HTMLButtonElement | null = null;
let handle: HTMLButtonElement | null = null;

let results: WidgetCatalogEntry[] = [];
let selected = 0;
let previewToken = 0;
let swallowEscapeKeyup = false;
const previews = new Map<string, HTMLElement>();

export function isCommandBarOpen(): boolean {
  return !!backdrop && !backdrop.hidden;
}

/** True once after the bar closed on Escape's keydown, so the keyup that
 * follows doesn't also leave edit mode. */
export function consumeEscapeKeyup(): boolean {
  const value = swallowEscapeKeyup;
  swallowEscapeKeyup = false;
  return value;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// The arrow glyphs are missing from some fonts: draw them as icons.
function arrowKey(icon: string) {
  const key = el("kbd", "smpp-cmdbar-key smpp-cmdbar-key--icon");
  key.innerHTML = icon;
  return key;
}

function kbd(text: string) {
  return el("kbd", "smpp-cmdbar-key", text);
}

function build() {
  backdrop = el("div", "smpp-cmdbar-backdrop");
  backdrop.hidden = true;
  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) {
      e.preventDefault();
      close();
    }
  });

  const dialog = el("div", "smpp-cmdbar");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "smpp-cmdbar-title");
  // Keys typed here are for the bar only, not for games or other shortcuts.
  dialog.addEventListener("keydown", onKeyDown);
  dialog.addEventListener("keyup", (e) => e.stopPropagation());

  const title = el("h2", "smpp-visually-hidden", "Widget zoeken");
  title.id = "smpp-cmdbar-title";

  const top = el("div", "smpp-cmdbar-top");
  input = el("input", "smpp-cmdbar-input");
  input.type = "text";
  input.placeholder = "Zoek een widget";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-controls", "smpp-cmdbar-list");
  input.setAttribute("aria-labelledby", "smpp-cmdbar-title");
  input.addEventListener("input", () => {
    selected = 0;
    renderResults();
  });
  top.append(input, kbd("Esc"));

  const main = el("div", "smpp-cmdbar-main");

  const results = el("div", "smpp-cmdbar-results");
  list = el("div", "smpp-cmdbar-list");
  list.id = "smpp-cmdbar-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Widgets");
  empty = el("div", "smpp-cmdbar-empty");
  empty.hidden = true;
  const emptyText = el("p", "smpp-cmdbar-empty-text", "Geen widgets gevonden");
  const openTray = el("button", "smpp-cmdbar-button", "Alle widgets bekijken");
  openTray.type = "button";
  openTray.addEventListener("click", () => {
    close();
    void setEditMode(true);
  });
  empty.append(emptyText, openTray);
  results.append(list, empty);

  const preview = el("div", "smpp-cmdbar-preview");
  const previewHeader = el("div", "smpp-cmdbar-preview-header");
  previewIcon = el("span", "smpp-cmdbar-icon");
  const previewText = el("div", "smpp-cmdbar-preview-text");
  previewName = el("div", "smpp-cmdbar-preview-name");
  previewDescription = el("div", "smpp-cmdbar-preview-description");
  previewText.append(previewName, previewDescription);
  previewState = el("span", "smpp-cmdbar-badge", "Toegevoegd");
  handle = el("button", "smpp-cmdbar-handle");
  handle.type = "button";
  handle.innerHTML = uiGripIcon;
  handle.setAttribute("aria-label", "Sleep om te plaatsen");
  handle.title = "Sleep om te plaatsen";
  previewHeader.append(previewIcon, previewText, previewState, handle);
  previewBody = el("div", "smpp-cmdbar-preview-body");
  preview.append(previewHeader, previewBody);
  setUpPreviewDrag(previewBody);
  setUpPreviewDrag(handle);

  main.append(results, preview);

  const bottom = el("div", "smpp-cmdbar-bottom");
  const hints = el("div", "smpp-cmdbar-hints");
  const move = el("span", "smpp-cmdbar-hint");
  move.append(
    arrowKey(uiChevronUpIcon),
    arrowKey(uiChevronDownIcon),
    document.createTextNode("Kiezen")
  );
  const drag = el("span", "smpp-cmdbar-hint", "Sleep om te plaatsen");
  hints.append(move, drag);
  addButton = el("button", "smpp-cmdbar-button smpp-cmdbar-add");
  addButton.type = "button";
  addButton.addEventListener("click", () => void confirm());
  bottom.append(hints, addButton);

  dialog.append(title, top, main, bottom);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
}

/** Opens the command bar. Only on the homepage, not during a focus session
 * or a drag. */
export function openCommandBar() {
  if (
    !widgetEditModeInit ||
    isDraggingWidget() ||
    document.body.classList.contains("smpp-pomodoro-active")
  ) {
    return;
  }
  if (!backdrop) build();
  if (!backdrop || !input) return;
  backdrop.hidden = false;
  document.body.classList.add("smpp-cmdbar-open");
  input.value = "";
  selected = 0;
  renderResults();
  input.focus();
}

export function closeCommandBar() {
  close();
}

function close() {
  if (!backdrop || backdrop.hidden) return;
  backdrop.hidden = true;
  document.body.classList.remove("smpp-cmdbar-open");
  previews.clear();
  previewToken++;
  previewBody?.replaceChildren();
  if (document.activeElement && backdrop.contains(document.activeElement)) {
    (document.activeElement as HTMLElement).blur();
  }
}

function onKeyDown(e: KeyboardEvent) {
  e.stopPropagation();
  switch (e.key) {
    case "ArrowDown":
    case "ArrowUp": {
      e.preventDefault();
      if (!results.length) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      select((selected + step + results.length) % results.length);
      return;
    }
    case "Enter":
      if (document.activeElement !== input) return;
      e.preventDefault();
      void confirm();
      return;
    case "Escape":
      e.preventDefault();
      // The keyup lands on <body> once the bar is gone.
      swallowEscapeKeyup = true;
      close();
      return;
    case "Tab":
      trapFocus(e);
      return;
  }
}

function trapFocus(e: KeyboardEvent) {
  const dialog = backdrop?.querySelector(".smpp-cmdbar");
  if (!dialog) return;
  const focusable = [
    ...dialog.querySelectorAll<HTMLElement>("input, button:not([disabled])"),
  ].filter((element) => element.offsetParent !== null);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function renderResults() {
  if (!list || !input || !empty) return;
  const listed = getListedWidgets();
  const query = input.value.trim();
  const groups: { label: string; entries: WidgetCatalogEntry[] }[] = [];
  if (query) {
    const matches = searchWidgets(listed, query);
    const [best, ...related] = matches;
    if (best) groups.push({ label: "Beste resultaat", entries: [best] });
    if (related.length) groups.push({ label: "Verwant", entries: related });
  } else {
    for (const category of CATEGORY_ORDER) {
      const entries = listed.filter(
        (entry) => entry.template.category === category
      );
      if (entries.length) {
        groups.push({ label: CATEGORY_LABELS[category], entries });
      }
    }
  }

  results = groups.flatMap((group) => group.entries);
  empty.hidden = results.length > 0;
  list.hidden = results.length === 0;
  input.setAttribute("aria-expanded", String(results.length > 0));

  let index = 0;
  const nodes: HTMLElement[] = [];
  for (const group of groups) {
    const groupEl = el("div", "smpp-cmdbar-group");
    groupEl.setAttribute("role", "group");
    const heading = el("div", "smpp-cmdbar-group-label", group.label);
    heading.id = `smpp-cmdbar-group-${nodes.length}`;
    groupEl.setAttribute("aria-labelledby", heading.id);
    groupEl.appendChild(heading);
    for (const entry of group.entries) {
      groupEl.appendChild(createOption(entry, index++));
    }
    nodes.push(groupEl);
  }
  list.replaceChildren(...nodes);
  select(Math.min(selected, Math.max(results.length - 1, 0)));
}

function createOption(entry: WidgetCatalogEntry, index: number) {
  const widget = entry.template;
  const option = el("div", "smpp-cmdbar-option");
  option.id = `smpp-cmdbar-option-${index}`;
  option.setAttribute("role", "option");
  option.dataset["index"] = String(index);

  const icon = el("span", "smpp-cmdbar-icon");
  icon.innerHTML = widget.icon;
  const text = el("span", "smpp-cmdbar-option-text");
  text.append(
    el("span", "smpp-cmdbar-option-name", widget.displayName),
    el("span", "smpp-cmdbar-option-description", widget.description)
  );
  option.append(icon, text);
  if (isCatalogEntryPlaced(entry)) {
    option.appendChild(el("span", "smpp-cmdbar-badge", "Toegevoegd"));
  }

  // Keep the focus in the input.
  option.addEventListener("mousedown", (e) => e.preventDefault());
  option.addEventListener("click", () => select(index));
  option.addEventListener("dblclick", () => {
    select(index);
    void confirm();
  });
  return option;
}

function select(index: number) {
  selected = index;
  if (!list || !input) return;
  let active: HTMLElement | null = null;
  for (const option of list.querySelectorAll<HTMLElement>(
    ".smpp-cmdbar-option"
  )) {
    const isSelected = option.dataset["index"] === String(index);
    option.setAttribute("aria-selected", String(isSelected));
    if (isSelected) active = option;
  }
  if (active) {
    input.setAttribute("aria-activedescendant", active.id);
    active.scrollIntoView({ block: "nearest" });
  } else {
    input.removeAttribute("aria-activedescendant");
  }
  void showPreview(results[index] ?? null);
}

async function showPreview(entry: WidgetCatalogEntry | null) {
  const token = ++previewToken;
  if (
    !previewBody ||
    !previewName ||
    !previewDescription ||
    !previewIcon ||
    !previewState ||
    !addButton ||
    !handle
  ) {
    return;
  }
  const preview = previewBody.parentElement;
  if (preview) preview.hidden = !entry;
  addButton.disabled = !entry;
  if (!entry) {
    addButton.replaceChildren("Toevoegen");
    previewBody.replaceChildren();
    return;
  }

  const widget = entry.template;
  const placed = isCatalogEntryPlaced(entry);
  previewIcon.innerHTML = widget.icon;
  previewName.textContent = widget.displayName;
  previewDescription.textContent = widget.description;
  previewState.hidden = !placed;
  handle.hidden = placed;
  previewBody.classList.toggle("smpp-cmdbar-preview-body--placed", placed);
  addButton.replaceChildren(placed ? "Tonen" : "Toevoegen", kbd("Enter"));

  let frame = previews.get(entry.id);
  if (!frame) {
    frame = await createPreviewFrame(widget);
    if (token !== previewToken) return;
    previews.set(entry.id, frame);
  }
  previewBody.replaceChildren(frame);
}

async function confirm() {
  const entry = results[selected];
  if (!entry) return;
  close();
  // Edit mode stays as it was.
  await addWidgetFromCatalog(entry);
}

// Dragging the preview: the bar goes away right away and the same press
// continues as a drag from the tray, in edit mode.
function setUpPreviewDrag(target: HTMLElement) {
  target.addEventListener("mousedown", (down) => {
    const entry = results[selected];
    if (down.button !== 0 || !entry || isCatalogEntryPlaced(entry)) return;
    down.preventDefault();
    const onMove = (move: MouseEvent) => {
      const distance = Math.hypot(
        move.clientX - down.clientX,
        move.clientY - down.clientY
      );
      if (distance < DRAG_THRESHOLD_PX) return;
      stop();
      const rendered = previews.get(entry.id);
      const ghost = rendered
        ? (rendered.cloneNode(true) as HTMLElement)
        : undefined;
      close();
      void (async () => {
        if (!widgetEditMode) await setEditMode(true);
        collapseTray();
        await startNewWidgetDrag(entry, move.clientX, move.clientY, ghost);
      })();
    };
    const stop = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", stop);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", stop);
  });
}

setTraySearchHandler(openCommandBar);

/** The key that opens the bar, for hints. */
export function commandBarKey(): string | null {
  const key = keybinds?.widgetSearch;
  return key && key !== "None" ? String(key) : null;
}
