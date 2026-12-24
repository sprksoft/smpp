import { widgetTimerIcon } from "../fixes-utils/svgs.js";
declare const chrome: any;

import { WidgetBase, registerWidget } from "./widgets.js";
import { showPopup } from "../common/popup.js";
import { keybinds } from "../main-features/main.js";

let blockEndTimer: number | undefined;
let keyboardBlockInstalled = false;
let blockListenersInstalled = false;

function syncCheckBlock(): boolean {
  try {
    const raw = localStorage.getItem("pomoEndTime");
    if (raw) {
      const endTime = parseInt(raw, 10);
      if (endTime > Date.now()) {
        document.body.classList.add("smpp-pomodoro-active");
        return true;
      } else {
        localStorage.removeItem("pomoEndTime");
      }
    }
  } catch {}
  document.body.classList.remove("smpp-pomodoro-active");
  return false;
}

// Checks whether a focus session is running. Runs on page load, when a session
// starts or stops (in any tab, through storage.onChanged) and once more at the
// moment the session ends, instead of polling storage every second.
export function initPomodoroBlock(): void {
  syncCheckBlock();

  const check = async () => {
    window.clearTimeout(blockEndTimer);
    try {
      const { pomoEndTime } = await chrome.storage.local.get("pomoEndTime");
      if (pomoEndTime && pomoEndTime > Date.now()) {
        localStorage.setItem("pomoEndTime", String(pomoEndTime));
        document.body.classList.add("smpp-pomodoro-active");
        blockEndTimer = window.setTimeout(
          check,
          pomoEndTime - Date.now() + 100
        );
      } else if (pomoEndTime && pomoEndTime <= Date.now()) {
        localStorage.removeItem("pomoEndTime");
        await chrome.storage.local.remove(["pomoEndTime", "pomoTotal"]);
        document.body.classList.remove("smpp-pomodoro-active");
        // Every frame runs this at the same moment, only the page shows it.
        if (window !== window.top) return;
        void showPopup({
          title: "Focussessie voltooid",
          message:
            "Goed gedaan! Alles wat geblokkeerd was, is weer beschikbaar. Tijd voor een korte pauze.",
          confirmText: "Oké",
          hideCancel: true,
        });
      } else {
        localStorage.removeItem("pomoEndTime");
        document.body.classList.remove("smpp-pomodoro-active");
      }
    } catch {}

    if (document.body.classList.contains("smpp-pomodoro-active")) {
      const elements = document.querySelectorAll(
        "#settings-window, .smpp-settings-window, .smpp-settings-modal, #global_chat_window"
      );
      elements.forEach((el) => el.remove());
    }
  };

  if (!keyboardBlockInstalled) {
    keyboardBlockInstalled = true;

    const isQuickMenuKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      const key =
        event.key === " "
          ? "Space"
          : event.key.length === 1
            ? event.key.toUpperCase()
            : event.key;
      const hasKeybinds = !!keybinds && Object.keys(keybinds).length > 0;
      return hasKeybinds ? key === keybinds.dmenu : key === ":";
    };

    const blockHandler = (event: KeyboardEvent) => {
      if (!document.body.classList.contains("smpp-pomodoro-active")) return;

      const target = event.target as HTMLElement | null;
      const typing = !!target?.closest(
        "input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='textbox']"
      );

      if (typing || isQuickMenuKey(event)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    };

    window.addEventListener("keydown", blockHandler, true);
    window.addEventListener("keyup", blockHandler, true);
    window.addEventListener("keypress", blockHandler, true);
    document.addEventListener("keydown", blockHandler, true);
    document.addEventListener("keyup", blockHandler, true);
    document.addEventListener("keypress", blockHandler, true);
  }

  check();

  if (!blockListenersInstalled) {
    blockListenersInstalled = true;
    chrome.storage.onChanged.addListener((changes: any, area: string) => {
      if (area === "local" && "pomoEndTime" in changes) check();
    });
    // Timers in background tabs can be delayed a lot, check again when the
    // tab comes back.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
  }
}

type PomodoroPhase = "focus" | "break";

interface PomodoroView {
  phase: PomodoroPhase;
  running: boolean;
  remaining: number;
  total: number;
  focusMinutes: number;
  endTime: number | null;
}

