// @ts-nocheck
import { randomChance, browser } from "../../common/utils.js";
import {
  filledStarSvg,
  starSvg,
  uiSearchIcon,
  uiChevronUpIcon,
  uiChevronDownIcon,
  uiChevronLeftIcon,
  uiChevronRightIcon,
  widgetGenericIcon,
  widgetLinkIcon,
  widgetImageIcon,
  widgetTasksIcon,
  dmenuQuickIcon,
  dmenuCourseIcon,
  dmenuGotoIcon,
  dmenuCommandIcon,
  dmenuConfigIcon,
  dmenuFolderIcon,
  dmenuFileIcon,
  dmenuPdfIcon,
  dmenuWordIcon,
  dmenuSheetIcon,
  dmenuSlidesIcon,
  dmenuVideoIcon,
  dmenuWebIcon,
  dmenuModuleIcon,
  dmenuExerciseIcon,
  dmenuOpenIcon,
} from "../../fixes-utils/svgs.js";
import {
  animateHeight,
  animationsEnabled,
} from "../appearance/height-animation.js";
import { do_qm } from "./quick.js";
import { usageBoost } from "./usage.js";

const dmenuKindIcons = {
  quick: dmenuQuickIcon,
  vak: dmenuCourseIcon,
  link: widgetLinkIcon,
  goto: dmenuGotoIcon,
  cmd: dmenuCommandIcon,
  config: dmenuConfigIcon,
  module: dmenuModuleIcon,
  folder: dmenuFolderIcon,
  file: dmenuFileIcon,
  item: dmenuFileIcon,
  pdf: dmenuPdfIcon,
  word: dmenuWordIcon,
  sheet: dmenuSheetIcon,
  slides: dmenuSlidesIcon,
  image: widgetImageIcon,
  video: dmenuVideoIcon,
  web: dmenuWebIcon,
  weblink: widgetLinkIcon,
  task: widgetTasksIcon,
  exercise: dmenuExerciseIcon,
  open: dmenuOpenIcon,
};

const dmenuKindLabels = {
  quick: "Quick",
  vak: "Vak",
  link: "Link",
  goto: "Ga naar",
  cmd: "Commando",
  config: "Instelling",
  item: "Pagina",
  module: "Onderdeel",
  folder: "Map",
  file: "Bestand",
  pdf: "PDF",
  word: "Tekstdocument",
  sheet: "Rekenblad",
  slides: "Presentatie",
  image: "Afbeelding",
  video: "Video",
  web: "Webpagina",
  weblink: "Weblink",
  task: "Taak",
  exercise: "Oefening",
  open: "Openen",
};

function dmenuKindFor(item) {
  let kind = "";
  if (item != null && typeof item == "object") {
    kind = item.kind || "";
    if (!kind && item.meta) kind = String(item.meta).split(" ")[0];
  }
  return String(kind).toLowerCase();
}

function dmenuIconFor(kind) {
  return dmenuKindIcons[kind] || widgetGenericIcon;
}

const dmenuPlaceholder = "Zoek quicks, vakken, links of commando's…";

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

function mkHint(keys, label) {
  const hint = document.createElement("span");
  hint.classList.add("dmenu-hint");
  for (const key of keys) {
    const keyEl = document.createElement("kbd");
    keyEl.classList.add("dmenu-key");
    if (key.startsWith("<")) {
      keyEl.innerHTML = key;
    } else {
      keyEl.innerText = key;
    }
    hint.appendChild(keyEl);
  }
  const labelEl = document.createElement("span");
  labelEl.innerText = label;
  hint.appendChild(labelEl);
  return hint;
}

const PRELOAD_DELAY_MS = 120;
const MAX_PRELOADS = 2;
const SLIDE_DISTANCE = "6rem";
const SLIDE_ANIMATION = {
  duration: 260,
  easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
};

let active_dmenu = null;
export let dmenuConfig = null;

