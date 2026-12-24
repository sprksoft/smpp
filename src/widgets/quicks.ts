import { widgetLinkIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import { browser } from "../common/utils.js";
import {
  addQuick,
  getQuicks,
  quickLoad,
  removeQuick,
} from "../main-features/quick-menu/quick.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";

type Quick = { name: string; url: string; favorite?: boolean };

const CONFIRM_DELETE_MS = 3000;
const TILE_HUES = 6;

const quickIcon = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const plusIcon = quickIcon(`<path d="M12 5v14M5 12h14"/>`);
const editIcon = quickIcon(
  `<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>`
);
const trashIcon = quickIcon(
  `<path d="M3 6h18"/><path d="M19 6l-1 14H6L5 6"/><path d="M8 6V4h8v2"/>`
);

function displayName(name: string) {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function hueOf(name: string) {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return Math.abs(hash) % TILE_HUES;
}

class QuicksWidget extends WidgetBase {
  override get displayName() {
    return "Quicks";
  }

  override get category() {
    return "everyday" as const;
  }

  override get description() {
    return "Je snelkoppelingen uit het snelmenu.";
  }

  override get keywords() {
    return ["links", "snelkoppelingen", "favorieten", "shortcuts", "bookmarks"];
  }

  override get icon() {
    return widgetLinkIcon;
  }

  #container: HTMLElement | null = null;
  #listEl: HTMLElement | null = null;
  #formEl: HTMLElement | null = null;
  #nameInput: HTMLInputElement | null = null;
  #urlInput: HTMLInputElement | null = null;
  #saveButton: HTMLButtonElement | null = null;
  #editing: string | null = null;
  #onStorageChanged = (changes: any, area: string) => {
    if (area !== "local" || !changes.settingsData) {
      return;
    }
    void this.#reload();
  };

  async #reload() {
    await quickLoad();
    this.#renderList();
  }

  #renderList() {
    const list = this.#listEl;
    const container = this.#container;
    if (!list || !container) return;
    animateHeight(container, () => this.#fillList(list, getQuicks(), true));
  }

  #fillList(list: HTMLElement, items: Quick[], interactive: boolean) {
    list.replaceChildren();

    const quicks = [...items].sort((a: Quick, b: Quick) =>
      a.name.localeCompare(b.name)
    );

    if (quicks.length === 0) {
      list.appendChild(this.#createEmpty(interactive));
      return;
    }

    for (const quick of quicks) {
      list.appendChild(this.#createItem(quick, interactive));
    }
  }

  #createEmpty(interactive: boolean) {
    const empty = document.createElement("div");
    empty.classList.add("quicks-empty");

    const icon = document.createElement("div");
    icon.classList.add("quicks-empty-icon");
    icon.innerHTML = widgetLinkIcon;
    empty.appendChild(icon);

    const title = document.createElement("div");
    title.classList.add("quicks-empty-title");
    title.innerText = "Nog geen quicks";
    empty.appendChild(title);

    const hint = document.createElement("div");
    hint.classList.add("quicks-empty-hint");
    hint.innerText =
      "Bewaar links die je vaak gebruikt. Ze staan ook in het snelmenu.";
    empty.appendChild(hint);

    if (interactive) {
      const button = document.createElement("button");
      button.type = "button";
      button.classList.add("smpp-widget-button", "quicks-primary-button");
      button.innerHTML = plusIcon;
      button.append("Quick toevoegen");
      button.addEventListener("click", () => this.#openForm(null));
      empty.appendChild(button);
    }

    return empty;
  }

  #createItem(quick: Quick, interactive: boolean) {
    const item = document.createElement("div");
    item.classList.add("quicks-item");

    const link = document.createElement("a");
    link.classList.add("quicks-link");
    link.draggable = false;
    if (interactive) {
      link.href = quick.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    link.title = quick.url;
    item.appendChild(link);

    const tile = document.createElement("span");
    tile.classList.add("quicks-tile");
    tile.dataset["hue"] = String(hueOf(quick.name));
    tile.innerText = quick.name.charAt(0).toUpperCase();
    link.appendChild(tile);

    const text = document.createElement("span");
    text.classList.add("quicks-text");
    link.appendChild(text);

    const name = document.createElement("span");
    name.classList.add("quicks-name");
    name.innerText = displayName(quick.name);
    text.appendChild(name);

    const host = document.createElement("span");
    host.classList.add("quicks-host");
    host.innerText = hostOf(quick.url);
    text.appendChild(host);

    const actions = document.createElement("div");
    actions.classList.add("quicks-actions");
    item.appendChild(actions);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.classList.add("quicks-action");
    editButton.title = "Bewerken";
    editButton.setAttribute("aria-label", "Bewerken");
    editButton.innerHTML = editIcon;
    actions.appendChild(editButton);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.classList.add("quicks-action", "quicks-action-delete");
    deleteButton.title = "Verwijderen";
    deleteButton.setAttribute("aria-label", "Verwijderen");
    deleteButton.innerHTML = trashIcon;
    actions.appendChild(deleteButton);

    if (!interactive) return item;

    editButton.addEventListener("click", () => this.#openForm(quick));

    let confirmTimeout: ReturnType<typeof setTimeout> | undefined;
    const resetDelete = () => {
      item.classList.remove("quicks-item-confirming");
      deleteButton.title = "Verwijderen";
    };
    deleteButton.addEventListener("click", () => {
      if (!item.classList.contains("quicks-item-confirming")) {
        item.classList.add("quicks-item-confirming");
        deleteButton.title = "Klik nog eens om te verwijderen";
        confirmTimeout = setTimeout(resetDelete, CONFIRM_DELETE_MS);
        return;
      }
      clearTimeout(confirmTimeout);
      void this.#deleteQuick(quick.name);
    });
    item.addEventListener("mouseleave", () => {
      clearTimeout(confirmTimeout);
      resetDelete();
    });

    return item;
  }

  async #deleteQuick(name: string) {
    await removeQuick(name);
    if (this.#editing === name) this.#closeForm();
    this.#renderList();
  }

  #updateSaveState() {
    if (!this.#saveButton || !this.#nameInput || !this.#urlInput) return;
    this.#saveButton.disabled =
      !this.#nameInput.value.trim() || !this.#urlInput.value.trim();
  }

  async #submitQuick() {
    const nameInput = this.#nameInput;
    const urlInput = this.#urlInput;
    if (!nameInput || !urlInput) {
      return;
    }
    const name = nameInput.value.trim();
    const url = urlInput.value.trim();
    if (!name || !url) {
      return;
    }
    const previous = this.#editing;
    if (previous && previous !== name.toLowerCase()) {
      await removeQuick(previous);
    }
    await addQuick(name, url);
    this.#closeForm();
    this.#renderList();
  }

  #openForm(quick: Quick | null) {
    const form = this.#formEl;
    const container = this.#container;
    if (!form || !container || !this.#nameInput || !this.#urlInput) return;
    this.#editing = quick ? quick.name : null;
    this.#nameInput.value = quick ? displayName(quick.name) : "";
    this.#urlInput.value = quick ? quick.url : "";
    this.#updateSaveState();
    if (this.#saveButton) {
      this.#saveButton.innerText = quick ? "Opslaan" : "Toevoegen";
    }
    animateHeight(container, () => {
      form.classList.add("quicks-form-visible");
      container.classList.add("quicks-widget-form-open");
    });
    this.#nameInput.focus();
  }

  #closeForm() {
    const form = this.#formEl;
    const container = this.#container;
    this.#editing = null;
    if (!form || !container || !form.classList.contains("quicks-form-visible"))
      return;
    animateHeight(container, () => {
      form.classList.remove("quicks-form-visible");
      container.classList.remove("quicks-widget-form-open");
    });
  }

  #build() {
    const container = document.createElement("div");
    container.classList.add("quicks-widget");

    const header = document.createElement("div");
    header.classList.add("smpp-widget-header", "quicks-header");
    container.appendChild(header);

    const title = document.createElement("div");
    title.classList.add("quicks-title", "smpp-widget-title");
    title.innerText = this.displayName;
    header.appendChild(title);

    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.classList.add("smpp-widget-button", "quicks-add-button");
    addButton.innerHTML = plusIcon;
    addButton.append("Nieuw");
    addButton.title = "Quick toevoegen";
    header.appendChild(addButton);

    const form = document.createElement("form");
    form.classList.add("quicks-form");
    form.noValidate = true;
    container.appendChild(form);

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.classList.add("smpp-widget-input", "quicks-input");
    nameInput.placeholder = "Naam, bv. Classroom";
    nameInput.spellcheck = false;
    nameInput.autocomplete = "off";
    form.appendChild(nameInput);

    const urlInput = document.createElement("input");
    urlInput.type = "text";
    urlInput.classList.add("smpp-widget-input", "quicks-input");
    urlInput.placeholder = "Link, bv. classroom.google.com";
    urlInput.spellcheck = false;
    urlInput.autocomplete = "off";
    form.appendChild(urlInput);

    const formButtons = document.createElement("div");
    formButtons.classList.add("quicks-form-buttons");
    form.appendChild(formButtons);

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.classList.add("smpp-widget-button", "quicks-cancel-button");
    cancelButton.innerText = "Annuleren";
    formButtons.appendChild(cancelButton);

    const saveButton = document.createElement("button");
    saveButton.type = "submit";
    saveButton.classList.add("smpp-widget-button", "quicks-primary-button");
    saveButton.innerText = "Toevoegen";
    formButtons.appendChild(saveButton);

    const list = document.createElement("div");
    list.classList.add("quicks-list");
    container.appendChild(list);

    return {
      container,
      addButton,
      list,
      form,
      nameInput,
      urlInput,
      cancelButton,
      saveButton,
    };
  }

  override async createContent() {
    await quickLoad();
    const {
      container,
      addButton,
      list,
      form,
      nameInput,
      urlInput,
      cancelButton,
      saveButton,
    } = this.#build();
    this.#container = container;
    this.#listEl = list;
    this.#formEl = form;
    this.#nameInput = nameInput;
    this.#urlInput = urlInput;
    this.#saveButton = saveButton;

    addButton.addEventListener("click", () => {
      if (form.classList.contains("quicks-form-visible") && !this.#editing) {
        this.#closeForm();
      } else {
        this.#openForm(null);
      }
    });
    cancelButton.addEventListener("click", () => this.#closeForm());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#submitQuick();
    });
    form.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.#closeForm();
      }
    });
    nameInput.addEventListener("input", () => this.#updateSaveState());
    urlInput.addEventListener("input", () => this.#updateSaveState());

    this.#fillList(list, getQuicks(), true);
    browser.storage.onChanged.addListener(this.#onStorageChanged);

    return container;
  }

  override createPreview() {
    const { container, list } = this.#build();
    this.#fillList(
      list,
      [
        { name: "bibliotheek", url: "https://www.example.org/bibliotheek" },
        { name: "woordenboek", url: "https://woordenboek.example.be" },
        { name: "wiskunde-oefeningen", url: "https://oefenen.example.com" },
        { name: "classroom", url: "https://classroom.example.com" },
      ],
      false
    );
    return container;
  }

  override async onRemove() {
    browser.storage.onChanged.removeListener(this.#onStorageChanged);
    this.#container = null;
    this.#listEl = null;
    this.#formEl = null;
    this.#nameInput = null;
    this.#urlInput = null;
    this.#saveButton = null;
    this.#editing = null;
  }
}

registerWidget(new QuicksWidget());
