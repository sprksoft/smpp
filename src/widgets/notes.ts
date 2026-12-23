import { widgetNotesIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";

const SAVE_DEBOUNCE_MS = 400;
const CONFIRM_RESET_MS = 3000;

class NotesWidget extends WidgetBase {
  override get displayName() {
    return "Notities";
  }

  override get category() {
    return "school" as const;
  }

  override get description() {
    return "Een kladblok dat je notities bewaart.";
  }

  override get keywords() {
    return ["tekst", "memo", "kladblok", "notes", "notepad"];
  }

  override get icon() {
    return widgetNotesIcon;
  }

  #saveTimeout: ReturnType<typeof setTimeout> | undefined;
  #confirmTimeout: ReturnType<typeof setTimeout> | undefined;

  override defaultSettings() {
    return { text: "" };
  }

  #scheduleSave(text: string) {
    clearTimeout(this.#saveTimeout);
    this.#saveTimeout = setTimeout(() => {
      this.setSetting("text", text);
    }, SAVE_DEBOUNCE_MS);
  }

  #download(text: string) {
    const date = new Date();
    const dateText =
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0");

    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `notities-${dateText}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // The widget's markup, shared by the widget and its preview.
  #build(text: string) {
    const container = document.createElement("div");
    container.classList.add("notes-widget");

    const header = document.createElement("div");
    header.classList.add("smpp-widget-header", "notes-header");
    container.appendChild(header);

    const title = document.createElement("div");
    title.classList.add("notes-title", "smpp-widget-title");
    title.innerText = this.displayName;
    header.appendChild(title);

    const buttons = document.createElement("div");
    buttons.classList.add("notes-buttons");
    header.appendChild(buttons);

    const newButton = document.createElement("button");
    newButton.type = "button";
    newButton.classList.add(
      "smpp-widget-button",
      "notes-button",
      "notes-new-button"
    );
    newButton.innerText = "Nieuw";
    buttons.appendChild(newButton);

    const downloadButton = document.createElement("button");
    downloadButton.type = "button";
    downloadButton.classList.add("smpp-widget-button", "notes-button");
    downloadButton.innerText = "Download";
    buttons.appendChild(downloadButton);

    const textarea = document.createElement("textarea");
    textarea.classList.add("smpp-widget-input", "notes-textarea");
    textarea.placeholder = "Typ hier je notities...";
    textarea.spellcheck = false;
    textarea.value = text;
    container.appendChild(textarea);

    return { container, newButton, downloadButton, textarea };
  }

  override async createContent() {
    const { container, newButton, downloadButton, textarea } = this.#build(
      await this.getSetting("text")
    );

    textarea.addEventListener("input", () => {
      this.#scheduleSave(textarea.value);
    });

    downloadButton.addEventListener("click", () => {
      this.#download(textarea.value);
    });

    newButton.addEventListener("click", () => {
      if (!newButton.classList.contains("notes-confirm")) {
        newButton.classList.add("notes-confirm");
        newButton.innerText = "Zeker?";
        this.#confirmTimeout = setTimeout(() => {
          newButton.classList.remove("notes-confirm");
          newButton.innerText = "Nieuw";
        }, CONFIRM_RESET_MS);
        return;
      }

      clearTimeout(this.#confirmTimeout);
      newButton.classList.remove("notes-confirm");
      newButton.innerText = "Nieuw";

      textarea.value = "";
      clearTimeout(this.#saveTimeout);
      this.setSetting("text", "");
      textarea.focus();
    });

    return container;
  }

  override createPreview() {
    return this.#build(
      "Woensdag: turnzak meenemen\nBoek bibliotheek terugbrengen\nVraag over oefening 12 stellen"
    ).container;
  }

  override async onRemove() {
    clearTimeout(this.#saveTimeout);
    clearTimeout(this.#confirmTimeout);
  }
}

registerWidget(new NotesWidget());
