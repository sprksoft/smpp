import { widgetPlannerIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import {
  type PlannedElement,
  addDays,
  elementsOnDay,
  getPlannerWeek,
  isPlannerWeekStale,
  peekPlannerWeek,
  plannerElementUrl,
  prefetchPlannerWeeks,
  startOfDay,
} from "../common/planner-api.js";
import { getUserId } from "../fixes-utils/utils.js";
import { chevronLeftSvg } from "../fixes-utils/svgs.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";
import { type DayLayout, layoutDay } from "./planner/layout.js";
import { renderDay, updateClock } from "./planner/render.js";
import { samplePlannerDay } from "./planner/sample.js";

const CLOCK_INTERVAL_MS = 30_000;

function isWeekend(day: Date) {
  return day.getDay() === 0 || day.getDay() === 6;
}

function hasTimedElements(elements: PlannedElement[]) {
  return elements.some((element) => !element.period.wholeDay);
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function dayTitle(day: Date, today: Date): string {
  const difference = Math.round(
    (startOfDay(day).getTime() - startOfDay(today).getTime()) / 86_400_000
  );
  if (difference === 0) return "Vandaag";
  if (difference === 1) return "Morgen";
  if (difference === -1) return "Gisteren";
  return capitalize(day.toLocaleDateString("nl-BE", { weekday: "long" }));
}

function daySubtitle(day: Date, today: Date): string {
  return day.toLocaleDateString("nl-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(day.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  });
}

function setHeaderText(
  title: HTMLElement,
  subtitle: HTMLElement,
  day: Date,
  today: Date
) {
  title.textContent = dayTitle(day, today);
  subtitle.textContent = daySubtitle(day, today);
}

class PlannerWidget extends WidgetBase {
  override get displayName() {
    return "Planner";
  }

  override get category() {
    return "school" as const;
  }

  override get description() {
    return "Je lessen en activiteiten van de dag.";
  }

  override get keywords() {
    return [
      "agenda",
      "lessenrooster",
      "rooster",
      "lessen",
      "schedule",
      "timetable",
    ];
  }

  override get icon() {
    return widgetPlannerIcon;
  }

  #host = "";
  #user = "";
  #day = startOfDay(new Date());
  #followToday = true;
  #request = 0;
  #rendered: { signature: string; layout: DayLayout; day: Date } | null = null;

  #title: HTMLHeadingElement | null = null;
  #subtitle: HTMLSpanElement | null = null;
  #body: HTMLDivElement | null = null;
  #clock: ReturnType<typeof setInterval> | undefined;
  #onVisibility = () => {
    if (document.visibilityState === "visible") this.#tick();
  };

  // The widget's frame: header and an empty body. Shared by the widget and
  // its preview.
  #createRoot(interactive: boolean) {
    const root = document.createElement("div");
    root.className = "planner-widget";

    const header = document.createElement("div");
    header.className = "planner-header";

    const previous = document.createElement("button");
    previous.className = "planner-nav planner-nav--previous";
    previous.title = "Vorige dag";
    previous.innerHTML = chevronLeftSvg;

    const titleButton = document.createElement("button");
    titleButton.className = "planner-header-title";
    titleButton.title = "Naar vandaag";
    const title = document.createElement("h3");
    const subtitle = document.createElement("span");
    subtitle.className = "planner-header-date";
    titleButton.append(title, subtitle);

    const next = document.createElement("button");
    next.className = "planner-nav planner-nav--next";
    next.title = "Volgende dag";
    next.innerHTML = chevronLeftSvg;

    if (interactive) {
      previous.addEventListener("click", () => this.#step(-1));
      titleButton.addEventListener("click", () => this.#showToday());
      next.addEventListener("click", () => this.#step(1));
    }

    header.append(previous, titleButton, next);
    root.appendChild(header);

    const body = document.createElement("div");
    body.className = "planner-body";
    root.appendChild(body);
    return { root, title, subtitle, body };
  }

  #updateHeader() {
    if (this.#title && this.#subtitle) {
      setHeaderText(this.#title, this.#subtitle, this.#day, new Date());
    }
  }

  #swap(content: HTMLElement) {
    const body = this.#body;
    if (!body) return;
    animateHeight(body, () => body.replaceChildren(content));
  }

  #renderElements(day: Date, elements: PlannedElement[]) {
    const signature = JSON.stringify(elements);
    if (
      this.#rendered &&
      this.#rendered.signature === signature &&
      this.#rendered.day.getTime() === day.getTime()
    ) {
      return;
    }
    const layout = layoutDay(elements, day);
    this.#rendered = { signature, layout, day };
    this.#swap(
      renderDay(layout, {
        now: new Date(),
        day,
        linkFor: (element) =>
          plannerElementUrl(this.#host, this.#user, element),
      })
    );
  }

  #renderSkeleton() {
    this.#rendered = null;
    const skeleton = document.createElement("div");
    skeleton.className = "planner-skeleton";
    for (let i = 0; i < 4; i++) {
      skeleton.appendChild(document.createElement("div"));
    }
    this.#swap(skeleton);
  }

  #renderError() {
    this.#rendered = null;
    const error = document.createElement("div");
    error.className = "planner-empty";
    const text = document.createElement("p");
    text.className = "planner-empty-text";
    text.textContent = "Kon de planner niet laden";
    const retry = document.createElement("button");
    retry.className = "planner-retry";
    retry.textContent = "Opnieuw proberen";
    retry.addEventListener("click", () => this.#show(this.#day, true));
    error.append(text, retry);
    this.#swap(error);
  }

  /** Shows `day`: right away from the cache, then refreshed if needed. */
  async #show(day: Date, force = false) {
    this.#day = startOfDay(day);
    this.#updateHeader();
    const request = ++this.#request;

    const cached = peekPlannerWeek(this.#host, this.#user, this.#day);
    if (cached) {
      this.#renderElements(this.#day, elementsOnDay(cached, this.#day));
    } else {
      this.#renderSkeleton();
    }

    if (cached && !force && !isPlannerWeekStale(this.#host, this.#user, day)) {
      prefetchPlannerWeeks(this.#host, this.#user, this.#day);
      return;
    }

    try {
      const week = await getPlannerWeek(
        this.#host,
        this.#user,
        this.#day,
        force
      );
      if (request !== this.#request) return;
      this.#renderElements(this.#day, elementsOnDay(week, this.#day));
      prefetchPlannerWeeks(this.#host, this.#user, this.#day);
    } catch (error) {
      if (request !== this.#request) return;
      console.error("Planner:", error);
      if (!cached) this.#renderError();
    }
  }

  // Weekend days without lessons are skipped.
  async #skipEmptyWeekend(day: Date, direction: 1 | -1): Promise<Date> {
    let target = day;
    for (let i = 0; i < 2 && isWeekend(target); i++) {
      let week = peekPlannerWeek(this.#host, this.#user, target);
      if (!week) {
        try {
          week = await getPlannerWeek(this.#host, this.#user, target);
        } catch {
          return target;
        }
      }
      if (hasTimedElements(elementsOnDay(week, target))) return target;
      target = addDays(target, direction);
    }
    return target;
  }

  async #step(direction: 1 | -1) {
    const request = ++this.#request;
    // Move right away, so clicks made while a week loads still count.
    this.#day = addDays(this.#day, direction);
    this.#updateHeader();
    const target = await this.#skipEmptyWeekend(this.#day, direction);
    if (request !== this.#request) return;
    this.#followToday = target.getTime() === startOfDay(new Date()).getTime();
    await this.#show(target);
  }

  async #showToday() {
    this.#followToday = true;
    await this.#show(new Date());
  }

  #tick() {
    const today = startOfDay(new Date());
    if (this.#followToday && today.getTime() !== this.#day.getTime()) {
      this.#show(today);
      return;
    }
    if (isPlannerWeekStale(this.#host, this.#user, this.#day)) {
      this.#show(this.#day);
      return;
    }
    if (this.#rendered && this.#body) {
      updateClock(
        this.#body,
        this.#rendered.layout,
        this.#rendered.day,
        new Date()
      );
    }
  }

  override defaultSettings() {
    return { monochrome: false };
  }

  override async onSettingsChange() {
    this.#applyMonochrome();
  }

  // Monochrome: every element in the theme's accent (core/planner-colors.css).
  #applyMonochrome() {
    this.element.classList.toggle(
      "planner-widget--monochrome",
      Boolean(this.settings.monochrome)
    );
  }

  override get frameClasses() {
    return ["smpp-widget-transparent"];
  }

  override async createContent() {
    this.#applyMonochrome();
    this.#host = window.location.host;
    this.#user = getUserId() ?? "";

    const { root, title, subtitle, body } = this.#createRoot(true);
    this.#title = title;
    this.#subtitle = subtitle;
    this.#body = body;

    if (!this.#user) {
      this.#updateHeader();
      this.#renderError();
      return root;
    }

    this.#followToday = true;
    const today = startOfDay(new Date());
    const cached = peekPlannerWeek(this.#host, this.#user, today);
    // Weekend without lessons: show monday. With a cached week this is
    // decided right away, otherwise after loading.
    if (cached || !isWeekend(today)) {
      const target = cached ? await this.#skipEmptyWeekend(today, 1) : today;
      this.#followToday = target.getTime() === today.getTime();
      this.#show(target);
    } else {
      this.#day = today;
      this.#updateHeader();
      this.#renderSkeleton();
      this.#skipEmptyWeekend(today, 1).then((target) => {
        this.#followToday = target.getTime() === today.getTime();
        this.#show(target);
      });
    }

    clearInterval(this.#clock);
    this.#clock = setInterval(() => this.#tick(), CLOCK_INTERVAL_MS);
    document.addEventListener("visibilitychange", this.#onVisibility);
    return root;
  }

  // Today's header and a morning of sample lessons, through the same
  // layout and render code as the real widget.
  override createPreview() {
    const today = startOfDay(new Date());
    const { root, title, subtitle, body } = this.#createRoot(false);
    setHeaderText(title, subtitle, today, today);
    const now = new Date(today);
    now.setHours(9, 40, 0, 0);
    body.appendChild(
      renderDay(layoutDay(samplePlannerDay(today), today), {
        now,
        day: today,
        linkFor: () => null,
      })
    );
    return root;
  }

  override async onRemove() {
    clearInterval(this.#clock);
    this.#clock = undefined;
    document.removeEventListener("visibilitychange", this.#onVisibility);
    this.#request++;
    this.#rendered = null;
    this.#body = null;
  }
}

registerWidget(new PlannerWidget());
