import { widgetImageIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import { ImageSelector, getImageURL } from "../main-features/modules/images.js";
import { browser, getExtensionImage } from "../common/utils.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";

const photoIcon = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const uploadIcon = photoIcon(
  `<path d="M12 15V4"/><path d="m7 9 5-5 5 5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>`
);
const editIcon = photoIcon(
  `<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>`
);
const arrowIcon = photoIcon(`<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>`);
const spinnerIcon = photoIcon(`<path d="M21 12a9 9 0 1 1-6.22-8.56"/>`);

class PhotoWidget extends WidgetBase {
  override get displayName() {
    return "Foto";
  }

  override get category() {
    return "everyday" as const;
  }

  override get description() {
    return "Een foto naar keuze op je startpagina.";
  }

  override get keywords() {
    return ["afbeelding", "foto", "prent", "photo", "image", "picture"];
  }

  override get icon() {
    return widgetImageIcon;
  }

  override get previewFit() {
    return "contain" as const;
  }

  #root: HTMLElement | null = null;
  #imageSelector: ImageSelector;
  #imageUrl: string | null = null;
  #editing = false;
  #busy = false;
  #renderToken = 0;

  constructor() {
    super();
    this.#imageSelector = new ImageSelector("photoWidget");
  }

  override defaultSettings() {
    return { showBorder: true };
  }

  #imageId() {
    return "PhotoWidgetImage-" + this.name;
  }

  #applyBorder() {
    this.element.classList.toggle(
      "photo-widget-no-border",
      this.settings.showBorder === false
    );
  }

  #revokeImageUrl() {
    if (this.#imageUrl && this.#imageUrl.startsWith("blob:")) {
      URL.revokeObjectURL(this.#imageUrl);
    }
    this.#imageUrl = null;
  }

  async #loadImage(): Promise<HTMLImageElement | null> {
    let imageUrl: string | null = null;
    try {
      const result = await getImageURL(this.#imageId(), async () => "", false);
      if (result.type !== "default" && result.url) {
        imageUrl = result.url;
      }
    } catch (error) {
      console.error("Failed to load photo widget image:", error);
    }
    if (!imageUrl) return null;

    const img = document.createElement("img");
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = imageUrl;
      });
    } catch {
      if (imageUrl.startsWith("blob:")) URL.revokeObjectURL(imageUrl);
      return null;
    }
    if (img.naturalWidth && img.naturalHeight) {
      img.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
    }
    return img;
  }

  async #render() {
    const root = this.#root;
    if (!root) {
      return;
    }
    const token = ++this.#renderToken;
    const img = this.#editing ? null : await this.#loadImage();
    if (token !== this.#renderToken || !this.#root) {
      if (img && img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
      return;
    }

    this.#revokeImageUrl();
    animateHeight(root, () => {
      if (img) {
        this.#imageUrl = img.src;
        this.#showImage(root, img, true);
      } else {
        root.replaceChildren(this.#createUpload(this.#editing, true));
      }
    });
  }

  #showImage(root: HTMLElement, img: HTMLImageElement, interactive: boolean) {
    img.classList.add("photo-widget-image");
    img.alt = "";
    img.draggable = false;
    root.classList.remove("photo-widget-empty");
    root.replaceChildren(img, this.#createActions(interactive));
  }

  async #store(file?: File) {
    if (this.#busy) return;
    this.#busy = true;
    this.#root?.classList.add("photo-widget-busy");
    try {
      await this.#imageSelector.storeImage(file);
    } finally {
      this.#busy = false;
      this.#root?.classList.remove("photo-widget-busy");
    }
    this.#editing = false;
    await this.#render();
  }

  async #storeLink(link: string) {
    const value = link.trim();
    if (!value) return;
    this.#imageSelector.linkInput.value = value;
    await this.#store();
  }

  #createUpload(replacing: boolean, interactive: boolean) {
    this.#root?.classList.add("photo-widget-empty");

    const wrapper = document.createElement("div");
    wrapper.classList.add("photo-widget-upload");

    const zone = document.createElement("button");
    zone.type = "button";
    zone.classList.add("photo-widget-dropzone");
    wrapper.appendChild(zone);

    const icon = document.createElement("span");
    icon.classList.add("photo-widget-dropzone-icon");
    icon.innerHTML = uploadIcon;
    zone.appendChild(icon);

    const busyIcon = document.createElement("span");
    busyIcon.classList.add(
      "photo-widget-dropzone-icon",
      "photo-widget-busy-icon"
    );
    busyIcon.innerHTML = spinnerIcon;
    zone.appendChild(busyIcon);

    const title = document.createElement("span");
    title.classList.add("photo-widget-dropzone-title");
    title.innerText = replacing ? "Kies een andere foto" : "Kies een foto";
    zone.appendChild(title);

    const hint = document.createElement("span");
    hint.classList.add("photo-widget-dropzone-hint");
    hint.innerText = "Klik om te bladeren of sleep een afbeelding hierheen";
    zone.appendChild(hint);

    const linkForm = document.createElement("form");
    linkForm.classList.add("photo-widget-link");
    linkForm.noValidate = true;
    wrapper.appendChild(linkForm);

    const linkInput = document.createElement("input");
    linkInput.type = "text";
    linkInput.classList.add("smpp-widget-input", "photo-widget-link-input");
    linkInput.placeholder = "Link of plak";
    linkInput.spellcheck = false;
    linkInput.autocomplete = "off";
    linkForm.appendChild(linkInput);

    const linkButton = document.createElement("button");
    linkButton.type = "submit";
    linkButton.classList.add("smpp-widget-button", "photo-widget-link-button");
    linkButton.title = "Link gebruiken";
    linkButton.setAttribute("aria-label", "Link gebruiken");
    linkButton.innerHTML = arrowIcon;
    linkButton.disabled = true;
    linkForm.appendChild(linkButton);

    if (replacing) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.classList.add("smpp-widget-button", "photo-widget-cancel");
      cancel.innerText = "Annuleren";
      wrapper.appendChild(cancel);
      if (interactive) {
        cancel.addEventListener("click", () => {
          this.#editing = false;
          void this.#render();
        });
      }
    }

    if (!interactive) return wrapper;

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.hidden = true;
    fileInput.tabIndex = -1;
    wrapper.appendChild(fileInput);

    zone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (file) void this.#store(file);
    });

    zone.addEventListener("dragenter", (event) => {
      event.preventDefault();
      zone.classList.add("photo-widget-dropzone-over");
    });
    zone.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });
    zone.addEventListener("dragleave", (event) => {
      if (!zone.contains(event.relatedTarget as Node | null)) {
        zone.classList.remove("photo-widget-dropzone-over");
      }
    });
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("photo-widget-dropzone-over");
      const file = event.dataTransfer?.files?.[0];
      if (file) {
        void this.#store(file);
        return;
      }
      const link = event.dataTransfer?.getData("text/uri-list") ?? "";
      const firstLink = link.split("\n").find((line) => !line.startsWith("#"));
      if (firstLink) void this.#storeLink(firstLink);
    });

    linkInput.addEventListener("input", () => {
      linkButton.disabled = !linkInput.value.trim();
    });
    linkInput.addEventListener("paste", (event) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void this.#store(file);
            return;
          }
        }
      }
    });
    linkForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.#storeLink(linkInput.value);
    });

    return wrapper;
  }

  #createActions(interactive: boolean) {
    const actions = document.createElement("div");
    actions.classList.add("photo-widget-actions");

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.classList.add("photo-widget-action");
    editButton.innerHTML = editIcon;
    editButton.append("Wijzigen");
    actions.appendChild(editButton);
    if (!interactive) return actions;

    editButton.addEventListener("click", () => {
      this.#editing = true;
      void this.#render();
    });

    return actions;
  }

  override get frameClasses() {
    return ["smpp-widget-photo"];
  }

  override async createContent() {
    this.#applyBorder();
    this.#imageSelector.id = this.#imageId();

    const root = document.createElement("div");
    root.classList.add("photo-widget");
    this.#root = root;
    const img = await this.#loadImage();
    if (img) {
      this.#imageUrl = img.src;
      this.#showImage(root, img, true);
    } else {
      root.replaceChildren(this.#createUpload(false, true));
    }
    return root;
  }

  override createPreview() {
    const root = document.createElement("div");
    root.classList.add("photo-widget");
    const img = document.createElement("img");
    img.src = getExtensionImage("theme-backgrounds/compressed/alps.jpg");
    img.style.aspectRatio = "3 / 2";
    this.#showImage(root, img, false);
    return root;
  }

  override async onSettingsChange() {
    this.#applyBorder();
  }

  override async onRemove() {
    this.#root = null;
    this.#renderToken++;
    this.#revokeImageUrl();
    if (this.returnsToTray) return;
    const id = this.#imageId();
    for (const imageId of [id, `compressed-${id}`]) {
      await browser.runtime.sendMessage({ action: "removeImage", id: imageId });
    }
  }
}

registerWidget(new PhotoWidget());
