// @ts-nocheck
import { WidgetBase, registerWidget } from "./widgets.js";

// gemaakt door Lou (Flying_dinonugget) analog clock gestolen van Lukaz.vb
class ClockWidget extends WidgetBase {
  #timer;
  #onVisibilityChange;

  get category() {
    return "other";
  }

  get name() {
    return "ClockWidget";
  }

  async createContent() {
    this.element.classList.add("smpp-widget-transparent");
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

  async createPreview() {
    let div = document.createElement("div");
    div.classList.add("clock-widget-preview");

    let title = document.createElement("div");
    title.classList.add("clock-preview-title");
    title.innerText = "Clock";
    div.appendChild(title);

    let container = document.createElement("div");
    container.classList.add("clock-container");
    div.appendChild(container);

    let clockFace = document.createElement("div");
    clockFace.classList.add("clock-face");
    container.appendChild(clockFace);

    let minuteHand = document.createElement("div");
    minuteHand.classList.add("clock-hand", "minute-hand");
    minuteHand.style.transform = "rotate(0deg)";
    clockFace.appendChild(minuteHand);

    let hourHand = document.createElement("div");
    hourHand.classList.add("clock-hand", "hour-hand");
    hourHand.style.transform = "rotate(0deg)";
    clockFace.appendChild(hourHand);

    let secondHand = document.createElement("div");
    secondHand.classList.add("clock-hand", "second-hand");
    secondHand.style.transform = "rotate(0deg)";
    clockFace.appendChild(secondHand);

    const centerCircle = document.createElement("div");
    centerCircle.classList.add("clock-center");
    clockFace.appendChild(centerCircle);

    let secondsAngle = 50;
    let minutesAngle = 120;
    let hoursAngle = 240;

    secondHand.style.transform = `translate(-50%, -100%) rotate(${secondsAngle}deg)`;
    minuteHand.style.transform = `translate(-50%, -100%) rotate(${minutesAngle}deg)`;
    hourHand.style.transform = `translate(-50%, -100%) rotate(${hoursAngle}deg)`;

    return div;
  }

  async onThemeChange() {}
}

registerWidget(new ClockWidget());