export async function reloadDMenuConfig() {
  dmenuConfig = await browser.runtime.sendMessage({
    action: "getSetting",
    name: "other.dmenu",
  });
}

export async function loadDMenuConfig() {
  if (!dmenuConfig) {
    await reloadDMenuConfig();
  }
}

class DMenu {
  openerEl;
  menuEl;

  #endFunc;
  #inputEl;
  #itemListEl;
  #titleEl;
  #emptyEl;
  #countEl;
  #pathEl;
  #viewEl;
  #pageEl;
  #leavingPageEl = null;
  #backHintEl;
  #pendingItem = null;
  #userText;
  #selectedIndex;
  #title = "";
  #rootItems = [];
  #scope = [];
  #rowItems = new WeakMap();
  #refreshToken = 0;
  #renderedScopeKey = null;
  #renderedDepth = 0;
  #preloadTimer = undefined;
  #preloadTarget = null;
  #activePreloads = 0;
  #queuedPreload = null;

  constructor(
    itemList,
    endFunc = undefined,
    title = "dmenu:",
    openerEl = undefined
  ) {
    this.endFunc = endFunc;
    this.openerEl = openerEl;
    this.#title = title;
    this.#rootItems = itemList;

    this.userText = "";
    this.selectedIndex = 0;

    this.#mkDmenu(itemList, title);
    this.#sort();
    this.#inputEl.focus();
    this.#schedulePreload(this.#selectedRow());
  }
  isOpen() {
    return this.menuEl != null;
  }
  close() {
    if (!this.isOpen()) {
      return;
    }
    window.clearTimeout(this.#preloadTimer);
    this.#queuedPreload = null;
    this.menuEl.remove();
    this.menuEl = null;
  }

  #loadChildren(item) {
    if (!item.__loading) {
      item.__loading = Promise.resolve()
        .then(() => item.loadChildren())
        .then((loaded) => {
          item.__children = Array.isArray(loaded) ? loaded : [];
          return item.__children;
        });
      item.__loading.catch(() => {
        item.__loading = undefined;
      });
    }
    return item.__loading;
  }

  #schedulePreload(row) {
    const item = row ? this.#rowItems.get(row) : undefined;
    const target =
      typeof item?.loadChildren == "function" && !item.onAccept ? item : null;
    if (target === this.#preloadTarget) return;
    this.#preloadTarget = target;
    window.clearTimeout(this.#preloadTimer);
    if (!target || target.__loading) return;
    this.#preloadTimer = window.setTimeout(
      () => this.#preload(target),
      PRELOAD_DELAY_MS
    );
  }

  #preload(item) {
    if (!this.isOpen() || item.__loading) return;
    if (this.#activePreloads >= MAX_PRELOADS) {
      this.#queuedPreload = item;
      return;
    }
    this.#activePreloads += 1;
    this.#loadChildren(item)
      .catch(() => {
        if (this.#preloadTarget === item) this.#preloadTarget = null;
      })
      .finally(() => {
        this.#activePreloads -= 1;
        const queued = this.#queuedPreload;
        this.#queuedPreload = null;
        if (queued && queued === this.#preloadTarget) this.#preload(queued);
      });
  }

  #norm(value) {
    return String(value).toLowerCase().replace(/\s+/g, " ").trim();
  }

