import { widgetNotesIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";

const SAVE_DEBOUNCE_MS = 400;
const UNDO_MS = 6000;
const MIN_LINES = 8;

function trimNote(value: string) {
  return value.trimEnd();
}

function padNote(value: string) {
  const missing = MIN_LINES - value.split("\n").length;
  return missing > 0 ? value + "\n".repeat(missing) : value;
}

function setNoteValue(textarea: HTMLTextAreaElement, value: string) {
  if (textarea.value === value) return;
  const { selectionStart, selectionEnd } = textarea;
  textarea.value = value;
  textarea.setSelectionRange(
    Math.min(selectionStart, value.length),
    Math.min(selectionEnd, value.length)
  );
}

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
    clearButton.hidden = trimNote(text) === "";
    header.appendChild(clearButton);

    const textarea = document.createElement("textarea");
    textarea.classList.add("notes-textarea");
    textarea.ariaLabel = this.displayName;
    textarea.spellcheck = false;
    textarea.value = padNote(text);
    textarea.setSelectionRange(text.length, text.length);

    const placeholder = document.createElement("div");
    placeholder.classList.add("notes-placeholder");
    placeholder.ariaHidden = "true";
    placeholder.innerText = "Schrijf hier iets...";
    placeholder.hidden = trimNote(text) !== "";

    const surface = document.createElement("div");
    surface.classList.add("notes-surface");
    surface.append(textarea, placeholder);
    container.appendChild(surface);

    return { container, clearButton, textarea, placeholder };
  }

  override async createContent() {
    const { container, clearButton, textarea, placeholder } = this.#build(
      await this.getSetting("text")
    );

    let undoText: string | null = null;

    const refresh = () => {
      clearTimeout(this.#undoTimeout);
      undoText = null;
      clearButton.innerText = "Wissen";
      clearButton.classList.remove("notes-action--undo");
      const isEmpty = trimNote(textarea.value) === "";
      clearButton.hidden = isEmpty;
      placeholder.hidden = !isEmpty;
    };

    textarea.addEventListener("input", (event) => {
      if (!(event instanceof InputEvent && event.isComposing)) {
        setNoteValue(textarea, padNote(textarea.value));
      }
      this.#scheduleSave(trimNote(textarea.value));
      refresh();
    });

    textarea.addEventListener("blur", () => {
      setNoteValue(textarea, padNote(trimNote(textarea.value)));
      this.#flushSave();
    });

    clearButton.addEventListener("click", () => {
      if (undoText !== null) {
        const restored = undoText;
        textarea.value = padNote(restored);
        this.#scheduleSave(restored);
        this.#flushSave();
        refresh();
        textarea.focus();
        textarea.setSelectionRange(restored.length, restored.length);
        return;
      }

      undoText = trimNote(textarea.value);
      textarea.value = padNote("");
      textarea.setSelectionRange(0, 0);
      placeholder.hidden = false;
      this.#scheduleSave("");
      this.#flushSave();
      clearButton.innerText = "Ongedaan maken";
      clearButton.classList.add("notes-action--undo");
      this.#undoTimeout = setTimeout(refresh, UNDO_MS);
    });

    return container;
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
