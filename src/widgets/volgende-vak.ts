import { widgetNextLessonIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import {
  addDays,
  getPlannerDay,
  plannerElementUrl,
  startOfDay,
} from "../common/planner-api.js";
import { setPlannerColorVars } from "../common/planner-colors.js";
import { getUserId } from "../fixes-utils/utils.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";
import { type Entry, layoutDay } from "./planner/layout.js";
import { createBadges, formatTime } from "./planner/render.js";
import { samplePlannerDay } from "./planner/sample.js";

const UPDATE_INTERVAL_MS = 30_000;
// How far ahead to look for the next lesson (holidays end within this).
const LOOKAHEAD_DAYS = 7;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours}u ${rest} min` : `${hours}u`;
}

/** "over 12 min", "morgen om 08:30", "maandag om 08:30". */
function whenText(from: Date, now: Date): string {
  const days = Math.round(
    (startOfDay(from).getTime() - startOfDay(now).getTime()) / 86_400_000
  );
  if (days === 0) {
    const minutes = Math.max(
      1,
      Math.ceil((from.getTime() - now.getTime()) / 60_000)
    );
    return minutes <= 180
      ? `over ${durationText(minutes)}`
      : `om ${formatTime(from)}`;
  }
  const day =
    days === 1
      ? "morgen"
      : from.toLocaleDateString("nl-BE", { weekday: "long" });
  return `${day} om ${formatTime(from)}`;
}

function titleText(entry: Entry): string {
  return [entry.title, entry.rooms.join(", ")].filter(Boolean).join(" • ");
}

// Lessons of a day, merged as the planner shows them, in order.
async function lessonsOn(day: Date, host: string, user: string) {
  const elements = await getPlannerDay(host, user, day);
  return layoutDay(elements, day)
    .cards.map((card) => card.entry)
    .filter((entry) => entry.kind === "lesson" || entry.kind === "placeholder")
    .sort((a, b) => a.from.getTime() - b.from.getTime());
}

type Schedule = {
  current: Entry | null;
  next: Entry | null;
  after: Entry | null;
};

async function findSchedule(host: string, user: string): Promise<Schedule> {
  const now = new Date();
  const today = startOfDay(now);
  const schedule: Schedule = { current: null, next: null, after: null };
  for (let offset = 0; offset < LOOKAHEAD_DAYS; offset++) {
    const lessons = await lessonsOn(addDays(today, offset), host, user);
    if (offset === 0) {
      schedule.current =
        lessons.find((entry) => entry.from <= now && now < entry.to) ?? null;
    }
    const upcoming = lessons.filter((entry) => entry.from > now);
    if (upcoming.length) {
      schedule.next = upcoming[0] ?? null;
      schedule.after = upcoming[1] ?? null;
      break;
    }
  }
  return schedule;
}

class VolgendeVakWidget extends WidgetBase {
  override get displayName() {
    return "Volgend vak";
  }

  override get category() {
    return "school" as const;
  }

  override get description() {
    return "Welke les er nu en straks is, en in welk lokaal.";
  }

  override get keywords() {
    return ["les", "lokaal", "vak", "next class", "next lesson", "room"];
  }

  override get icon() {
    return widgetNextLessonIcon;
  }

  #interval: ReturnType<typeof setInterval> | undefined;
  #container: HTMLDivElement | null = null;
  #body: HTMLDivElement | null = null;
  #signature = "";

  #message(text: string) {
    const message = el("div", "volgende-vak-message");
    message.appendChild(el("p", "", text));
    message.appendChild(el("div", "blue-ghost-96"));
    return message;
  }

  #link(className: string, entry: Entry) {
    const anchor = el("a", className);
    anchor.href = plannerElementUrl(
      window.location.host,
      getUserId() ?? "",
      entry.primary
    );
    if (entry.color) setPlannerColorVars(anchor, entry.color);
    return anchor;
  }

  // The lesson that is going on now: small, with how much is left.
  #current(entry: Entry, now: Date) {
    const row = this.#link("volgende-vak-now", entry);
    const total = entry.to.getTime() - entry.from.getTime();
    const done = total > 0 ? (now.getTime() - entry.from.getTime()) / total : 0;
    row.style.setProperty("--progress", String(Math.min(Math.max(done, 0), 1)));
    row.appendChild(el("span", "volgende-vak-now-label", "Nu"));
    row.appendChild(el("span", "volgende-vak-now-title", titleText(entry)));
    const left = Math.max(
      1,
      Math.ceil((entry.to.getTime() - now.getTime()) / 60_000)
    );
    row.appendChild(
      el("span", "volgende-vak-now-left", `nog ${durationText(left)}`)
    );
    return row;
  }

  // The next lesson: large, like a planner card.
  #card(entry: Entry, now: Date) {
    const card = this.#link("volgende-vak-card", entry);
    card.classList.add(`volgende-vak-card--${entry.kind}`);

    const when = el("div", "volgende-vak-when");
    when.appendChild(
      el("span", "volgende-vak-countdown", whenText(entry.from, now))
    );
    const badges = createBadges(entry);
    if (badges) when.appendChild(badges);
    card.appendChild(when);

    card.appendChild(el("h3", "volgende-vak-subject", titleText(entry)));

    const meta = el("div", "volgende-vak-meta");
    meta.appendChild(
      el(
        "span",
        "volgende-vak-time",
        `${formatTime(entry.from)} – ${formatTime(entry.to)}`
      )
    );
    if (entry.teachers.length) {
      meta.appendChild(
        el("span", "volgende-vak-teacher", entry.teachers.join(", "))
      );
    }
    card.appendChild(meta);

    // Topics, but not when they only repeat the title.
    const topics = entry.topics.filter((topic) => topic !== entry.title);
    if (topics.length) {
      card.appendChild(el("p", "volgende-vak-topic", topics.join(" · ")));
    }
    return card;
  }

  #after(entry: Entry) {
    const row = el("div", "volgende-vak-after");
    row.appendChild(el("span", "volgende-vak-after-label", "Daarna"));
    row.appendChild(el("span", "volgende-vak-after-title", titleText(entry)));
    row.appendChild(
      el("span", "volgende-vak-after-time", formatTime(entry.from))
    );
    return row;
  }

  async #update() {
    const container = this.#container;
    if (!container) return;

    const user = getUserId();
    let nodes: HTMLElement[];
    let signature: string;
    if (!user) {
      nodes = [this.#message("Kon de planner niet laden")];
      signature = "error";
    } else {
      try {
        const now = new Date();
        const { current, next, after } = await findSchedule(
          window.location.host,
          user
        );
        nodes = [];
        // Only today's following lesson; the next day can wait.
        const sameDay = (entry: Entry | null) =>
          entry &&
          next &&
          startOfDay(entry.from).getTime() === startOfDay(next.from).getTime();
        if (current) nodes.push(this.#current(current, now));
        if (next) nodes.push(this.#card(next, now));
        else nodes.push(this.#message("Geen lessen gepland"));
        if (after && sameDay(after)) nodes.push(this.#after(after));
        signature = [current?.key, next?.key, after?.key].join("|");
      } catch (error) {
        console.error("Volgend vak: failed to load the planner", error);
        nodes = [this.#message("Kon de planner niet laden")];
        signature = "error";
      }
    }
    if (container !== this.#container || !this.#body) return;

    const body = this.#body;
    const swap = () => body.replaceChildren(...nodes);
    if (signature === this.#signature) swap();
    else animateHeight(container, swap);
    this.#signature = signature;
  }

  #createFrame() {
    const container = el("div", "volgende-vak-widget");
    container.appendChild(
      el("h3", "volgende-vak-title smpp-widget-title", this.displayName)
    );
    const body = el("div", "volgende-vak-body");
    container.appendChild(body);
    return { container, body };
  }

  override async createContent() {
    const { container, body } = this.#createFrame();
    this.#container = container;
    this.#body = body;
    this.#signature = "";

    await this.#update();
    clearInterval(this.#interval);
    this.#interval = setInterval(() => this.#update(), UPDATE_INTERVAL_MS);

    return this.#container;
  }

  // A sample morning: a lesson going on, the next one and the one after.
  override createPreview() {
    const today = startOfDay(new Date());
    const now = new Date(today);
    now.setHours(9, 40, 0, 0);
    const lessons = layoutDay(samplePlannerDay(today), today)
      .cards.map((card) => card.entry)
      .sort((a, b) => a.from.getTime() - b.from.getTime());
    const current = lessons.find(
      (entry) => entry.from <= now && now < entry.to
    );
    const [next, after] = lessons.filter((entry) => entry.from > now);

    const { container, body } = this.#createFrame();
    if (current) body.appendChild(this.#current(current, now));
    if (next) body.appendChild(this.#card(next, now));
    if (after) body.appendChild(this.#after(after));
    return container;
  }

  override async onRemove() {
    clearInterval(this.#interval);
    this.#container = null;
    this.#body = null;
  }
}

registerWidget(new VolgendeVakWidget());
