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
          title: "Focus session complete",
          message:
            "Great work! Your focus session has ended. All blocked features are available again.",
          confirmText: "Done",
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
    return ["focus", "studeren", "timer", "concentratie", "study"];
  }

  override get icon() {
    return widgetTimerIcon;
  }

  private timer: number | null = null;
  private timeLeft = 0;
  private totalTime = 0;
  private isRunning = false;
  private minutes = 50;
  private confirming = false;
  private display!: HTMLElement;
  private label!: HTMLElement;
  private startBtn!: HTMLButtonElement;
  private ring!: SVGCircleElement;
  private circumference = 2 * Math.PI * 54;

  override defaultSettings() {
    return { focusMinutes: 50, showStartWarning: true };
  }

  // The widget's markup, shared by the widget and its preview.
  #build() {
    const el = document.createElement("div");
    el.className = "smpp-pomodoro";
    el.innerHTML = `
      <div class="smpp-widget-header pomo-header">
        <div class="smpp-widget-title">${this.displayName}</div>
      </div>
      <div class="smpp-pomo-ring-wrap">
        <svg class="smpp-pomo-ring" viewBox="0 0 120 120">
          <circle class="smpp-pomo-ring-bg" cx="60" cy="60" r="54"/>
          <circle class="smpp-pomo-ring-fg pomo-ring" cx="60" cy="60" r="54"/>
        </svg>
        <div class="smpp-pomo-center">
          <div class="smpp-pomo-timer pomo-timer">
            <span class="pomo-seg">~50min</span>
          </div>
          <div class="smpp-pomo-label pomo-label">Focus</div>
        </div>
      </div>
      <div class="smpp-pomo-controls">
        <button type="button" class="smpp-widget-button smpp-pomo-btn pomo-start-btn">Start</button>
      </div>`;
    const ring = el.querySelector<SVGCircleElement>(".pomo-ring")!;
    ring.style.strokeDasharray = String(this.circumference);
    ring.style.strokeDashoffset = "0";
    return {
      el,
      display: el.querySelector<HTMLElement>(".pomo-seg")!,
      label: el.querySelector<HTMLElement>(".pomo-label")!,
      startBtn: el.querySelector<HTMLButtonElement>(".pomo-start-btn")!,
      ring,
    };
  }

  override createPreview() {
    return this.#build().el;
  }

  override async createContent(): Promise<HTMLElement> {
    const { el, display, label, startBtn, ring } = this.#build();
    this.display = display;
    this.label = label;
    this.startBtn = startBtn;
    this.ring = ring;

    this.minutes = await this.getSetting("focusMinutes");
    this.render();

    const { pomoEndTime, pomoTotal } = await chrome.storage.local.get([
      "pomoEndTime",
      "pomoTotal",
    ]);

    const now = Date.now();

    if (pomoEndTime && pomoEndTime > now) {
      localStorage.setItem("pomoEndTime", String(pomoEndTime));
      this.totalTime = pomoTotal || this.minutes * 60;
      this.timeLeft = Math.round((pomoEndTime - now) / 1000);
      this.lockUI(true);
      this.render();
      this.tick();
    } else {
      localStorage.removeItem("pomoEndTime");
      this.totalTime = this.minutes * 60;
      this.timeLeft = this.totalTime;
      this.render();
      document.body.classList.remove("smpp-pomodoro-active");
    }

    this.display.addEventListener("click", () => this.startEdit());
    this.startBtn.addEventListener("click", () => this.start());

    return el;
  }

  private startEdit(): void {
    if (this.isRunning) return;

    const hours = Math.floor(this.minutes / 60);
    const minutes = this.minutes % 60;

    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 5;
    input.value = `${hours}:${String(minutes).padStart(2, "0")}`;
    input.className = "pomo-edit-input";
    input.setAttribute("aria-label", "Focus session duration");
    input.style.width = "5ch";
    input.style.background = "transparent";
    input.style.border = "none";
    input.style.color = "inherit";
    input.style.font = "inherit";
    input.style.fontWeight = "800";
    input.style.textAlign = "center";
    input.style.outline = "none";
    input.style.padding = "0";

    this.display.textContent = "";
    this.display.appendChild(input);
    input.focus();
    input.select();

    const finish = async (save: boolean) => {
      if (save) {
        // Accepteert "1:30", "1h30" of enkel minuten ("90")
        const raw = input.value.trim();
        const hm = raw.match(/^(\d{1,3})\s*[:h]\s*(\d{1,2})$/i);
        const onlyMinutes = raw.match(/^(\d{1,3})$/);
        let total = Number.NaN;
        if (hm) {
          total = Number(hm[1]) * 60 + Number(hm[2]);
        } else if (onlyMinutes) {
          total = Number(onlyMinutes[1]);
        }

        if (!Number.isNaN(total)) {
          this.minutes = Math.max(1, Math.min(1440, total));
          await this.setSetting("focusMinutes", this.minutes);
          this.totalTime = this.minutes * 60;
          this.timeLeft = this.totalTime;
          this.render();
        } else {
          this.render();
        }
      } else {
        this.render();
      }
    };

    const onBlur = () => finish(true);
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        input.removeEventListener("blur", onBlur);
        finish(true);
      } else if (e.key === "Escape") {
        input.removeEventListener("blur", onBlur);
        finish(false);
      }
    };

    input.addEventListener("blur", onBlur, { once: true });
    input.addEventListener("keydown", onKeydown);
  }

  private async start() {
    if (this.isRunning || this.confirming) return;

    const { pomoEndTime, pomoTotal } = await chrome.storage.local.get([
      "pomoEndTime",
      "pomoTotal",
    ]);
    if (pomoEndTime && pomoEndTime > Date.now()) {
      this.totalTime = pomoTotal || this.minutes * 60;
      this.timeLeft = Math.round((pomoEndTime - Date.now()) / 1000);
      this.lockUI(true);
      this.render();
      this.tick();
      return;
    }

    const showWarning = await this.getSetting("showStartWarning");
    if (showWarning) {
      this.confirming = true;
      let result;
      try {
        result = await showPopup({
          title: "Start focus session?",
          message:
            "Starting the Pomodoro timer will block all games, chat, the quick menu, settings and other distractions until the session ends. You won't be able to open them while the timer is running.",
          confirmText: "Start",
          cancelText: "Cancel",
          checkboxLabel: "Don't show this again",
        });
      } finally {
        this.confirming = false;
      }

      if (result.dontShowAgain) {
        await this.setSetting("showStartWarning", false);
      }
      if (!result.confirmed) return;
    }

    const duration = this.minutes * 60;
    const endTime = Date.now() + duration * 1000;

    localStorage.setItem("pomoEndTime", String(endTime));
    await chrome.storage.local.set({
      pomoEndTime: endTime,
      pomoTotal: duration,
    });

    this.totalTime = duration;
    this.timeLeft = duration;
    this.lockUI(true);
    this.render();
    this.tick();
  }

  private lockUI(on: boolean) {
    this.isRunning = on;
    this.startBtn.disabled = on;
    this.startBtn.textContent = on ? "Bezig..." : "Start";
    this.label.textContent = on ? "Focus" : "Klaar";
    this.display.classList.toggle("disabled", on);
    document.body.classList.toggle("smpp-pomodoro-active", on);
  }

  private tick() {
    if (this.timer) clearInterval(this.timer);

    this.timer = window.setInterval(async () => {
      const { pomoEndTime } = await chrome.storage.local.get("pomoEndTime");

      if (!pomoEndTime) {
        localStorage.removeItem("pomoEndTime");
        this.stop();
        return;
      }

      this.timeLeft = Math.max(
        0,
        Math.round((pomoEndTime - Date.now()) / 1000)
      );

      this.render();

      if (this.timeLeft <= 0) {
        this.stop();
      }
    }, 1000);
  }

  private stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }

    this.lockUI(false);
    // Geen 0:00 op het scherm: val terug op de volledige duur.
    this.timeLeft = this.totalTime;
    this.render();
  }

  private render() {
    // Naar boven afgerond, zodat er nooit "0:00" / "0min" getoond wordt
    // zolang er nog tijd over is.
    const totalMinutes = Math.max(0, Math.ceil(this.timeLeft / 60));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    const parts: string[] = [];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0 || hours === 0) parts.push(`${minutes}min`);

    this.display.textContent = `~${parts.join(" ")}`;

    const progress = this.totalTime > 0 ? this.timeLeft / this.totalTime : 1;
    this.ring.style.strokeDashoffset = String(
      this.circumference * (1 - progress)
    );
  }
}

registerWidget(new PomodoroWidget());
