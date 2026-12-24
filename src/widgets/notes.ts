import { widgetNotesIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";

const SAVE_DEBOUNCE_MS = 400;
const UNDO_MS = 6000;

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
  #undoTimeout: ReturnType<typeof setTimeout> | undefined;
  #pendingText: string | null = null;

  override defaultSettings() {
    return { text: "" };
  }

  #scheduleSave(text: string) {
    clearTimeout(this.#saveTimeout);
    this.#pendingText = text;
    this.#saveTimeout = setTimeout(() => {
      this.#flushSave();
    }, SAVE_DEBOUNCE_MS);
  }

  #flushSave() {
    clearTimeout(this.#saveTimeout);
    if (this.#pendingText === null) return;
    const text = this.#pendingText;
    this.#pendingText = null;
    this.setSetting("text", text);
  }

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

    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.classList.add("notes-action");
    clearButton.innerText = "Wissen";
    clearButton.hidden = text.length === 0;
    header.appendChild(clearButton);

    const textarea = document.createElement("textarea");
    textarea.classList.add("notes-textarea");
    textarea.placeholder = "Schrijf hier iets...";
    textarea.spellcheck = false;
    textarea.value = text;
    const surface = document.createElement("div");
    surface.classList.add("notes-surface");
    surface.appendChild(textarea);
    container.appendChild(surface);

    return { container, clearButton, textarea };
  }

  override async createContent() {
    const { container, clearButton, textarea } = this.#build(
      await this.getSetting("text")
    );

    let undoText: string | null = null;

    const showClear = () => {
      clearTimeout(this.#undoTimeout);
      undoText = null;
      clearButton.innerText = "Wissen";
      clearButton.classList.remove("notes-action--undo");
      clearButton.hidden = textarea.value.length === 0;
    };

    textarea.addEventListener("input", () => {
      this.#scheduleSave(textarea.value);
      showClear();
    });

    textarea.addEventListener("click", (event) => {
      if (textarea.selectionStart !== textarea.value.length) return;
      const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight);
      if (!lineHeight) return;
      const rect = textarea.getBoundingClientRect();
      const clickedLine = Math.floor(
        (event.clientY - rect.top + textarea.scrollTop) / lineHeight
      );
      const usedLines = this.#contentLines(textarea, lineHeight);
      const missing = clickedLine - usedLines + 1;
      if (missing <= 0) return;
      textarea.setRangeText(
        "\n".repeat(missing),
        textarea.value.length,
        textarea.value.length,
        "end"
      );
      this.#scheduleSave(textarea.value);
      showClear();
    });

    textarea.addEventListener("blur", () => {
      const trimmed = textarea.value.replace(/\s+$/, "");
      if (trimmed !== textarea.value) {
        textarea.value = trimmed;
        this.#scheduleSave(trimmed);
        showClear();
      }
      this.#flushSave();
    });

    clearButton.addEventListener("click", () => {
      if (undoText !== null) {
        textarea.value = undoText;
        this.#scheduleSave(undoText);
        this.#flushSave();
        showClear();
        textarea.focus();
        textarea.setSelectionRange(undoText.length, undoText.length);
        return;
      }

      undoText = textarea.value;
      textarea.value = "";
      this.#scheduleSave("");
      this.#flushSave();
      clearButton.innerText = "Ongedaan maken";
      clearButton.classList.add("notes-action--undo");
      this.#undoTimeout = setTimeout(showClear, UNDO_MS);
    });

    return container;
  }

  #contentLines(textarea: HTMLTextAreaElement, lineHeight: number) {
    const { height, minHeight } = textarea.style;
    const fieldSizing = textarea.style.getPropertyValue("field-sizing");
    const scrollTop = textarea.scrollTop;
    textarea.style.setProperty("field-sizing", "fixed");
    textarea.style.minHeight = "0";
    textarea.style.height = "0";
    const lines = Math.max(1, Math.round(textarea.scrollHeight / lineHeight));
    textarea.style.height = height;
    textarea.style.minHeight = minHeight;
    textarea.style.setProperty("field-sizing", fieldSizing);
    textarea.scrollTop = scrollTop;
    return lines;
  }

  override createPreview() {
    return this.#build(
      "Woensdag: turnzak meenemen\nBoek bibliotheek terugbrengen\nVraag over oefening 12 stellen"
    ).container;
  }

  override async onRemove() {
    clearTimeout(this.#undoTimeout);
    clearTimeout(this.#saveTimeout);
    this.#pendingText = null;
  }
}

registerWidget(new NotesWidget());
