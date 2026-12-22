import { WidgetBase, registerWidget } from "./widgets.js";
import { ImageSelector, getImageURL } from "../main-features/modules/images.js";
import { imageInputSvg } from "../fixes-utils/svgs.js";

const CONFIRM_CLEAR_MS = 3000;

const clearIconSvg = `<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M7 7L17 17M7 17L17 7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

class PhotoWidget extends WidgetBase {
  #root: HTMLElement | null = null;
  #imageSelector: ImageSelector;
  #imageUrl: string | null = null;
  #editing = false;
  #renderToken = 0;

  constructor() {
    super();
    this.#imageSelector = new ImageSelector("photoWidget");
    this.#imageSelector.onStore = () => {
      this.#editing = false;
      void this.#render();
    };
  }

  override get category() {
    return "other";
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

  async #render() {
    const root = this.#root;
    if (!root) {
      return;
    }
    const token = ++this.#renderToken;
    this.#revokeImageUrl();

    let imageUrl: string | null = null;
    if (!this.#editing) {
      try {
        const result = await getImageURL(
          this.#imageId(),
          async () => "",
          false
        );
        if (result.type !== "default" && result.url) {
          imageUrl = result.url;
        }
      } catch (error) {
        console.error("Failed to load photo widget image:", error);
      }
    }
    if (token !== this.#renderToken) {
      if (imageUrl && imageUrl.startsWith("blob:")) {
        URL.revokeObjectURL(imageUrl);
      }
      return;
    }

    if (!imageUrl) {
      root.replaceChildren(this.#createUpload(this.#editing));
      return;
    }

    this.#imageUrl = imageUrl;
    const img = document.createElement("img");
    img.classList.add("photo-widget-image");
    img.alt = "Photo";
    try {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = imageUrl;
      });
    } catch {
      if (token !== this.#renderToken) {
        return;
      }
      this.#revokeImageUrl();
      root.replaceChildren(this.#createUpload(false));
      return;
    }
    if (token !== this.#renderToken) {
      return;
    }
    if (img.naturalWidth && img.naturalHeight) {
      img.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
    }
    root.replaceChildren(img, this.#createActions());
  }

  #createUpload(showCancel: boolean) {
    const wrapper = document.createElement("div");
    wrapper.classList.add("photo-widget-upload");

    if (!showCancel) {
      const icon = document.createElement("button");
      icon.type = "button";
      icon.classList.add("photo-widget-upload-icon");
      icon.title = "Upload een foto";
      icon.setAttribute("aria-label", "Upload een foto");
      icon.innerHTML = imageInputSvg;
      icon.addEventListener("click", () => {
        this.#imageSelector.fileInput.click();
      });
      wrapper.appendChild(icon);
    }

    const hint = document.createElement("div");
    hint.classList.add("photo-widget-upload-hint");
    hint.innerText = showCancel
      ? "Kies een nieuwe foto"
      : "Upload een foto of plak een link";
    wrapper.appendChild(hint);

    wrapper.appendChild(this.#imageSelector.fullContainer);

    if (showCancel) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.classList.add("photo-widget-cancel");
      cancel.innerText = "Annuleren";
      cancel.addEventListener("click", () => {
        this.#editing = false;
        void this.#render();
      });
      wrapper.appendChild(cancel);
    }

    return wrapper;
  }

  #createActions() {
    const actions = document.createElement("div");
    actions.classList.add("photo-widget-actions");

    const changeButton = document.createElement("button");
    changeButton.type = "button";
    changeButton.classList.add("photo-widget-action", "photo-widget-change");
    changeButton.title = "Nieuwe foto";
    changeButton.setAttribute("aria-label", "Nieuwe foto");
    changeButton.innerHTML = imageInputSvg;
    changeButton.addEventListener("click", () => {
      this.#editing = true;
      void this.#render();
    });
    actions.appendChild(changeButton);

    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.classList.add("photo-widget-action", "photo-widget-clear");
    clearButton.title = "Foto wissen";
    clearButton.setAttribute("aria-label", "Foto wissen");
    clearButton.innerHTML = clearIconSvg;

    let confirming = false;
    let confirmTimeout: ReturnType<typeof setTimeout> | undefined;
    const resetClearButton = () => {
      confirming = false;
      clearButton.classList.remove("confirming");
      clearButton.title = "Foto wissen";
      clearButton.innerHTML = clearIconSvg;
    };
    clearButton.addEventListener("click", () => {
      if (!confirming) {
        confirming = true;
        clearButton.classList.add("confirming");
        clearButton.title = "Klik nog eens om de foto te wissen";
        clearButton.innerHTML = "Zeker?";
        confirmTimeout = setTimeout(resetClearButton, CONFIRM_CLEAR_MS);
        return;
      }
      clearTimeout(confirmTimeout);
      resetClearButton();
      void this.#clearImage();
    });
    actions.appendChild(clearButton);

    return actions;
  }

  async #clearImage() {
    const selector = this.#imageSelector;
    selector.linkInput.value = "";
    selector.clearButton.classList.remove("active");
    selector.fileInputButton.classList.remove("active");
    await selector.storeImage();
  }

  override async createContent() {
    this.element.classList.add("smpp-widget-photo");
    this.#applyBorder();
    this.#imageSelector.id = this.#imageId();

    const root = document.createElement("div");
    root.classList.add("photo-widget");
    this.#root = root;
    await this.#render();
    return root;
  }

  override async createPreview() {
    this.element.classList.add("smpp-widget-photo");
    const container = document.createElement("div");
    container.classList.add("photo-widget-preview");

    const icon = document.createElement("div");
    icon.classList.add("photo-widget-preview-icon");
    icon.innerHTML = imageInputSvg;
    container.appendChild(icon);

    const title = document.createElement("div");
    title.classList.add("photo-widget-preview-title");
    title.innerText = "Photo";
    container.appendChild(title);

    return container;
  }

  override async onSettingsChange() {
    this.#applyBorder();
  }

  override async onRemove() {
    this.#root = null;
    this.#renderToken++;
    this.#revokeImageUrl();
  }
}

registerWidget(new PhotoWidget());
