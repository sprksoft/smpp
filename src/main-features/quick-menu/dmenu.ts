// @ts-nocheck
import { randomChance, browser } from "../../common/utils.js";
import { filledStarSvg, starSvg } from "../../fixes-utils/svgs.js";
import { do_qm } from "./quick.js";

let active_dmenu = null;
export let dmenuConfig = null;

// Called by apply
export async function reloadDMenuConfig() {
  dmenuConfig = await browser.runtime.sendMessage({
    action: "getSetting",
    name: "other.dmenu",
  });
}

// Load the config if it wasn't already loaded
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
  #userText;
  #selectedIndex;
  #title = "";
  #rootItems = [];
  #scope = [];
  #rowItems = new WeakMap();
  #refreshToken = 0;
  #renderedScopeKey = null;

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
  }
  isOpen() {
    return this.menuEl != null;
  }
  close() {
    if (!this.isOpen()) {
      return;
    }
    this.menuEl.remove();
    this.menuEl = null;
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
    if (row?.dataset?.header == "true") {
      return;
    }

    const item = row != undefined ? this.#rowItems.get(row) : undefined;
    if (item?.loadChildren && !item.onAccept && row != undefined) {
      const prefix = this.#scopePrefix();
      this.#inputEl.value = prefix + this.#norm(item.value) + " ";
      void this.#refresh();
      return;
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

  #onKeydown(e) {
    if (e.key == "Enter") {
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

  async #refresh() {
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
        if (
          !item ||
          item.header == true ||
          typeof item.loadChildren !== "function"
        ) {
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
      if (!children) {
        if (this.#titleEl) {
          this.#titleEl.innerText = this.#title + " laden...";
        }
        try {
          children = await match.loadChildren();
        } catch {
          children = [];
        }
        if (token !== this.#refreshToken) {
          return;
        }
        match.__children = children;
      }
      this.#scope.push({ item: match, items: children });
      this.#inputEl.value = this.#scopePrefix() + rest;
    }

    const scopeKey = this.#scope
      .map((entry) => String(entry.item.value))
      .join("\u0000");
    if (scopeKey !== this.#renderedScopeKey) {
      this.#renderedScopeKey = scopeKey;
      this.#renderItems(this.#currentItems());
    }

    this.#updateTitle();
    this.#sort();
  }

  #updateTitle() {
    if (!this.#titleEl) {
      return;
    }
    if (this.#scope.length === 0) {
      this.#titleEl.innerText = this.#title;
      return;
    }
    const path = this.#scope
      .map((entry) => String(entry.item.value))
      .join(" > ");
    this.#titleEl.innerText = this.#title + " " + path + " > ";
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
  }

  #sort() {
    this.selectedIndex = 0;
    let searchq = this.#remaining().trim();

    // update scores
    let items = [];
    let itemIndex = 0;
    for (let node of this.#itemListEl.childNodes) {
      const isHeader = node.dataset.header == "true";
      const isFavorite = node.dataset.favorite == "true";
      if (isHeader) {
        items.push({
          score: Number.MAX_SAFE_INTEGER,
          htmlNode: node,
          header: true,
          favorite: true,
          index: itemIndex,
        });
        itemIndex += 1;
        continue;
      }

      let score = this.#matchScore(node.dataset.content, searchq);

      if (score == 0 && searchq != "") {
        node.classList.add("hidden");
      } else {
        node.classList.remove("hidden");
      }
      items.push({
        score: score,
        htmlNode: node,
        favorite: isFavorite,
        index: itemIndex,
      });
      itemIndex += 1;

      if (dmenuConfig.itemScore) {
        node.getElementsByClassName("dmenu-score")[0].innerText = score;
      }
    }

    let sortedItems = items.sort(function (a, b) {
      if (a.header != b.header) return a.header ? -1 : 1;
      if (a.favorite != b.favorite) return a.favorite ? -1 : 1;
      if (a.score < b.score) return 1;
      if (a.score > b.score) return -1;
      if (a.index < b.index) return -1;
      if (a.index > b.index) return 1;
      return 0;
    });

    for (let i = 0; i < sortedItems.length; i++) {
      let item = sortedItems[i];
      if (i == 0) {
        item.htmlNode.classList.add("dmenu-selected");
      } else {
        item.htmlNode.classList.remove("dmenu-selected");
      }

      this.#itemListEl.appendChild(item.htmlNode);
    }

    if (
      sortedItems.length > 0 &&
      (sortedItems[0].header ||
        sortedItems[0].htmlNode.classList.contains("hidden"))
    ) {
      const firstVisible = sortedItems.findIndex(
        (entry) => !entry.header && !entry.htmlNode.classList.contains("hidden")
      );
      if (firstVisible !== -1) {
        sortedItems[0].htmlNode.classList.remove("dmenu-selected");
        sortedItems[firstVisible].htmlNode.classList.add("dmenu-selected");
        this.selectedIndex = firstVisible;
      }
    }
  }

  #matchScore(str, match) {
    str = str.toLowerCase();
    match = match.toLowerCase();
    let score = 0;
    let mi = 0;
    let i = 0;
    let streak = 0;
    let streakStartI = 0;
    while (true) {
      if (i >= str.length || mi >= match.length) {
        break;
      }
      if (str[i] == match[mi]) {
        score +=
          (streak + 1) *
          (streak + 1) *
          ((str.length - streakStartI) / str.length);
        mi += 1;
        streak += 1;
      } else {
        streakStartI = i;
        streak = 0;
      }
      i++;
    }
    if (mi < match.length) {
      return 0;
    }
    if (score < 0) {
      score = 0;
    }
    return score;
  }

  #mkRow(item, parent) {
    let cmd;
    let meta = undefined;
    if (typeof item == "string") {
      cmd = item.toLowerCase();
    } else {
      cmd = item.value;
      meta = item.meta;
    }
    let row = document.createElement("div");
    row.classList.add("dmenu-row");
    row.innerHTML =
      '<div class="dmenu-content"></div><div class="dmenu-meta"></div><div class="dmenu-score"></div><div class="dmenu-favorite"></div>';
    row.getElementsByClassName("dmenu-content")[0].innerText = cmd;
    if (item.header) {
      row.classList.add("dmenu-category");
      row.dataset.header = "true";
    }
    row.dataset.content = cmd;
    row.dataset.favorite = item.favorite == true ? "true" : "false";
    if (meta != undefined) {
      row.getElementsByClassName("dmenu-meta")[0].innerText = meta;
    }

    const favoriteContainer = row.getElementsByClassName("dmenu-favorite")[0];
    if (typeof item.onFavoriteToggle == "function") {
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
    if (item.header) {
      row.addEventListener("click", function () {
        return;
      });
    } else {
      row.addEventListener("click", function (e) {
        klass.#accept(row);
      });
    }
    parent.appendChild(row);
    return row;
  }

  #renderItems(items) {
    this.#itemListEl.replaceChildren();
    for (let item of items) {
      this.#mkRow(item, this.#itemListEl);
    }
    this.#sort();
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

    let dtitle = document.createElement("label");
    dtitle.innerText = title;
    dtitle.classList.add("dmenu-title");
    top.appendChild(dtitle);
    this.#titleEl = dtitle;

    this.#inputEl = document.createElement("input");
    this.#inputEl.type = "text";
    this.#inputEl.classList.add("dmenu-input");
    let klass = this;
    this.#inputEl.addEventListener("keydown", (e) => {
      klass.#onKeydown(e);
    });
    this.#inputEl.addEventListener("input", (e) => {
      klass.#oninput();
    });
    top.appendChild(this.#inputEl);

    this.menuEl.appendChild(top);

    this.#itemListEl = document.createElement("div");
    this.#itemListEl.classList.add("dmenu-itemlist");
    this.menuEl.appendChild(this.#itemListEl);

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
  if (
    !active_dmenu.menuEl.contains(e.target) &&
    e.target != active_dmenu.openerEl
  ) {
    active_dmenu.close();
    e.preventDefault();
  }
});
