import { widgetHourglassIcon } from "../fixes-utils/svgs.js";
import {
  createDateField,
  createTimeField,
} from "../main-features/modules/date-time-picker/picker-field.js";
import { toDateValue } from "../main-features/modules/date-time-picker/values.js";
import { WidgetBase, registerWidget } from "./widgets.js";

const DAY_MS = 1000 * 60 * 60 * 24;
const HOUR_MS = 1000 * 60 * 60;
const MINUTE_MS = 1000 * 60;

const pencilIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.17 6.81a2.83 2.83 0 0 0-4-4L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/></svg>`;

interface CountdownParts {
  value: string;
  unit: string;
  rest: string;
}

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many;
}

function splitRemaining(diff: number): CountdownParts {
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  const seconds = Math.floor((diff % MINUTE_MS) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");

  if (days > 0) {
    return {
      value: String(days),
      unit: plural(days, "dag", "dagen"),
      rest: `${hours} u ${pad(minutes)} min ${pad(seconds)} s`,
    };
  }
  if (hours > 0) {
    return {
      value: String(hours),
      unit: "uur",
      rest: `${pad(minutes)} min ${pad(seconds)} s`,
    };
  }
  if (minutes > 0) {
    return {
      value: String(minutes),
      unit: plural(minutes, "minuut", "minuten"),
      rest: `${pad(seconds)} s`,
    };
  }
  return {
    value: String(seconds),
    unit: plural(seconds, "seconde", "seconden"),
    rest: "",
  };
}

function formatTarget(target: Date) {
  const options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  };
  if (target.getFullYear() !== new Date().getFullYear()) {
    options.year = "numeric";
  }
  const date = target.toLocaleDateString("nl-BE", options);
  if (target.getHours() === 0 && target.getMinutes() === 0) return date;
  const time = target.toLocaleTimeString("nl-BE", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} om ${time}`;
}

