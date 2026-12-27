import {
  uiChevronLeftIcon,
  uiChevronRightIcon,
} from "../../../fixes-utils/svgs.js";
import { markHoliday } from "../../../common/holidays.js";
import { addDays, addMonths, fromDateValue, toDateValue } from "./values.js";

type Level = "days" | "months" | "years";

type LevelView = {
  columns: number;
  title: (cursor: Date) => string;
  cells: (cursor: Date) => Date[];
  label: (date: Date) => string;
  description: (date: Date) => string;
  key: (date: Date) => string;
  step: (date: Date, amount: number) => Date;
  page: (date: Date, amount: number) => Date;
  isOutside: (date: Date, cursor: Date) => boolean;
  lastDay: (date: Date) => Date;
};

export type PickerPanel = {
  element: HTMLElement;
  setValue: (value: string) => void;
  focus: () => void;
};

type CalendarOptions = {
  value: string;
  min?: string | undefined;
  max?: string | undefined;
  onPick: (value: string) => void;
};

const YEARS_PER_PAGE = 12;
const LEVELS: Level[] = ["days", "months", "years"];
const WEEKDAYS = ["ma", "di", "wo", "do", "vr", "za", "zo"];

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("nl-BE", options);
  return (date: Date) => formatter.format(date);
};

const yearPageStart = (date: Date) => {
  const base = new Date().getFullYear() - 1;
  const pages = Math.floor((date.getFullYear() - base) / YEARS_PER_PAGE);
  return base + pages * YEARS_PER_PAGE;
};

const range = (length: number) => Array.from({ length }, (_, index) => index);

