import { WidgetBase, registerWidget } from "./widgets.js";
import { browser, openURL } from "../common/utils.js";
import {
  addQuick,
  getQuicks,
  quickLoad,
  removeQuick,
} from "../main-features/quick-menu/quick.js";
import { trashSvg } from "../fixes-utils/svgs.js";

type Quick = { name: string; url: string; favorite?: boolean };

class QuicksWidget extends WidgetBase {
  #listEl: HTMLElement | null = null;
  #formEl: HTMLElement | null = null;
  #nameInput: HTMLInputElement | null = null;
  #urlInput: HTMLInputElement | null = null;
  #onStorageChanged = (changes: any, area: string) => {
    if (area !== "local" || !changes.settingsData) {
      return;
    }
    void this.#reload();
  };

  override get category() {
    return "other";
  }

  async #reload() {
    await quickLoad();
    this.#renderList();
  }

  #renderList() {
    const list = this.#listEl;
    if (!list) {
      return;
    }
    list.replaceChildren();

    const quicks = [...getQuicks()].sort((a: Quick, b: Quick) =>
      a.name.localeCompare(b.name)
    );

    if (quicks.length === 0) {
      const empty = document.createElement("div");
      empty.classList.add("quicks-empty");
      empty.innerText = "Geen quicks";
      list.appendChild(empty);
      return;
    }

    for (const quick of quicks) {
      const item = document.createElement("div");
      item.classList.add("quicks-item");
      item.title = quick.url;
      item.addEventListener("click", () => {
        openURL(quick.url, true);
      });

      const label = document.createElement("span");
      label.classList.add("quicks-item-name");
      label.innerText = quick.name;
      item.appendChild(label);

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.classList.add("quicks-delete-button");
      deleteButton.title = "Quick verwijderen";
      deleteButton.innerHTML = trashSvg;
      deleteButton.addEventListener("click", (event) => {
        event.stopPropagation();
        void this.#deleteQuick(quick.name);
      });
      item.appendChild(deleteButton);

      list.appendChild(item);
    }
  }

  async #deleteQuick(name: string) {
    await removeQuick(name);
    this.#renderList();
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
    await addQuick(name, url);
    nameInput.value = "";
    urlInput.value = "";
    this.#renderList();
    this.#hideForm();
  }

  #showForm() {
    if (this.#formEl) {
      this.#formEl.classList.add("quicks-form-visible");
      this.#nameInput?.focus();
    }
  }

  #hideForm() {
    this.#formEl?.classList.remove("quicks-form-visible");
  }

  override async createContent() {
    await quickLoad();

    const container = document.createElement("div");
    container.classList.add("quicks-widget");

    const header = document.createElement("div");
    header.classList.add("quicks-header");
    container.appendChild(header);

    const title = document.createElement("div");
    title.classList.add("quicks-title");
    title.innerText = "Quicks";
    header.appendChild(title);

    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.classList.add("quicks-add-button");
    addButton.innerText = "+";
    addButton.title = "Quick toevoegen";
    header.appendChild(addButton);

    const list = document.createElement("div");
    list.classList.add("quicks-list");
    container.appendChild(list);
    this.#listEl = list;

    const form = document.createElement("div");
    form.classList.add("quicks-form");
    container.appendChild(form);
    this.#formEl = form;

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.classList.add("quicks-input");
    nameInput.placeholder = "Naam";
    nameInput.spellcheck = false;
    form.appendChild(nameInput);
    this.#nameInput = nameInput;

    const urlInput = document.createElement("input");
    urlInput.type = "text";
    urlInput.classList.add("quicks-input");
    urlInput.placeholder = "URL";
    urlInput.spellcheck = false;
    form.appendChild(urlInput);
    this.#urlInput = urlInput;

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.classList.add("quicks-save-button");
    saveButton.innerText = "Toevoegen";
    form.appendChild(saveButton);

    addButton.addEventListener("click", () => {
      if (form.classList.contains("quicks-form-visible")) {
        this.#hideForm();
      } else {
        this.#showForm();
      }
    });

    saveButton.addEventListener("click", () => {
      void this.#submitQuick();
    });

    const onEnter = (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        event.preventDefault();
        void this.#submitQuick();
      }
    };
    nameInput.addEventListener("keydown", onEnter);
    urlInput.addEventListener("keydown", onEnter);

    this.#renderList();
    browser.storage.onChanged.addListener(this.#onStorageChanged);

    return container;
  }

  override async createPreview() {
    const container = document.createElement("div");
    container.classList.add("quicks-preview");

    const title = document.createElement("div");
    title.classList.add("quicks-preview-title");
    title.innerText = "Quicks";
    container.appendChild(title);

    const rows = document.createElement("div");
    rows.classList.add("quicks-preview-rows");
    for (const label of ["smartschool", "youtube", "wikipedia"]) {
      const row = document.createElement("div");
      row.classList.add("quicks-preview-row");
      row.innerText = label;
      rows.appendChild(row);
    }
    container.appendChild(rows);

    return container;
  }

  override async onRemove() {
    browser.storage.onChanged.removeListener(this.#onStorageChanged);
    this.#listEl = null;
    this.#formEl = null;
    this.#nameInput = null;
    this.#urlInput = null;
  }
}

registerWidget(new QuicksWidget());