function splitDateValue(value: string) {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

class CountdownWidget extends WidgetBase {
  override get displayName() {
    return "Aftellen";
  }

  override get category() {
    return "everyday" as const;
  }

  override get description() {
    return "Telt af naar een moment, zoals de vakantie.";
  }

  override get keywords() {
    return ["vakantie", "examen", "aftellen", "countdown", "days", "timer"];
  }

  override get icon() {
    return widgetHourglassIcon;
  }

  #root: HTMLElement | null = null;
  #tickInterval: ReturnType<typeof setInterval> | undefined;
  #editing = false;

  override defaultSettings() {
    return { date: "", label: "" };
  }

  #stopTicking() {
    if (this.#tickInterval !== undefined) {
      clearInterval(this.#tickInterval);
      this.#tickInterval = undefined;
    }
  }

  #createField(labelText: string, control: HTMLElement) {
    const isInput = control instanceof HTMLInputElement;
    const field = document.createElement(isInput ? "label" : "div");
    field.classList.add("countdown-field");
    const label = document.createElement("span");
    label.classList.add("countdown-field-label");
    label.textContent = labelText;
    if (isInput) control.classList.add("smpp-widget-input", "countdown-input");
    field.append(label, control);
    return field;
  }

  #renderSetup() {
    this.#stopTicking();
    const root = this.#root;
    if (!root) return;
    root.replaceChildren();
    root.classList.remove("is-done");

    const hasTarget = !!this.settings.date;
    const current = splitDateValue(this.settings.date);

    const title = document.createElement("div");
    title.classList.add("countdown-title", "smpp-widget-title");
    title.textContent = this.displayName;

    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.placeholder = "Bijvoorbeeld kerstvakantie";
    labelInput.spellcheck = false;
    labelInput.maxLength = 40;
    labelInput.value = this.settings.label;

    const clearError = () => (error.textContent = "");
    const dateField = createDateField({
      label: "Datum",
      value: current.date,
      placeholder: "Kies",
      min: toDateValue(new Date()),
      onChange: clearError,
    });
    const timeField = createTimeField({
      label: "Uur",
      value: current.time === "00:00" ? "" : current.time,
      placeholder: "00:00",
      onChange: clearError,
    });

    const when = document.createElement("div");
    when.classList.add("countdown-when");
    when.append(
      this.#createField("Datum", dateField.element),
      this.#createField("Uur", timeField.element)
    );

    const error = document.createElement("div");
    error.classList.add("countdown-error");
    error.setAttribute("role", "alert");

    const actions = document.createElement("div");
    actions.classList.add("countdown-actions");

    if (hasTarget) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.classList.add("smpp-widget-button", "countdown-action");
      cancel.textContent = "Annuleren";
      cancel.addEventListener("click", () => {
        this.#editing = false;
        this.#render();
      });
      actions.appendChild(cancel);
    }

    const save = document.createElement("button");
    save.type = "button";
    save.classList.add(
      "smpp-widget-button",
      "countdown-action",
      "countdown-primary"
    );
    save.textContent = hasTarget ? "Opslaan" : "Start aftellen";
    actions.appendChild(save);

    const submit = () => {
      if (dateField.isInvalid) {
        error.textContent = "Die datum klopt niet. Typ bijvoorbeeld 24/12.";
        dateField.input.focus();
        return;
      }
      if (timeField.isInvalid) {
        error.textContent = "Dat uur klopt niet. Typ bijvoorbeeld 16:30.";
        timeField.input.focus();
        return;
      }
      if (!dateField.value) {
        error.textContent = "Kies een datum.";
        dateField.input.focus();
        return;
      }
      const value = `${dateField.value}T${timeField.value || "00:00"}`;
      const target = new Date(value);
      if (isNaN(target.getTime())) {
        error.textContent = "Dat is geen geldige datum.";
        return;
      }
      if (target.getTime() <= Date.now()) {
        error.textContent = "Kies een moment in de toekomst.";
        return;
      }
      this.#editing = false;
      void this.#saveTarget(value, labelInput.value.trim());
    };

    save.addEventListener("click", submit);
    for (const input of [labelInput, dateField.element, timeField.element]) {
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        }
      });
      input.addEventListener("input", clearError);
    }

    root.append(
      title,
      this.#createField("Waarvoor tel je af?", labelInput),
      when,
      error,
      actions
    );
  }

  #buildCountdown(root: HTMLElement, label: string, target: Date) {
    root.replaceChildren();

    const header = document.createElement("div");
    header.classList.add("smpp-widget-header", "countdown-header");

    const title = document.createElement("div");
    title.classList.add("countdown-title");
    if (!label) title.classList.add("smpp-widget-title");
    title.textContent = label || this.displayName;

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.classList.add("smpp-widget-button", "countdown-edit-button");
    editButton.innerHTML = pencilIcon;
    editButton.title = "Wijzigen";
    editButton.setAttribute("aria-label", "Aftellen wijzigen");
    header.append(title, editButton);

    const hero = document.createElement("div");
    hero.classList.add("countdown-hero");
    const value = document.createElement("span");
    value.classList.add("countdown-value");
    const unit = document.createElement("span");
    unit.classList.add("countdown-unit");
    hero.append(value, unit);

    const rest = document.createElement("div");
    rest.classList.add("countdown-rest");

    const footer = document.createElement("div");
    footer.classList.add("countdown-target");
    footer.textContent = formatTarget(target);

    root.append(header, hero, rest, footer);

    const show = (diff: number) => {
      const done = diff <= 0;
      root.classList.toggle("is-done", done);
      if (done) {
        value.textContent = "Het is zover!";
        unit.textContent = "";
        rest.textContent = "";
        rest.hidden = true;
        return false;
      }
      const parts = splitRemaining(diff);
      value.textContent = parts.value;
      unit.textContent = parts.unit;
      rest.textContent = parts.rest;
      rest.hidden = !parts.rest;
      return true;
    };

    return { editButton, show };
  }

  #renderCountdown(target: Date, label: string) {
    this.#stopTicking();
    const root = this.#root;
    if (!root) return;
    const { editButton, show } = this.#buildCountdown(root, label, target);
    editButton.addEventListener("click", () => {
      this.#editing = true;
      this.#render();
    });

    const update = () => {
      if (!show(target.getTime() - Date.now())) this.#stopTicking();
    };

    update();
    this.#tickInterval = setInterval(update, 1000);
  }

  #render() {
    const dateValue: string = this.settings.date;
    if (!dateValue || this.#editing) {
      this.#renderSetup();
      return;
    }

    const target = new Date(dateValue);
    if (isNaN(target.getTime())) {
      void this.#saveTarget("", this.settings.label);
      return;
    }

    this.#renderCountdown(target, this.settings.label);
  }

  async #saveTarget(dateValue: string, label: string) {
    await this.setSetting("label", label);
    await this.setSetting("date", dateValue);
  }

  override async createContent() {
    const root = document.createElement("div");
    root.classList.add("countdown-widget");
    this.#root = root;
    this.#render();
    return root;
  }

  override createPreview() {
    const root = document.createElement("div");
    root.classList.add("countdown-widget");
    const target = new Date(Date.now() + 12 * DAY_MS);
    target.setHours(16, 0, 0, 0);
    const { show } = this.#buildCountdown(root, "Kerstvakantie", target);
    show(target.getTime() - Date.now());
    return root;
  }

  override async onSettingsChange() {
    this.#render();
  }

  override async onRemove() {
    this.#stopTicking();
  }
}

registerWidget(new CountdownWidget());
