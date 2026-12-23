import { widgetHourglassIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";

const DAY_MS = 1000 * 60 * 60 * 24;
const HOUR_MS = 1000 * 60 * 60;
const MINUTE_MS = 1000 * 60;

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

  override defaultSettings() {
    return { date: "", label: "" };
  }

  #stopTicking() {
    if (this.#tickInterval !== undefined) {
      clearInterval(this.#tickInterval);
      this.#tickInterval = undefined;
    }
  }

  #renderSetup() {
    this.#stopTicking();
    const root = this.#root;
    if (!root) {
      return;
    }
    root.replaceChildren();

    const title = document.createElement("div");
    title.classList.add("countdown-title", "smpp-widget-title");
    title.innerText = this.displayName;
    root.appendChild(title);

    const hint = document.createElement("div");
    hint.classList.add("countdown-hint");
    hint.innerText = "Pick a moment to count down to:";
    root.appendChild(hint);

    const dateInput = document.createElement("input");
    dateInput.type = "datetime-local";
    dateInput.classList.add("countdown-input");
    root.appendChild(dateInput);

    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.classList.add("countdown-input");
    labelInput.placeholder = "Label (optional)";
    labelInput.spellcheck = false;
    labelInput.value = this.settings.label;
    root.appendChild(labelInput);

    const startButton = document.createElement("button");
    startButton.classList.add("countdown-button");
    startButton.innerText = "Start countdown";
    startButton.addEventListener("click", () => {
      void this.#saveTarget(dateInput.value, labelInput.value.trim());
    });
    root.appendChild(startButton);

    const onEnter = (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        event.preventDefault();
        void this.#saveTarget(dateInput.value, labelInput.value.trim());
      }
    };
    dateInput.addEventListener("keydown", onEnter);
    labelInput.addEventListener("keydown", onEnter);
  }

  #createUnit(label: string): { element: HTMLElement; value: HTMLElement } {
    const unit = document.createElement("div");
    unit.classList.add("countdown-unit");

    const value = document.createElement("div");
    value.classList.add("countdown-unit-value");
    value.innerText = "00";
    unit.appendChild(value);

    const unitLabel = document.createElement("div");
    unitLabel.classList.add("countdown-unit-label");
    unitLabel.innerText = label;
    unit.appendChild(unitLabel);

    return { element: unit, value };
  }

  // The countdown's markup in `root`, shared by the widget and its preview.
  #buildCountdown(root: HTMLElement, label: string) {
    root.replaceChildren();

    const header = document.createElement("div");
    header.classList.add("countdown-header");
    root.appendChild(header);

    const title = document.createElement("div");
    title.classList.add("countdown-title");
    if (!label) title.classList.add("smpp-widget-title");
    title.innerText = label || this.displayName;
    header.appendChild(title);

    const editButton = document.createElement("button");
    editButton.classList.add("countdown-edit-button");
    editButton.innerText = "Edit";
    editButton.title = "Change the countdown target";
    header.appendChild(editButton);

    const grid = document.createElement("div");
    grid.classList.add("countdown-grid");
    root.appendChild(grid);

    const units = {
      days: this.#createUnit("Days"),
      hours: this.#createUnit("Hours"),
      minutes: this.#createUnit("Minutes"),
      seconds: this.#createUnit("Seconds"),
    };
    grid.append(
      units.days.element,
      units.hours.element,
      units.minutes.element,
      units.seconds.element
    );

    const doneMessage = document.createElement("div");
    doneMessage.classList.add("countdown-done-message");
    doneMessage.innerText = "Time's up!";
    root.appendChild(doneMessage);

    // Shows `diff` milliseconds; returns false once the time is up.
    const show = (diff: number) => {
      if (diff <= 0) {
        for (const unit of Object.values(units)) unit.value.innerText = "00";
        doneMessage.classList.add("visible");
        return false;
      }
      units.days.value.innerText = String(Math.floor(diff / DAY_MS));
      units.hours.value.innerText = String(
        Math.floor((diff % DAY_MS) / HOUR_MS)
      ).padStart(2, "0");
      units.minutes.value.innerText = String(
        Math.floor((diff % HOUR_MS) / MINUTE_MS)
      ).padStart(2, "0");
      units.seconds.value.innerText = String(
        Math.floor((diff % MINUTE_MS) / 1000)
      ).padStart(2, "0");
      return true;
    };

    return { editButton, show };
  }

  #renderCountdown(target: Date, label: string) {
    this.#stopTicking();
    const root = this.#root;
    if (!root) {
      return;
    }
    const { editButton, show } = this.#buildCountdown(root, label);
    editButton.addEventListener("click", () => {
      void this.setSetting("date", "");
    });

    const update = () => {
      if (!show(target.getTime() - Date.now())) this.#stopTicking();
    };

    update();
    this.#tickInterval = setInterval(update, 1000);
  }

  #render() {
    const dateValue: string = this.settings.date;
    if (!dateValue) {
      this.#renderSetup();
      return;
    }

    const target = new Date(dateValue);
    if (isNaN(target.getTime())) {
      this.#saveTarget("", this.settings.label);
      this.#renderSetup();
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
    const { show } = this.#buildCountdown(root, "Examens");
    show(12 * DAY_MS + 8 * HOUR_MS + 46 * MINUTE_MS + 32_000);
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
