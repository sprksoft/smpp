import { uiMinusIcon, uiPlusIcon } from "../../../fixes-utils/svgs.js";
import type { PickerPanel } from "./calendar-panel.js";
import { fromTimeValue, toTimeValue } from "./values.js";

type TimeOptions = {
  value: string;
  onChange: (value: string) => void;
  onDone: () => void;
};

type RingOptions = {
  name: "hours" | "minutes";
  label: string;
  size: number;
  labelStep: number;
  coverDistance: number;
  clickStep: number;
  pageStep: number;
  current: () => number;
  onPick: (value: number) => void;
};

const DAY_MINUTES = 24 * 60;
const DRAG_THRESHOLD = 4;

const pad = (value: number) => String(value).padStart(2, "0");

function createRing(options: RingOptions) {
  const { size } = options;
  let selected: number | undefined;
  let knobAngle: number | null = null;

  const element = document.createElement("div");
  element.className = "smpp-picker-ring";
  element.dataset["ring"] = options.name;
  element.tabIndex = 0;
  element.setAttribute("role", "slider");
  element.setAttribute("aria-label", options.label);
  element.setAttribute("aria-valuemin", "0");
  element.setAttribute("aria-valuemax", String(size - 1));

  const labels: { value: number; element: HTMLElement }[] = [];
  for (let value = 0; value < size; value += options.labelStep) {
    const label = document.createElement("span");
    label.className = "smpp-picker-mark";
    label.textContent = pad(value);
    label.style.setProperty("--angle", `${(value / size) * 360}deg`);
    label.classList.toggle("is-quarter", value % (size / 4) === 0);
    labels.push({ value, element: label });
    element.appendChild(label);
  }

  const knob = document.createElement("span");
  knob.className = "smpp-picker-mark smpp-picker-knob";
  knob.hidden = true;
  element.appendChild(knob);

  function valueAt(event: PointerEvent, step: number) {
    const box = element.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const turn = Math.atan2(x, -y) / (2 * Math.PI) + 1;
    return (Math.round((turn * size) / step) * step) % size;
  }

  element.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    element.classList.add("is-pointer");
    element.focus({ preventScroll: true });
    element.setPointerCapture(event.pointerId);
    const start = { x: event.clientX, y: event.clientY };
    let dragging = false;
    options.onPick(valueAt(event, options.clickStep));

    const onMove = (move: PointerEvent) => {
      const distance = Math.hypot(
        move.clientX - start.x,
        move.clientY - start.y
      );
      if (!dragging && distance < DRAG_THRESHOLD) return;
      dragging = true;
      element.classList.add("is-dragging");
      const value = valueAt(move, 1);
      if (value !== selected) options.onPick(value);
    };
    const onEnd = () => {
      element.classList.remove("is-dragging");
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("lostpointercapture", onEnd);
    };
    element.addEventListener("pointermove", onMove);
    element.addEventListener("lostpointercapture", onEnd);
  });

  element.addEventListener("keydown", (event) => {
    const current = options.current();
    const steps: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      PageDown: current - options.pageStep,
      PageUp: current + options.pageStep,
      Home: 0,
      End: size - 1,
    };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    element.classList.remove("is-pointer");
    options.onPick((next + size) % size);
  });

  return {
    element,
    render(value: number | undefined) {
      selected = value;
      knob.hidden = value === undefined;
      element.setAttribute("aria-valuenow", String(value ?? 0));
      element.setAttribute(
        "aria-valuetext",
        value === undefined ? "Niet gekozen" : pad(value)
      );
      for (const label of labels) {
        const distance = Math.abs(label.value - (value ?? Infinity));
        const covered =
          Math.min(distance, size - distance) < options.coverDistance;
        label.element.classList.toggle("is-covered", covered);
      }
      if (value === undefined) {
        knobAngle = null;
        return;
      }
      const angle = (value / size) * 360;
      const from: number = knobAngle ?? angle;
      const turn = ((((angle - from) % 360) + 540) % 360) - 180;
      knobAngle = from + turn;
      knob.textContent = pad(value);
      knob.style.setProperty("--angle", `${knobAngle}deg`);
    },
  };
}

export function createTimePanel(options: TimeOptions): PickerPanel {
  let time = fromTimeValue(options.value);

  const element = document.createElement("div");
  element.className = "smpp-picker-time";

  const dial = document.createElement("div");
  dial.className = "smpp-picker-dial";

  const hours = createRing({
    name: "hours",
    label: "Uur",
    size: 24,
    labelStep: 1,
    coverDistance: 1,
    clickStep: 1,
    pageStep: 6,
    current: () => currentTime().hours,
    onPick: (hour) => change(hour, time?.minutes ?? 0),
  });
  const minutes = createRing({
    name: "minutes",
    label: "Minuten",
    size: 60,
    labelStep: 5,
    coverDistance: 3,
    clickStep: 5,
    pageStep: 5,
    current: () => time?.minutes ?? 0,
    onPick: (minute) => change(currentTime().hours, minute),
  });

  const center = document.createElement("div");
  center.className = "smpp-picker-center";
  const display = document.createElement("div");
  display.className = "smpp-picker-clock";
  display.setAttribute("aria-live", "polite");
  const hourText = document.createElement("span");
  hourText.dataset["part"] = "hours";
  const separator = document.createElement("span");
  separator.textContent = ":";
  const minuteText = document.createElement("span");
  minuteText.dataset["part"] = "minutes";
  display.append(hourText, separator, minuteText);
  const steppers = document.createElement("div");
  steppers.className = "smpp-picker-steppers";
  steppers.append(
    stepButton(uiMinusIcon, "Minuut vroeger", -1),
    stepButton(uiPlusIcon, "Minuut later", 1)
  );
  center.append(display, steppers);

  dial.append(hours.element, minutes.element, center);
  element.appendChild(dial);

  function currentTime() {
    const now = new Date();
    return time ?? { hours: now.getHours(), minutes: now.getMinutes() };
  }

  function stepButton(icon: string, label: string, amount: number) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "smpp-picker-step";
    button.innerHTML = icon;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.addEventListener("click", () => {
      const current = currentTime();
      const total =
        (current.hours * 60 + current.minutes + amount + DAY_MINUTES) %
        DAY_MINUTES;
      change(Math.floor(total / 60), total % 60);
    });
    return button;
  }

  function change(nextHours: number, nextMinutes: number) {
    time = { hours: nextHours, minutes: nextMinutes };
    render();
    options.onChange(toTimeValue(nextHours, nextMinutes));
  }

  function render() {
    hourText.textContent = time ? pad(time.hours) : "–";
    minuteText.textContent = time ? pad(time.minutes) : "–";
    hours.render(time?.hours);
    minutes.render(time?.minutes);
  }

  dial.addEventListener("keydown", (event) => {
    const onRing =
      event.target instanceof Element &&
      event.target.closest(".smpp-picker-ring");
    if (event.key !== "Enter" || !onRing) return;
    event.preventDefault();
    options.onDone();
  });

  render();

  return {
    element,
    focus: () => hours.element.focus(),
    setValue(value) {
      time = fromTimeValue(value);
      render();
    },
  };
}