interface PomodoroFace {
  el: HTMLElement;
  minus: HTMLButtonElement;
  plus: HTMLButtonElement;
  start: HTMLButtonElement;
  skip: HTMLButtonElement;
  stop: HTMLButtonElement;
  update: (view: PomodoroView) => void;
}

const RING_RADIUS = 54;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const MIN_FOCUS_MINUTES = 1;
const MAX_FOCUS_MINUTES = 240;

const minusIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>`;
const plusIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;

function breakMinutesFor(focusMinutes: number): number {
  if (focusMinutes < 5) return 1;
  return Math.min(30, Math.max(5, Math.round(focusMinutes / 5)));
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(minutes).padStart(hours > 0 ? 2 : 1, "0");
  const ss = String(secs).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatTimeOfDay(time: number): string {
  return new Date(time).toLocaleTimeString("nl-BE", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function stepFocusMinutes(current: number, direction: 1 | -1): number {
  const size = (direction > 0 ? current < 5 : current <= 5)
    ? 1
    : (direction > 0 ? current < 60 : current <= 60)
      ? 5
      : 15;
  const snapped =
    direction > 0
      ? Math.floor(current / size) * size + size
      : Math.ceil(current / size) * size - size;
  return Math.min(MAX_FOCUS_MINUTES, Math.max(MIN_FOCUS_MINUTES, snapped));
}

export class PomodoroWidget extends WidgetBase {
  override get displayName() {
    return "Pomodoro";
  }

  override get category() {
    return "school" as const;
  }

  override get description() {
    return "Een focustimer die afleiding blokkeert.";
  }

  override get keywords() {
    return ["focus", "studeren", "timer", "concentratie", "study", "pauze"];
  }

  override get icon() {
    return widgetTimerIcon;
  }

  #face: PomodoroFace | null = null;
  #timer: number | undefined;
  #confirming = false;
  #view: PomodoroView = {
    phase: "focus",
    running: false,
    remaining: 50 * 60,
    total: 50 * 60,
    focusMinutes: 50,
    endTime: null,
  };

  override defaultSettings() {
    return { focusMinutes: 50, showStartWarning: true };
  }

  #buildFace(): PomodoroFace {
    const el = document.createElement("div");
    el.className = "smpp-pomodoro";
    el.innerHTML = `
      <div class="smpp-widget-header smpp-pomo-header">
        <div class="smpp-widget-title">${this.displayName}</div>
      </div>
      <div class="smpp-pomo-ring-wrap">
        <svg class="smpp-pomo-ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle class="smpp-pomo-ring-track" cx="60" cy="60" r="${RING_RADIUS}"/>
          <circle class="smpp-pomo-ring-progress" cx="60" cy="60" r="${RING_RADIUS}"/>
        </svg>
        <div class="smpp-pomo-center">
          <div class="smpp-pomo-time"></div>
          <div class="smpp-pomo-phase"></div>
        </div>
      </div>
      <div class="smpp-pomo-controls">
        <button type="button" class="smpp-widget-button smpp-pomo-icon-btn smpp-pomo-minus" aria-label="Korter" title="Korter">${minusIcon}</button>
        <button type="button" class="smpp-widget-button smpp-pomo-primary smpp-pomo-start"></button>
        <button type="button" class="smpp-widget-button smpp-pomo-icon-btn smpp-pomo-plus" aria-label="Langer" title="Langer">${plusIcon}</button>
        <button type="button" class="smpp-widget-button smpp-pomo-skip">Overslaan</button>
        <button type="button" class="smpp-widget-button smpp-pomo-stop">Pauze stoppen</button>
      </div>
      <div class="smpp-pomo-note"></div>`;

    const q = <T extends Element>(selector: string) =>
      el.querySelector<T>(selector)!;
    const time = q<HTMLElement>(".smpp-pomo-time");
    const phase = q<HTMLElement>(".smpp-pomo-phase");
    const note = q<HTMLElement>(".smpp-pomo-note");
    const progress = q<SVGCircleElement>(".smpp-pomo-ring-progress");
    const minus = q<HTMLButtonElement>(".smpp-pomo-minus");
    const plus = q<HTMLButtonElement>(".smpp-pomo-plus");
    const start = q<HTMLButtonElement>(".smpp-pomo-start");
    const skip = q<HTMLButtonElement>(".smpp-pomo-skip");
    const stop = q<HTMLButtonElement>(".smpp-pomo-stop");
    progress.style.strokeDasharray = String(RING_CIRCUMFERENCE);

    const update = (view: PomodoroView) => {
      const isFocus = view.phase === "focus";
      el.dataset["phase"] = view.phase;
      el.classList.toggle("is-running", view.running);

      time.textContent = formatClock(view.remaining);
      phase.textContent = isFocus ? "Focus" : "Pauze";

      const fraction =
        view.running && view.total > 0 ? view.remaining / view.total : 1;
      progress.style.strokeDashoffset = String(
        RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, fraction)))
      );

      minus.hidden = !isFocus || view.running;
      plus.hidden = !isFocus || view.running;
      minus.disabled = view.focusMinutes <= MIN_FOCUS_MINUTES;
      plus.disabled = view.focusMinutes >= MAX_FOCUS_MINUTES;
      start.hidden = view.running;
      start.textContent = isFocus ? "Start focus" : "Start pauze";
      skip.hidden = isFocus || view.running;
      stop.hidden = isFocus || !view.running;

      const until = view.endTime ? formatTimeOfDay(view.endTime) : "";
      if (isFocus && view.running) {
        note.textContent = `Afleiding geblokkeerd tot ${until}`;
      } else if (isFocus) {
        note.textContent = "";
      } else if (view.running) {
        note.textContent = `Pauze tot ${until}`;
      } else {
        note.textContent = "Goed gedaan, neem even rust";
      }
    };

    return { el, minus, plus, start, skip, stop, update };
  }

  override createPreview() {
    const face = this.#buildFace();
    const remaining = 32 * 60 + 15;
    face.update({
      phase: "focus",
      running: true,
      remaining,
      total: 50 * 60,
      focusMinutes: 50,
      endTime: Date.now() + remaining * 1000,
    });
    return face.el;
  }

  override async createContent(): Promise<HTMLElement> {
    const face = this.#buildFace();
    this.#face = face;

    const focusMinutes = Number(await this.getSetting("focusMinutes")) || 50;
    this.#view.focusMinutes = Math.min(
      MAX_FOCUS_MINUTES,
      Math.max(1, Math.round(focusMinutes))
    );
    this.#showIdle("focus");
    await this.#restore();

    face.minus.addEventListener("click", () => void this.#adjust(-1));
    face.plus.addEventListener("click", () => void this.#adjust(1));
    face.start.addEventListener("click", () => {
      if (this.#view.phase === "focus") void this.#startFocus();
      else void this.#startBreak();
    });
    face.skip.addEventListener("click", () => this.#showIdle("focus"));
    face.stop.addEventListener("click", () => void this.#stopBreak());

    return face.el;
  }

  override async onRemove() {
    this.#stopTicking();
  }

  #render() {
    this.#face?.update(this.#view);
  }

  #phaseSeconds(phase: PomodoroPhase) {
    const minutes =
      phase === "focus"
        ? this.#view.focusMinutes
        : breakMinutesFor(this.#view.focusMinutes);
    return minutes * 60;
  }

  #showIdle(phase: PomodoroPhase) {
    this.#stopTicking();
    const total = this.#phaseSeconds(phase);
    this.#view = {
      ...this.#view,
      phase,
      running: false,
      remaining: total,
      total,
      endTime: null,
    };
    this.#render();
  }

  #showRunning(phase: PomodoroPhase, endTime: number, total: number) {
    this.#view = {
      ...this.#view,
      phase,
      running: true,
      total,
      endTime,
      remaining: Math.max(0, (endTime - Date.now()) / 1000),
    };
    if (phase === "focus") {
      localStorage.setItem("pomoEndTime", String(endTime));
      document.body.classList.add("smpp-pomodoro-active");
    }
    this.#render();
    this.#startTicking();
  }

  async #restore() {
    const { pomoEndTime, pomoTotal, pomoBreakEndTime, pomoBreakTotal } =
      await chrome.storage.local.get([
        "pomoEndTime",
        "pomoTotal",
        "pomoBreakEndTime",
        "pomoBreakTotal",
      ]);
    const now = Date.now();
    if (pomoEndTime && pomoEndTime > now) {
      this.#showRunning(
        "focus",
        pomoEndTime,
        pomoTotal || this.#phaseSeconds("focus")
      );
      return;
    }
    localStorage.removeItem("pomoEndTime");
    document.body.classList.remove("smpp-pomodoro-active");
    if (pomoBreakEndTime && pomoBreakEndTime > now) {
      this.#showRunning(
        "break",
        pomoBreakEndTime,
        pomoBreakTotal || this.#phaseSeconds("break")
      );
    }
  }

  async #adjust(direction: 1 | -1) {
    if (this.#view.running || this.#view.phase !== "focus") return;
    const next = stepFocusMinutes(this.#view.focusMinutes, direction);
    if (next === this.#view.focusMinutes) return;
    this.#view.focusMinutes = next;
    this.#showIdle("focus");
    await this.setSetting("focusMinutes", next);
  }

  async #startFocus() {
    if (this.#view.running || this.#confirming) return;

    const { pomoEndTime, pomoTotal } = await chrome.storage.local.get([
      "pomoEndTime",
      "pomoTotal",
    ]);
    if (pomoEndTime && pomoEndTime > Date.now()) {
      this.#showRunning(
        "focus",
        pomoEndTime,
        pomoTotal || this.#phaseSeconds("focus")
      );
      return;
    }

    if (await this.getSetting("showStartWarning")) {
      this.#confirming = true;
      let result;
      try {
        result = await showPopup({
          title: "Focussessie starten?",
          message:
            "Tijdens een focussessie zijn games, chat, het snelmenu, de instellingen en andere afleiding geblokkeerd tot de timer afloopt. Je kan de sessie niet vroegtijdig stoppen.",
          confirmText: "Starten",
          cancelText: "Annuleren",
          checkboxLabel: "Niet meer tonen",
        });
      } finally {
        this.#confirming = false;
      }
      if (result.dontShowAgain) {
        await this.setSetting("showStartWarning", false);
      }
      if (!result.confirmed) return;
    }

    const total = this.#phaseSeconds("focus");
    const endTime = Date.now() + total * 1000;
    localStorage.setItem("pomoEndTime", String(endTime));
    await chrome.storage.local.remove(["pomoBreakEndTime", "pomoBreakTotal"]);
    await chrome.storage.local.set({ pomoEndTime: endTime, pomoTotal: total });
    this.#showRunning("focus", endTime, total);
  }

  async #startBreak() {
    if (this.#view.running) return;
    const total = this.#phaseSeconds("break");
    const endTime = Date.now() + total * 1000;
    await chrome.storage.local.set({
      pomoBreakEndTime: endTime,
      pomoBreakTotal: total,
    });
    this.#showRunning("break", endTime, total);
  }

  async #stopBreak() {
    await chrome.storage.local.remove(["pomoBreakEndTime", "pomoBreakTotal"]);
    this.#showIdle("focus");
  }

  #stopTicking() {
    if (this.#timer !== undefined) {
      window.clearInterval(this.#timer);
      this.#timer = undefined;
    }
  }

  #startTicking() {
    this.#stopTicking();
    this.#timer = window.setInterval(() => void this.#tick(), 1000);
  }

  async #tick() {
    const phase = this.#view.phase;
    const key = phase === "focus" ? "pomoEndTime" : "pomoBreakEndTime";
    const stored = await chrome.storage.local.get(key);
    const endTime: number | undefined = stored[key];

    if (!endTime) {
      const finished =
        phase === "focus" &&
        this.#view.endTime !== null &&
        this.#view.endTime <= Date.now() + 1500;
      if (phase === "focus") {
        localStorage.removeItem("pomoEndTime");
        document.body.classList.remove("smpp-pomodoro-active");
      }
      this.#showIdle(finished ? "break" : "focus");
      return;
    }

    this.#view.endTime = endTime;
    this.#view.remaining = Math.max(0, (endTime - Date.now()) / 1000);
    this.#render();

    if (this.#view.remaining > 0) return;
    if (phase === "focus") {
      localStorage.removeItem("pomoEndTime");
      document.body.classList.remove("smpp-pomodoro-active");
      this.#showIdle("break");
    } else {
      await chrome.storage.local.remove(["pomoBreakEndTime", "pomoBreakTotal"]);
      this.#showIdle("focus");
    }
  }
}

registerWidget(new PomodoroWidget());