  #scopePrefix() {
    if (this.#scope.length === 0) {
      return "";
    }
    return (
      this.#scope.map((entry) => this.#norm(entry.item.value)).join(" ") + " "
    );
  }

  #remaining() {
    const prefix = this.#scopePrefix();
    const value = this.#inputEl.value;
    if (prefix !== "" && value.toLowerCase().startsWith(prefix.toLowerCase())) {
      return value.slice(prefix.length);
    }
    return value;
  }

  #currentItems() {
    if (this.#scope.length === 0) {
      return this.#rootItems;
    }
    return this.#scope[this.#scope.length - 1].items;
  }

  #selectedRow() {
    const row = this.#itemListEl.childNodes[this.selectedIndex];
    if (row == undefined || row.classList.contains("hidden")) {
      return undefined;
    }
    return row;
  }

  #accept(row = undefined) {
    if (row == undefined) {
      const selected = this.#selectedRow();
      if (selected != undefined) {
        row = selected;
      }
    }
    const item = row != undefined ? this.#rowItems.get(row) : undefined;
    if (item?.loadChildren && !item.onAccept && row != undefined) {
      const prefix = this.#scopePrefix();
      this.#inputEl.value = prefix + this.#norm(item.value) + " ";
      this.#inputEl.focus();
      void this.#refresh();
      return;
    }

    if (row != undefined) {
      (this.#scope[0]?.item ?? item)?.onUse?.();
    }

    let content = this.#inputEl.value;
    if (row != undefined && !row.classList.contains("hidden")) {
      content = row.dataset.content;
    }

    if (item?.onAccept) {
      item.onAccept();
      this.close();
      return;
    }

    if (this.endFunc != undefined && content !== "") {
      this.endFunc(content, false, item);
    }
    this.close();
  }

  #complete() {
    const row = this.#selectedRow();
    if (!row) {
      return false;
    }
    const item = this.#rowItems.get(row);
    const value = item ? String(item.value) : row.dataset.content;
    const prefix = this.#scopePrefix();
    const remaining = this.#remaining().trim();
    const isContainer = typeof item?.loadChildren === "function";

    if (this.#norm(remaining) === this.#norm(value)) {
      return false;
    }

    this.#inputEl.value = prefix + this.#norm(value) + (isContainer ? " " : "");
    void this.#refresh();
    return true;
  }

  #canGoBack() {
    return this.#scope.length > 0 || this.#pendingItem != null;
  }

  #goBack() {
    if (!this.#canGoBack()) {
      return;
    }
    const returnTo = this.#pendingItem
      ? { item: this.#pendingItem, scrollTop: this.#itemListEl.scrollTop }
      : this.#scope.pop();
    this.#inputEl.value = this.#scopePrefix();
    this.#inputEl.focus();
    void this.#refresh(returnTo);
  }

  #restoreScroll(returnTo) {
    if (!returnTo) {
      return;
    }
    this.#itemListEl.scrollTop = returnTo.scrollTop;
    this.#selectedRow()?.scrollIntoView({ block: "nearest" });
  }

  #slide(direction, update) {
    const animate =
      animationsEnabled() &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.#leavingPageEl?.remove();
    this.#leavingPageEl = null;
    if (!animate) {
      update();
      return;
    }

    const leaving = this.#pageEl.cloneNode(true);
    leaving.classList.add("dmenu-page-leaving");
    leaving.inert = true;
    leaving.style.height = this.#pageEl.offsetHeight + "px";
    const scrollTop = this.#itemListEl.scrollTop;

    animateHeight(this.menuEl, update);

    this.#viewEl.appendChild(leaving);
    leaving.querySelector(".dmenu-itemlist").scrollTop = scrollTop;
    this.#leavingPageEl = leaving;

    const [enterFrom, leaveTo] =
      direction == "back"
        ? ["-" + SLIDE_DISTANCE, SLIDE_DISTANCE]
        : [SLIDE_DISTANCE, "-" + SLIDE_DISTANCE];
    this.#pageEl.animate(
      [
        { transform: `translateX(${enterFrom})`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      SLIDE_ANIMATION
    );
    leaving
      .animate(
        [
          { transform: "none", opacity: 1 },
          { opacity: 0, offset: 0.6 },
          { transform: `translateX(${leaveTo})`, opacity: 0 },
        ],
        SLIDE_ANIMATION
      )
      .addEventListener("finish", () => leaving.remove());
  }

  #onKeydown(e) {
    if (e.key == "Backspace" && e.shiftKey && this.#canGoBack()) {
      if (!e.repeat) this.#goBack();
    } else if (e.key == "Enter") {
      this.#accept();
    } else if (e.key == "Escape") {
      this.close();
    } else if ((e.key == "Tab" && e.shiftKey) || e.key == "ArrowUp") {
      this.#selPrev();
    } else if (e.key == "Tab" && !e.shiftKey) {
      if (!this.#complete()) {
        this.#selNext();
      }
    } else if (e.key == "ArrowDown") {
      this.#selNext();
    } else {
      return;
    }
    e.preventDefault();
  }
  #oninput() {
    void this.#refresh();
    return;
  }

  async #refresh(returnTo = null) {
    const token = ++this.#refreshToken;

    while (this.#scope.length > 0) {
      const prefix = this.#scopePrefix();
      if (this.#inputEl.value.toLowerCase().startsWith(prefix.toLowerCase())) {
        break;
      }
      this.#scope.pop();
    }

    while (true) {
      const remaining = this.#remaining().replace(/^\s+/, "");
      const collapsed = remaining.replace(/\s+/g, " ");
      const collapsedLower = collapsed.toLowerCase();
      let match = null;
      let rest = "";
      for (const item of this.#currentItems()) {
        if (!item || typeof item.loadChildren !== "function") {
          continue;
        }
        const value = this.#norm(item.value);
        if (!value || !collapsedLower.startsWith(value)) {
          continue;
        }
        const after = collapsed.slice(value.length);
        if (after.startsWith(" ")) {
          match = item;
          rest = after.replace(/^\s+/, "");
          break;
        }
      }
      if (!match) {
        break;
      }
      let children = match.__children;
      let failed = false;
      if (!children) {
        this.#setLoading(match);
        try {
          children = await this.#loadChildren(match);
        } catch {
          children = [];
          failed = true;
        }
        if (token !== this.#refreshToken || !this.isOpen()) {
          return;
        }
      }
      this.#scope.push({
        item: match,
        items: children,
        failed,
        scrollTop: this.#itemListEl.scrollTop,
      });
      this.#inputEl.value = this.#scopePrefix() + rest;
    }

    const scopeKey = this.#scope
      .map((entry) => String(entry.item.value))
      .join("\u0000");
    if (scopeKey !== this.#renderedScopeKey) {
      const isBack = this.#scope.length < this.#renderedDepth;
      this.#renderedScopeKey = scopeKey;
      this.#renderedDepth = this.#scope.length;
      this.#slide(isBack ? "back" : "forward", () => {
        this.#setLoading(null);
        this.#renderItems(this.#currentItems(), returnTo?.item);
        this.#restoreScroll(returnTo);
      });
    } else {
      this.#setLoading(null);
      this.#sort(returnTo?.item);
      this.#restoreScroll(returnTo);
    }
    this.#schedulePreload(this.#selectedRow());
  }

  #mkCrumb(item, pending = false) {
    const crumb = document.createElement("span");
    crumb.classList.add("dmenu-crumb");
    if (pending) {
      crumb.classList.add("dmenu-crumb-pending");
    }
    const icon = document.createElement("span");
    icon.classList.add("dmenu-crumb-icon");
    icon.innerHTML = dmenuIconFor(dmenuKindFor(item));
    const label = document.createElement("span");
    label.classList.add("dmenu-crumb-label");
    label.innerText = String(item.value);
    crumb.append(icon, label);
    return crumb;
  }

  #mkBackButton() {
    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("dmenu-back");
    button.title = "Terug (Shift + Backspace)";
    button.setAttribute("aria-label", "Terug");
    button.innerHTML = uiChevronLeftIcon;
    button.addEventListener("click", () => this.#goBack());
    return button;
  }

  #renderPath(pendingItem = null) {
    if (!this.#pathEl) {
      return;
    }
    const entries = this.#scope.map((entry) => entry.item);
    if (pendingItem) {
      entries.push(pendingItem);
    }
    this.#pathEl.replaceChildren();
    this.#pathEl.hidden = entries.length == 0;
    this.#backHintEl.hidden = entries.length == 0;
    if (entries.length > 0) {
      this.#pathEl.appendChild(this.#mkBackButton());
    }
    entries.forEach((item, i) => {
      if (i > 0) {
        const sep = document.createElement("span");
        sep.classList.add("dmenu-crumb-sep");
        sep.innerHTML = uiChevronRightIcon;
        this.#pathEl.appendChild(sep);
      }
      const crumb = this.#mkCrumb(
        item,
        pendingItem != null && i == entries.length - 1
      );
      crumb.classList.toggle("dmenu-crumb-current", i == entries.length - 1);
      this.#pathEl.appendChild(crumb);
    });
    if (pendingItem) {
      const status = document.createElement("span");
      status.classList.add("dmenu-path-status");
      status.innerText = "laden…";
      this.#pathEl.appendChild(status);
    }
  }

  #setLoading(item) {
    if (!this.menuEl) {
      return;
    }
    this.#pendingItem = item;
    this.menuEl.classList.toggle("dmenu-loading", item != null);
    this.#renderPath(item);
    if (item && this.#countEl) {
      this.#countEl.innerText = "Laden…";
    }
  }

  #selNext() {
    this.#select(this.selectedIndex + 1);
  }
  #selPrev() {
    this.#select(this.selectedIndex - 1);
  }

  #validIndex(index) {
    if (index < 0 || index >= this.#itemListEl.childNodes.length) {
      return false;
    }

    return !this.#itemListEl.childNodes[index].classList.contains("hidden");
  }

  #select(index) {
    if (!this.#validIndex(index)) {
      return;
    }

    let row = this.#itemListEl.childNodes[this.selectedIndex];
    row?.classList.remove("dmenu-selected");
    this.selectedIndex = index;

    let newrow = this.#itemListEl.childNodes[this.selectedIndex];
    newrow.classList.add("dmenu-selected");
    newrow.scrollIntoView(false);
    this.#schedulePreload(newrow);
  }

  #sort(preferredItem = null) {
    this.selectedIndex = 0;
    let searchq = this.#remaining().trim();

    let items = [];
    let totalRows = 0;
    let visibleRows = 0;
    for (let node of this.#itemListEl.childNodes) {
      const isFavorite = node.dataset.favorite == "true";
      let match = this.#matchInfo(node.dataset.content, searchq);
      let score = match.score;
      totalRows += 1;

      if (score == 0 && searchq != "") {
        node.classList.add("hidden");
      } else {
        node.classList.remove("hidden");
        visibleRows += 1;
        this.#highlight(node, match);
      }
      const usageItem = this.#rowItems.get(node);
      items.push({
        score: score * usageBoost(usageItem?.usage ?? 0),
        htmlNode: node,
        favorite: isFavorite,
        frequentRank:
          searchq == "" && !isFavorite
            ? (usageItem?.frequentRank ?? Infinity)
            : Infinity,
        index: Number(node.dataset.index),
      });

      if (dmenuConfig.itemScore) {
        node.getElementsByClassName("dmenu-score")[0].innerText = score;
      }
    }

    let sortedItems = items.sort(function (a, b) {
      if (a.favorite != b.favorite) return a.favorite ? -1 : 1;
      if (a.score < b.score) return 1;
      if (a.score > b.score) return -1;
      if (a.frequentRank != b.frequentRank) {
        return a.frequentRank < b.frequentRank ? -1 : 1;
      }
      return a.index - b.index;
    });

    const firstSelectable = sortedItems.findIndex(
      (entry) => !entry.htmlNode.classList.contains("hidden")
    );

    const preferred = preferredItem
      ? sortedItems.findIndex(
          (entry) =>
            this.#rowItems.get(entry.htmlNode) === preferredItem &&
            !entry.htmlNode.classList.contains("hidden")
        )
      : -1;
    const selected = preferred == -1 ? firstSelectable : preferred;

    for (let i = 0; i < sortedItems.length; i++) {
      let item = sortedItems[i];
      item.htmlNode.classList.toggle("dmenu-selected", i == selected);
      this.#itemListEl.appendChild(item.htmlNode);
    }
    this.#labelSections(sortedItems, searchq == "");

    this.selectedIndex = selected == -1 ? 0 : selected;

    const canFilter = totalRows > 0;
    const scopeEntry = this.#scope[this.#scope.length - 1];
    let contentRows = 0;
    for (const entry of sortedItems) {
      if (entry.htmlNode.dataset.kind != "open") contentRows += 1;
    }

    if (this.#emptyEl) {
      let emptyText = "";
      if (scopeEntry?.failed) {
        emptyText = "Laden mislukt. Ga terug en probeer opnieuw.";
      } else if (scopeEntry && contentRows == 0) {
        emptyText = "Hier staat niets in";
      } else if (canFilter && visibleRows == 0) {
        emptyText = searchq
          ? 'Geen resultaten voor "' + searchq + '"'
          : "Geen resultaten";
      }
      this.#emptyEl.hidden = emptyText == "";
      this.#emptyEl.innerText = emptyText;
    }

    if (this.#countEl) {
      this.#countEl.innerText =
        canFilter && searchq
          ? visibleRows + (visibleRows == 1 ? " resultaat" : " resultaten")
          : "";
    }
  }

  #labelSections(sortedItems, enabled) {
    const sectionOf = (entry) => {
      if (entry.favorite) return "Favorieten";
      return entry.frequentRank != Infinity ? "Vaak gebruikt" : "Alles";
    };
    const show =
      enabled &&
      this.#scope.length == 0 &&
      sortedItems.some((entry) => sectionOf(entry) != "Alles");
    let previous = "";
    for (const entry of sortedItems) {
      const section = show ? sectionOf(entry) : "";
      if (section != previous) {
        entry.htmlNode.dataset.section = section;
      } else {
        delete entry.htmlNode.dataset.section;
      }
      previous = section;
    }
  }

  #matchInfo(str, match) {
    str = String(str).toLowerCase();
    match = String(match).toLowerCase();
    let score = 0;
    let mi = 0;
    let i = 0;
    let streak = 0;
    let streakStartI = 0;
    let positions = [];
    while (true) {
      if (i >= str.length || mi >= match.length) {
        break;
      }
      if (str[i] == match[mi]) {
        score +=
          (streak + 1) *
          (streak + 1) *
          ((str.length - streakStartI) / str.length);
        positions.push(i);
        mi += 1;
        streak += 1;
      } else {
        streakStartI = i;
        streak = 0;
      }
      i++;
    }
    if (mi < match.length) {
      return { score: 0, positions: [] };
    }
    if (score < 0) {
      score = 0;
    }
    return { score: score, positions: positions };
  }

  #highlight(node, match) {
    const contentEl = node.getElementsByClassName("dmenu-content")[0];
    const content = node.dataset.content;
    if (!contentEl || content == undefined) return;
    if (!match.positions.length) {
      contentEl.innerText = content;
      return;
    }
    let html = "";
    let last = 0;
    for (const position of match.positions) {
      html += escapeHtml(content.slice(last, position));
      html +=
        '<span class="dmenu-match">' +
        escapeHtml(content.charAt(position)) +
        "</span>";
      last = position + 1;
    }
    html += escapeHtml(content.slice(last));
    contentEl.innerHTML = html;
  }

  #mkRow(item, parent, index) {
    let cmd;
    let meta = undefined;
    if (typeof item == "string") {
      cmd = item.toLowerCase();
    } else {
      cmd = item.value;
      meta = item.meta;
    }
    const kind = dmenuKindFor(item);
    const kindLabel = dmenuKindLabels[kind];

    let row = document.createElement("div");
    row.classList.add("dmenu-row");
    row.innerHTML =
      '<div class="dmenu-row-icon"></div><div class="dmenu-row-main"><div class="dmenu-content"></div><div class="dmenu-meta"></div></div><div class="dmenu-row-enter"></div><div class="dmenu-badge"></div><div class="dmenu-score"></div><div class="dmenu-favorite"></div>';
    row.getElementsByClassName("dmenu-content")[0].innerText = cmd;
    const iconEl = row.getElementsByClassName("dmenu-row-icon")[0];
    iconEl.innerHTML = dmenuIconFor(kind);
    if (kindLabel) {
      iconEl.title = kindLabel;
      iconEl.setAttribute("aria-label", kindLabel);
    }
    if (kind) {
      row.dataset.kind = kind;
    }
    if (
      meta != undefined &&
      String(meta) != "" &&
      String(meta).toLowerCase() != kind
    ) {
      row.getElementsByClassName("dmenu-meta")[0].innerText = meta;
    }
    if (item != null && item.badge) {
      row.getElementsByClassName("dmenu-badge")[0].innerText = String(
        item.badge
      );
    }
    if (
      item != null &&
      typeof item.loadChildren == "function" &&
      !item.onAccept
    ) {
      row.classList.add("dmenu-row-container");
      row.getElementsByClassName("dmenu-row-enter")[0].innerHTML =
        uiChevronRightIcon;
    }
    row.dataset.content = cmd;
    row.dataset.favorite =
      item != null && item.favorite == true ? "true" : "false";
    row.dataset.index = String(index);

    const favoriteContainer = row.getElementsByClassName("dmenu-favorite")[0];
    if (item != null && typeof item.onFavoriteToggle == "function") {
      const favoriteButton = document.createElement("button");
      favoriteButton.type = "button";
      favoriteButton.classList.add("dmenu-favorite-button");
      favoriteButton.innerHTML =
        item.favorite == true ? filledStarSvg : starSvg;
      favoriteButton.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const nextFavorite = row.dataset.favorite != "true";
        row.dataset.favorite = nextFavorite ? "true" : "false";
        favoriteButton.innerHTML = nextFavorite ? filledStarSvg : starSvg;
        item.onFavoriteToggle(nextFavorite);
      });
      favoriteContainer.appendChild(favoriteButton);
    }

    if (dmenuConfig.itemScore) {
      row.getElementsByClassName("dmenu-score")[0].innerText = "0";
    }

    this.#rowItems.set(row, item);

    let klass = this;
    row.addEventListener("click", function (e) {
      klass.#accept(row);
    });
    row.addEventListener("mousemove", () => this.#schedulePreload(row));
    parent.appendChild(row);
    return row;
  }

  #renderItems(items, preferredItem = null) {
    this.#itemListEl.replaceChildren();
    let index = 0;
    for (let item of items) {
      if (item == null || item.header == true) {
        continue;
      }
      this.#mkRow(item, this.#itemListEl, index);
      index += 1;
    }
    this.#sort(preferredItem);
  }

  #mkDmenu(itemList, title) {
    this.menuEl = document.createElement("div");
    this.menuEl.classList.add("dmenu");
    if (randomChance(1 / 100)) this.menuEl.classList.add("jokeDmenu");
    if (dmenuConfig.centered) {
      this.menuEl.classList.add("dmenu-centered");
    }

    let top = document.createElement("div");
    top.classList.add("dmenu-top");

    let searchIcon = document.createElement("span");
    searchIcon.classList.add("dmenu-search-icon");
    searchIcon.innerHTML = uiSearchIcon;
    top.appendChild(searchIcon);

    if (title) {
      let dtitle = document.createElement("label");
      dtitle.innerText = title;
      dtitle.classList.add("dmenu-title");
      top.appendChild(dtitle);
      this.#titleEl = dtitle;
    }

    this.#inputEl = document.createElement("input");
    this.#inputEl.type = "text";
    this.#inputEl.classList.add("dmenu-input");
    this.#inputEl.placeholder = dmenuPlaceholder;
    this.#inputEl.spellcheck = false;
    this.#inputEl.autocomplete = "off";
    let klass = this;
    this.#inputEl.addEventListener("keydown", (e) => {
      klass.menuEl.classList.remove("dmenu-pointer");
      klass.#onKeydown(e);
    });
    this.menuEl.addEventListener("mousemove", () => {
      klass.menuEl.classList.add("dmenu-pointer");
    });
    this.#inputEl.addEventListener("input", (e) => {
      klass.#oninput();
    });
    top.appendChild(this.#inputEl);

    this.menuEl.appendChild(top);

    this.#pathEl = document.createElement("div");
    this.#pathEl.classList.add("dmenu-path");
    this.#pathEl.hidden = true;
    this.menuEl.appendChild(this.#pathEl);

    this.#itemListEl = document.createElement("div");
    this.#itemListEl.classList.add("dmenu-itemlist");
    this.#itemListEl.addEventListener("mouseleave", () => {
      this.#schedulePreload(null);
    });
    this.#pageEl = document.createElement("div");
    this.#pageEl.classList.add("dmenu-page");
    this.#pageEl.appendChild(this.#itemListEl);

    this.#emptyEl = document.createElement("div");
    this.#emptyEl.classList.add("dmenu-empty");
    this.#emptyEl.hidden = true;
    this.#pageEl.appendChild(this.#emptyEl);

    this.#viewEl = document.createElement("div");
    this.#viewEl.classList.add("dmenu-view");
    this.#viewEl.appendChild(this.#pageEl);
    this.menuEl.appendChild(this.#viewEl);

    let footer = document.createElement("div");
    footer.classList.add("dmenu-footer");
    let hints = document.createElement("div");
    hints.classList.add("dmenu-hints");
    hints.appendChild(mkHint([uiChevronUpIcon, uiChevronDownIcon], "Kiezen"));
    hints.appendChild(mkHint(["↵"], "Openen"));
    this.#backHintEl = mkHint(["⇧", "⌫"], "Terug");
    this.#backHintEl.hidden = true;
    hints.appendChild(this.#backHintEl);
    hints.appendChild(mkHint(["Esc"], "Sluiten"));
    footer.appendChild(hints);
    this.#countEl = document.createElement("span");
    this.#countEl.classList.add("dmenu-count");
    footer.appendChild(this.#countEl);
    this.menuEl.appendChild(footer);

    this.#renderItems(itemList);
    this.#renderedScopeKey = "";

    document.body.appendChild(this.menuEl);
  }
}

export function dmenu(
  itemList,
  endFunc = undefined,
  title = "dmenu:",
  opener = undefined
) {
  if (active_dmenu !== null && active_dmenu.isOpen()) {
    active_dmenu.close();
  }
  let menu = new DMenu(itemList, endFunc, title, opener);
  active_dmenu = menu;
  return menu;
}

export function createQuickMenuButton() {
  const quickMenuButton = document.createElement("button");
  quickMenuButton.id = "quick-menu-button";
  quickMenuButton.className = "topnav__btn";
  quickMenuButton.innerHTML = "Quick";
  quickMenuButton.addEventListener("click", function () {
    do_qm(quickMenuButton);
  });
  return quickMenuButton;
}

document.addEventListener("click", function (e) {
  if (active_dmenu == null || !active_dmenu.isOpen()) {
    return;
  }
  const path = e.composedPath();
  const isInsideMenu = path.some(
    (node) => node instanceof Element && node.classList.contains("dmenu")
  );
  if (!isInsideMenu && !path.includes(active_dmenu.openerEl)) {
    active_dmenu.close();
    e.preventDefault();
  }
});
