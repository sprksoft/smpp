// @ts-nocheck
import { widgetClockIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";

// gemaakt door Lou (Flying_dinonugget) analog clock gestolen van Lukaz.vb
class ClockWidget extends WidgetBase {
  override get displayName() {
    return "Klok";
  }

  override get category() {
    return "everyday" as const;
  }

  override get description() {
    return "Een analoge klok met de tijd eronder.";
  }

  override get keywords() {
    return ["tijd", "uur", "clock", "time"];
  }

  override get icon() {
    return widgetClockIcon;
  }

  override get previewFit() {
    return "contain" as const;
  }

  #timer;
  #onVisibilityChange;

  get frameClasses() {
    return ["smpp-widget-transparent"];
  }

  // The clock face and digital time, shared by the widget and its preview.
  #build() {
    let clockContainer = document.createElement("div");
    clockContainer.classList.add("clock-widget");

    let container = document.createElement("div");
    container.classList.add("clock-container");
    clockContainer.appendChild(container);

    let clockFace = document.createElement("div");
    clockFace.classList.add("clock-face");
    container.appendChild(clockFace);

    let minuteHand = document.createElement("div");
    minuteHand.classList.add("clock-hand", "minute-hand");
    clockFace.appendChild(minuteHand);

    let hourHand = document.createElement("div");
    hourHand.classList.add("clock-hand", "hour-hand");
    clockFace.appendChild(hourHand);

    let secondHand = document.createElement("div");
    secondHand.classList.add("clock-hand", "second-hand");
    clockFace.appendChild(secondHand);

    const centerCircle = document.createElement("div");
    centerCircle.classList.add("clock-center");
    clockFace.appendChild(centerCircle);

    let bottomContainer = document.createElement("div");
    bottomContainer.classList.add("clock-bottom");
    container.appendChild(bottomContainer);

    let timeEl = document.createElement("div");
    timeEl.classList.add("digital-time");
    timeEl.innerText = "00:00";
    bottomContainer.appendChild(timeEl);

    return { clockContainer, hourHand, minuteHand, secondHand, timeEl };
  }

  async createContent() {
    const { clockContainer, hourHand, minuteHand, secondHand, timeEl } =
      this.#build();

    // The hands turn with a CSS animation (see clock.css), which runs on the
    // compositor instead of redrawing from JavaScript every frame.
    const setHand = (hand, seconds) => {
      const animation = hand.getAnimations()[0];
      if (animation) {
        // Already running: move it to the current time.
        hand.style.animationDelay = "0s";
        animation.currentTime = seconds * 1000;
      } else {
        // Not rendered yet: a negative delay makes it start at the current
        // time once it is.
        hand.style.animationDelay = `${-seconds}s`;
      }
    };

    const sync = () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const secondsInMinute = now.getSeconds() + now.getMilliseconds() / 1000;

      const timeText =
        (hours < 10 ? "0" : "") +
        hours +
        ":" +
        (minutes < 10 ? "0" : "") +
        minutes;
      if (timeEl.innerText != timeText) {
        // only update the time if it has changed. This allows the time text to be selected and has possibly better performance
        timeEl.innerText = timeText;
      }

      setHand(secondHand, secondsInMinute);
      setHand(minuteHand, minutes * 60 + secondsInMinute);
      setHand(hourHand, (hours % 12) * 3600 + minutes * 60 + secondsInMinute);

      // Resync every minute: updates the digital time and corrects the hands
      // after the computer slept (the animations pause, the time doesn't).
      clearTimeout(this.#timer);
      this.#timer = setTimeout(sync, (60 - secondsInMinute) * 1000);
    };

    // Clean up a previous render of this widget.
    await this.onRemove();
    this.#onVisibilityChange = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", this.#onVisibilityChange);
    sync();

    return clockContainer;
  }

  async onRemove() {
    clearTimeout(this.#timer);
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
  }

  // Stands still at 10:10:30, the hands' animations paused.
  createPreview() {
    const { clockContainer, hourHand, minuteHand, secondHand, timeEl } =
      this.#build();
    const hours = 10;
    const minutes = 10;
    const seconds = 30;
    for (const [hand, at] of [
      [secondHand, seconds],
      [minuteHand, minutes * 60 + seconds],
      [hourHand, hours * 3600 + minutes * 60 + seconds],
    ]) {
      hand.style.animationDelay = `${-at}s`;
      hand.style.animationPlayState = "paused";
    }
    timeEl.innerText = "10:10";
    return clockContainer;
  }

  async onThemeChange() {}
}

registerWidget(new ClockWidget());
