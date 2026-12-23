import { widgetLinkIcon } from "../fixes-utils/svgs.js";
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

  async #reload() {
    await quickLoad();
    this.#renderList();
  }

  #renderList() {
    if (this.#listEl) this.#fillList(this.#listEl, getQuicks(), true);
  }

  // The list rows, shared by the widget and its preview.
  #fillList(list: HTMLElement, items: Quick[], interactive: boolean) {
    list.replaceChildren();

    const quicks = [...items].sort((a: Quick, b: Quick) =>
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

      const label = document.createElement("span");
      label.classList.add("quicks-item-name");
      label.innerText = quick.name;
      item.appendChild(label);

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.classList.add("quicks-delete-button");
      deleteButton.title = "Quick verwijderen";
      deleteButton.innerHTML = trashSvg;
      item.appendChild(deleteButton);

      if (interactive) {
        item.addEventListener("click", () => {
          openURL(quick.url, true);
        });
        deleteButton.addEventListener("click", (event) => {
          event.stopPropagation();
          void this.#deleteQuick(quick.name);
        });
      }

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

  // The widget's markup, shared by the widget and its preview.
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
    addButton.innerText = "+";
    addButton.title = "Quick toevoegen";
    header.appendChild(addButton);

    const list = document.createElement("div");
    list.classList.add("quicks-list");
    container.appendChild(list);

    const form = document.createElement("div");
    form.classList.add("quicks-form");
    container.appendChild(form);

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.classList.add("smpp-widget-input", "quicks-input");
    nameInput.placeholder = "Naam";
    nameInput.spellcheck = false;
    form.appendChild(nameInput);

    const urlInput = document.createElement("input");
    urlInput.type = "text";
    urlInput.classList.add("smpp-widget-input", "quicks-input");
    urlInput.placeholder = "URL";
    urlInput.spellcheck = false;
    form.appendChild(urlInput);

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.classList.add("smpp-widget-button", "quicks-save-button");
    saveButton.innerText = "Toevoegen";
    form.appendChild(saveButton);

    return {
      container,
      addButton,
      list,
      form,
      nameInput,
      urlInput,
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
      saveButton,
    } = this.#build();
    this.#listEl = list;
    this.#formEl = form;
    this.#nameInput = nameInput;
    this.#urlInput = urlInput;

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

  override createPreview() {
    const { container, list } = this.#build();
    this.#fillList(
      list,
      [
        { name: "Bibliotheek", url: "https://example.org/bibliotheek" },
        { name: "Woordenboek", url: "https://example.org/woordenboek" },
        { name: "Wiskunde-oefeningen", url: "https://example.org/wiskunde" },
      ],
      false
    );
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