const VIEWS: Record<Level, LevelView> = {
  days: {
    columns: 7,
    title: format({ month: "long", year: "numeric" }),
    cells: (cursor) => {
      const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const offset = (first.getDay() + 6) % 7;
      return range(42).map((index) => addDays(first, index - offset));
    },
    label: (date) => String(date.getDate()),
    description: format({
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    key: toDateValue,
    step: addDays,
    page: addMonths,
    isOutside: (date, cursor) => date.getMonth() !== cursor.getMonth(),
    lastDay: (date) => date,
  },
  months: {
    columns: 3,
    title: (cursor) => String(cursor.getFullYear()),
    cells: (cursor) =>
      range(12).map((month) => new Date(cursor.getFullYear(), month, 1)),
    label: format({ month: "short" }),
    description: format({ month: "long", year: "numeric" }),
    key: (date) => toDateValue(date).slice(0, 7),
    step: addMonths,
    page: (date, amount) => addMonths(date, amount * 12),
    isOutside: () => false,
    lastDay: (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0),
  },
  years: {
    columns: 3,
    title: (cursor) => {
      const start = yearPageStart(cursor);
      return `${start} – ${start + YEARS_PER_PAGE - 1}`;
    },
    cells: (cursor) =>
      range(YEARS_PER_PAGE).map(
        (index) => new Date(yearPageStart(cursor) + index, 0, 1)
      ),
    label: (date) => String(date.getFullYear()),
    description: (date) => String(date.getFullYear()),
    key: (date) => toDateValue(date).slice(0, 4),
    step: (date, amount) => addMonths(date, amount * 12),
    page: (date, amount) => addMonths(date, amount * 12 * YEARS_PER_PAGE),
    isOutside: () => false,
    lastDay: (date) => new Date(date.getFullYear(), 11, 31),
  },
};

function navButton(icon: string, onClick: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "smpp-picker-nav";
  button.innerHTML = icon;
  button.addEventListener("click", onClick);
  return button;
}

export function createCalendarPanel(options: CalendarOptions): PickerPanel {
  let value = options.value;
  let level: Level = "days";
  let cursor = clamp(fromDateValue(value) ?? new Date());

  const element = document.createElement("div");
  element.className = "smpp-picker-calendar";

  const header = document.createElement("div");
  header.className = "smpp-picker-header";
  const title = document.createElement("button");
  title.type = "button";
  title.className = "smpp-picker-title";
  title.setAttribute("aria-live", "polite");
  const previous = navButton(uiChevronLeftIcon, () => turnPage(-1));
  previous.setAttribute("aria-label", "Vorige");
  const next = navButton(uiChevronRightIcon, () => turnPage(1));
  next.setAttribute("aria-label", "Volgende");
  header.append(previous, title, next);

  const grid = document.createElement("div");
  grid.className = "smpp-picker-grid";
  element.append(header, grid);

  function clamp(date: Date) {
    const key = toDateValue(date);
    if (options.min && key < options.min) {
      return fromDateValue(options.min) ?? date;
    }
    if (options.max && key > options.max) {
      return fromDateValue(options.max) ?? date;
    }
    return date;
  }

  function isDisabled(date: Date) {
    const lastDay = VIEWS[level].lastDay(date);
    return (
      (!!options.min && toDateValue(lastDay) < options.min) ||
      (!!options.max && toDateValue(date) > options.max)
    );
  }

  function turnPage(amount: number) {
    cursor = clamp(VIEWS[level].page(cursor, amount));
    render();
  }

  function setLevel(nextLevel: Level) {
    const zoomIn = LEVELS.indexOf(nextLevel) < LEVELS.indexOf(level);
    level = nextLevel;
    render(zoomIn ? "in" : "out");
  }

  function pick(date: Date) {
    if (level === "days") {
      value = toDateValue(date);
      cursor = date;
      render();
      options.onPick(value);
      return;
    }
    const day = level === "years" ? addMonths(date, cursor.getMonth()) : date;
    const lastDay = addDays(addMonths(day, 1), -1).getDate();
    cursor = clamp(
      new Date(
        day.getFullYear(),
        day.getMonth(),
        Math.min(cursor.getDate(), lastDay)
      )
    );
    setLevel(level === "years" ? "months" : "days");
    focus();
  }

  function render(zoom?: "in" | "out") {
    const view = VIEWS[level];
    const selected = fromDateValue(value);
    const selectedKey = selected ? view.key(selected) : "";
    const todayKey = view.key(new Date());
    const cursorKey = view.key(cursor);
    const cells = view.cells(cursor);

    title.textContent = view.title(cursor);
    title.disabled = level === "years";
    title.title = level === "years" ? "" : "Andere maand of ander jaar";
    const outside = (date: Date) => view.isOutside(date, cursor);
    const inside = cells.filter((date) => !outside(date));
    const first = inside[0];
    const last = inside[inside.length - 1];
    previous.disabled = !!first && isDisabled(view.step(first, -1));
    next.disabled = !!last && isDisabled(view.step(last, 1));

    grid.dataset["level"] = level;
    grid.replaceChildren();
    if (level === "days") {
      for (const day of WEEKDAYS) {
        const label = document.createElement("span");
        label.className = "smpp-picker-weekday";
        label.textContent = day;
        grid.appendChild(label);
      }
    }
    for (const date of cells) {
      const key = view.key(date);
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "smpp-picker-cell";
      cell.textContent = view.label(date);
      const holiday = level === "days" ? markHoliday(cell, date) : null;
      const description = view.description(date);
      cell.setAttribute(
        "aria-label",
        holiday ? `${description}, ${holiday.name}` : description
      );
      cell.disabled = isDisabled(date);
      cell.tabIndex = key === cursorKey ? 0 : -1;
      cell.classList.toggle("is-cursor", key === cursorKey);
      cell.classList.toggle("is-outside", outside(date));
      cell.classList.toggle("is-today", key === todayKey);
      cell.classList.toggle("is-selected", key === selectedKey);
      cell.setAttribute("aria-pressed", String(key === selectedKey));
      cell.addEventListener("click", () => pick(date));
      grid.appendChild(cell);
    }

    if (zoom) {
      grid.classList.remove("zoom-in", "zoom-out");
      void grid.offsetWidth;
      grid.classList.add(`zoom-${zoom}`);
    }
  }

  function focus() {
    grid.querySelector<HTMLElement>(".is-cursor")?.focus();
  }

  title.addEventListener("click", () => {
    setLevel(level === "days" ? "months" : "years");
  });

  grid.addEventListener("keydown", (event) => {
    const view = VIEWS[level];
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => view.step(cursor, -1),
      ArrowRight: () => view.step(cursor, 1),
      ArrowUp: () => view.step(cursor, -view.columns),
      ArrowDown: () => view.step(cursor, view.columns),
      PageUp: () => view.page(cursor, -1),
      PageDown: () => view.page(cursor, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    cursor = clamp(move());
    render();
    focus();
  });

  render();

  return {
    element,
    focus,
    setValue(nextValue) {
      value = nextValue;
      const date = fromDateValue(value);
      if (date) cursor = clamp(date);
      level = "days";
      render();
    },
  };
}
