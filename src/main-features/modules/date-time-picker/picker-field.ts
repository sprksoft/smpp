import {
  widgetCalendarIcon,
  widgetClockIcon,
} from "../../../fixes-utils/svgs.js";
import { createCalendarPanel, type PickerPanel } from "./calendar-panel.js";
import { createPopover } from "./popover.js";
import { createTimePanel } from "./time-panel.js";
import {
  formatDateValue,
  parseDateText,
  parseTimeText,
  toDateValue,
  toTimeValue,
} from "./values.js";

export type PickerField = {
  element: HTMLElement;
  input: HTMLInputElement;
  readonly value: string;
  readonly isInvalid: boolean;
};

type FieldOptions = {
  label: string;
  value?: string;
  placeholder?: string;
  onChange?: (value: string) => void;
};

type DateFieldOptions = FieldOptions & {
  min?: string;
  max?: string;
};

type FieldKind = {
  icon: string;
  shortcut: string;
  shortcutValue: () => string;
  staysOpen: boolean;
  openValue?: string;
  format: (value: string) => string;
  parse: (text: string) => string | null;
  createPanel: (
    value: string,
    onChange: (value: string) => void,
    onDone: () => void
  ) => PickerPanel;
};

function createField(kind: FieldKind, options: FieldOptions): PickerField {
  let value = options.value ?? "";
  let invalid = false;
  let panel: PickerPanel | null = null;

  const element = document.createElement("div");
  element.className = "smpp-picker-field";

  const input = document.createElement("input");
  input.type = "text";
  input.className = "smpp-widget-input";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = options.placeholder ?? "";
  input.value = kind.format(value);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-label", options.label);
  input.setAttribute("aria-haspopup", "dialog");
  input.setAttribute("aria-expanded", "false");

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "smpp-picker-toggle";
  toggle.tabIndex = -1;
  toggle.innerHTML = kind.icon;
  toggle.setAttribute("aria-label", `${options.label} kiezen`);
  element.append(input, toggle);

  const popover = createPopover(element, `${options.label} kiezen`, () => {
    panel = null;
    input.setAttribute("aria-expanded", "false");
  });

  function setInvalid(nextInvalid: boolean) {
    invalid = nextInvalid;
    input.setAttribute("aria-invalid", String(nextInvalid));
  }

  function setValue(nextValue: string) {
    setInvalid(false);
    if (nextValue === value) return;
    value = nextValue;
    options.onChange?.(value);
  }

  function choose(nextValue: string) {
    setValue(nextValue);
    input.value = kind.format(nextValue);
  }

  function closeToInput() {
    input.focus();
    popover.close();
  }

  function createFooter() {
    const footer = document.createElement("div");
    footer.className = "smpp-picker-footer";
    const add = (text: string, nextValue?: () => string) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "smpp-picker-action";
      button.textContent = text;
      button.addEventListener("click", () => {
        if (nextValue) choose(nextValue());
        closeToInput();
      });
      footer.appendChild(button);
    };
    add("Wissen", () => "");
    add(kind.shortcut, kind.shortcutValue);
    if (kind.staysOpen) add("Klaar");
    return footer;
  }

  function open() {
    if (popover.isOpen) return;
    if (kind.openValue && input.value.trim() === "") {
      choose(kind.openValue);
      input.select();
    }
    panel = kind.createPanel(value, choose, closeToInput);
    const content = document.createElement("div");
    content.className = "smpp-picker-content";
    content.append(panel.element, createFooter());
    popover.open(content);
    input.setAttribute("aria-expanded", "true");
  }

  function commitText() {
    const text = input.value.trim();
    const parsed = text === "" ? "" : kind.parse(text);
    if (parsed === null) {
      setValue("");
      setInvalid(true);
      return;
    }
    choose(parsed);
  }

  input.addEventListener("click", open);
  input.addEventListener("change", commitText);
  input.addEventListener("input", () => {
    setInvalid(false);
    const parsed = kind.parse(input.value);
    if (parsed) panel?.setValue(parsed);
  });

  toggle.addEventListener("click", () => {
    if (popover.isOpen) {
      popover.close();
      return;
    }
    open();
    input.focus();
  });

  element.addEventListener("keydown", (event) => {
    const fromInput = event.target === input;
    if (event.key === "Escape" && popover.isOpen) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeToInput();
    } else if (event.key === "ArrowDown" && fromInput) {
      event.preventDefault();
      if (input.value !== kind.format(value)) commitText();
      open();
      panel?.focus();
    } else if (event.key === "Enter" && fromInput) {
      commitText();
      if (popover.isOpen) {
        event.preventDefault();
        event.stopImmediatePropagation();
        popover.close();
      }
    } else if (event.key === "Enter") {
      event.stopImmediatePropagation();
    }
  });

  return {
    element,
    input,
    get value() {
      return value;
    },
    get isInvalid() {
      return invalid;
    },
  };
}

export function createDateField(options: DateFieldOptions): PickerField {
  return createField(
    {
      icon: widgetCalendarIcon,
      shortcut: "Vandaag",
      shortcutValue: () => toDateValue(new Date()),
      staysOpen: false,
      format: formatDateValue,
      parse: parseDateText,
      createPanel: (value, onChange, onDone) =>
        createCalendarPanel({
          value,
          min: options.min,
          max: options.max,
          onPick: (picked) => {
            onChange(picked);
            onDone();
          },
        }),
    },
    options
  );
}

export function createTimeField(options: FieldOptions): PickerField {
  return createField(
    {
      icon: widgetClockIcon,
      shortcut: "Nu",
      shortcutValue: () => {
        const now = new Date();
        return toTimeValue(now.getHours(), now.getMinutes());
      },
      staysOpen: true,
      openValue: "00:00",
      format: (value) => value,
      parse: parseTimeText,
      createPanel: (value, onChange, onDone) =>
        createTimePanel({ value, onChange, onDone }),
    },
    options
  );
}
