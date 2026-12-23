// Builds the DOM for one day of the planner widget from a DayLayout.

import { appearOnce } from "../../main-features/appearance/appear-once.js";
import { type PlannedElement, startOfDay } from "../../common/planner-api.js";
import { setPlannerColorVars } from "../../common/planner-colors.js";
import {
  type Banner,
  type Card,
  type DayLayout,
  type Entry,
} from "./layout.js";

const MAX_VISIBLE_BANNERS = 3;
const RAIL_SPACE_PX = 6;
const CARD_GAP_PX = 4;

export type RenderOptions = {
  now: Date;
  day: Date;
  linkFor: (element: PlannedElement) => string | null;
};

export function formatTime(date: Date): string {
  return (
    String(date.getHours()).padStart(2, "0") +
    ":" +
    String(date.getMinutes()).padStart(2, "0")
  );
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString("nl-BE", { day: "numeric", month: "short" });
}

function formatDuration(minutes: number): string {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours}u${String(rest).padStart(2, "0")}` : `${hours}u`;
}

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

// Smartschool's colors, or mixed with the theme: see core/planner-colors.css.
const setColor = setPlannerColorVars;

function link(
  className: string,
  element: PlannedElement,
  options: RenderOptions
): HTMLAnchorElement | HTMLDivElement {
  const href = options.linkFor(element);
  if (!href) return el("div", className);
  const anchor = el("a", className);
  anchor.href = href;
  return anchor;
}

function timeRange(entry: Entry): string {
  return `${formatTime(entry.from)} – ${formatTime(entry.to)}`;
}

function deadlineLabel(deadline: PlannedElement): string {
  return (
    deadline.assignmentType?.abbreviation ||
    deadline.assignmentType?.name?.slice(0, 2) ||
    "!"
  ).toUpperCase();
}

function deadlineDescription(deadline: PlannedElement): string {
  const type = (deadline.assignmentType?.name ?? "Opdracht").replace(
    /^[-\s]+/,
    ""
  );
  const done = deadline.resolvedStatus === "resolved" ? " (afgewerkt)" : "";
  return `${type}: ${deadline.name?.trim() || "zonder titel"}${done}`;
}

function describe(entry: Entry): string {
  const lines = [entry.title];
  lines.push(
    [timeRange(entry), entry.rooms.join(", ")].filter(Boolean).join(", ")
  );
  if (entry.teachers.length) lines.push(entry.teachers.join(", "));
  lines.push(...entry.topics);
  lines.push(...entry.deadlines.map(deadlineDescription));
  return lines.join(". ");
}

export function createBadges(entry: Entry): HTMLElement | null {
  if (!entry.deadlines.length) return null;
  const badges = el("span", "planner-badges");
  for (const deadline of entry.deadlines) {
    const abbreviation = deadlineLabel(deadline);
    const badge = el("span", "planner-badge", abbreviation);
    badge.dataset["type"] = abbreviation;
    if (deadline.resolvedStatus === "resolved") {
      badge.classList.add("planner-badge--done");
    }
    badges.appendChild(badge);
  }
  return badges;
}

// Card text: title line (16px), meta line (14px), topic lines (14px).
const CARD_PADDING_PX = 10;
const TITLE_LINE_PX = 16;
const META_LINE_PX = 14;
const TOPIC_LINE_PX = 14;
const TINY_CARD_PX = 38;

function createCard(card: Card, options: RenderOptions): HTMLElement {
  const { entry } = card;
  const element = link("planner-card", entry.primary, options);
  element.classList.add(`planner-card--${entry.kind}`);
  setColor(element, entry.color);
  element.setAttribute("aria-label", describe(entry));
  element.dataset["key"] = entry.key;
  const height = card.height - CARD_GAP_PX;
  element.style.top = `${card.top}px`;
  // Leave a gap below, so back to back cards don't touch.
  element.style.setProperty("--card-height", `${height}px`);
  element.style.setProperty("--column", String(card.column));
  element.style.setProperty("--span", String(card.columnSpan));
  element.style.setProperty("--columns", String(card.columns));
  if (card.columns > 1) element.classList.add("planner-card--split");
  // Short cards put everything on one line.
  if (card.height < TINY_CARD_PX) element.classList.add("planner-card--tiny");

  // Course • room, badges
  const head = el("div", "planner-card-head");
  head.appendChild(el("span", "planner-card-title", entry.title));
  if (entry.rooms.length) {
    head.appendChild(el("span", "planner-card-room", entry.rooms.join(", ")));
  }
  const badges = createBadges(entry);
  if (badges) head.appendChild(badges);
  element.appendChild(head);

  // 08:30-09:20 • TEACHER
  const meta = el("div", "planner-card-meta");
  const time = el("span", "planner-card-time");
  time.append(
    el("span", "planner-card-from", formatTime(entry.from)),
    el("span", "planner-card-to", `-${formatTime(entry.to)}`)
  );
  meta.appendChild(time);
  if (entry.teachers.length) {
    meta.appendChild(
      el("span", "planner-card-teacher", entry.teachers.join(", "))
    );
  }
  element.appendChild(meta);

  // Topics get the lines that are left; the rest shows when expanded.
  if (entry.topics.length) {
    const lines = Math.floor(
      (height - CARD_PADDING_PX - TITLE_LINE_PX - META_LINE_PX) / TOPIC_LINE_PX
    );
    const topic = el("div", "planner-card-topic", entry.topics.join(" · "));
    topic.style.setProperty("--lines", String(Math.max(lines, 1)));
    if (lines < 1) topic.classList.add("planner-card-topic--hidden");
    element.appendChild(topic);
  }

  // Deadlines in full, only visible when expanded.
  if (entry.deadlines.length && entry.kind !== "deadline") {
    const list = el("ul", "planner-card-deadlines");
    for (const deadline of entry.deadlines) {
      const item = el("li", "", deadlineDescription(deadline));
      if (deadline.resolvedStatus === "resolved") {
        item.classList.add("planner-card-deadline--done");
      }
      list.appendChild(item);
    }
    element.appendChild(list);
  }
  return element;
}

function isTruncated(card: HTMLElement): boolean {
  if (
    card.classList.contains("planner-card--split") ||
    card.classList.contains("planner-card--tiny") ||
    card.querySelector(".planner-card-topic--hidden, .planner-card-deadlines")
  ) {
    return true;
  }
  if (card.scrollHeight > card.clientHeight + 1) return true;
  for (const part of card.querySelectorAll<HTMLElement>(
    ".planner-card-title, .planner-card-room, .planner-card-teacher, .planner-card-topic"
  )) {
    if (
      part.scrollWidth > part.clientWidth + 1 ||
      part.scrollHeight > part.clientHeight + 1
    ) {
      return true;
    }
  }
  return false;
}

type Box = { left: number; width: number; height: number; translate: string };

function boxOf(card: HTMLElement): Box {
  return {
    left: card.offsetLeft,
    width: card.offsetWidth,
    height: card.offsetHeight,
    translate: getComputedStyle(card).translate,
  };
}

function keyframe(box: Box): Keyframe {
  return {
    left: `${box.left}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    translate: box.translate === "none" ? "0px 0px" : box.translate,
  };
}

function shouldAnimate(): boolean {
  return (
    document.body.classList.contains("enableAnimations") &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Overshoots a little, then settles: a soft bounce.
const EXPAND_EASING = "cubic-bezier(0.34, 1.45, 0.64, 1)";
const COLLAPSE_EASING = "cubic-bezier(0.3, 1.2, 0.6, 1)";

/** Cards that don't show everything grow to full width and height on hover. */
function expandOnHover(timeline: HTMLElement, card: HTMLElement) {
  let animation: Animation | null = null;

  const animate = (from: Box, duration: number, easing: string) => {
    if (!shouldAnimate()) return;
    const to = boxOf(card);
    animation = card.animate([keyframe(from), keyframe(to)], {
      duration,
      easing,
    });
    const current = animation;
    current.onfinish = current.oncancel = () => {
      if (animation === current) animation = null;
      if (!card.classList.contains("planner-card--expanded")) {
        card.classList.remove("planner-card--collapsing");
      }
    };
  };

  const expand = () => {
    if (card.classList.contains("planner-card--expanded")) return;
    if (!isTruncated(card)) return;
    const from = boxOf(card);
    animation?.cancel();
    card.classList.remove("planner-card--collapsing");
    card.classList.add("planner-card--expanded");
    // Grow upwards when there is no room below.
    const overflow = card.offsetTop + card.offsetHeight - timeline.offsetHeight;
    if (overflow > 0) {
      card.style.translate = `0 -${Math.min(overflow, card.offsetTop)}px`;
    }
    animate(from, 420, EXPAND_EASING);
  };

  const collapse = () => {
    if (!card.classList.contains("planner-card--expanded")) return;
    if (card.matches(":hover") || card.matches(":focus-visible")) return;
    const from = boxOf(card);
    animation?.cancel();
    card.classList.remove("planner-card--expanded");
    // Stay on top of the neighbours while shrinking back.
    card.classList.add("planner-card--collapsing");
    card.style.translate = "";
    animate(from, 300, COLLAPSE_EASING);
    if (!animation) card.classList.remove("planner-card--collapsing");
  };

  card.addEventListener("mouseenter", expand);
  card.addEventListener("focus", expand);
  card.addEventListener("mouseleave", collapse);
  card.addEventListener("blur", collapse);
}

function bannerMeta(banner: Banner, day: Date): string {
  const { entry } = banner;
  if (banner.span === "time") {
    if (entry.startMinute === 0 && entry.endMinute >= 24 * 60 - 1) {
      return "hele dag";
    }
    return `${formatTime(entry.from)} – ${formatTime(entry.to)}`;
  }
  if (banner.span === "days") {
    const from = startOfDay(entry.from);
    const to = startOfDay(entry.to);
    const today = startOfDay(day).getTime();
    if (from.getTime() === today) return `t/m ${formatShortDate(to)}`;
    if (to.getTime() === today) return "laatste dag";
    return `t/m ${formatShortDate(to)}`;
  }
  return "hele dag";
}

function createBanner(banner: Banner, options: RenderOptions): HTMLElement {
  const { entry } = banner;
  const element = link("planner-banner", entry.primary, options);
  element.classList.add(`planner-banner--${entry.kind}`);
  setColor(element, entry.color);
  const meta = bannerMeta(banner, options.day);
  const lines = [entry.title, meta];
  if (entry.teachers.length) lines.push(entry.teachers.join(", "));
  element.title = lines.join("\n");
  element.appendChild(el("span", "planner-banner-title", entry.title));
  element.appendChild(el("span", "planner-banner-meta", meta));
  return element;
}

function createBanners(layout: DayLayout, options: RenderOptions) {
  const container = el("div", "planner-banners");
  const banners = layout.banners.map((banner) => createBanner(banner, options));
  const hidden =
    banners.length > MAX_VISIBLE_BANNERS
      ? banners.slice(MAX_VISIBLE_BANNERS - 1)
      : [];
  for (const banner of banners) {
    if (hidden.includes(banner)) banner.classList.add("planner-banner--hidden");
    container.appendChild(banner);
  }
  if (hidden.length) {
    const more = el("button", "planner-banners-more", `+${hidden.length} meer`);
    more.type = "button";
    more.addEventListener("click", () => {
      container.classList.toggle("planner-banners--open");
      more.textContent = container.classList.contains("planner-banners--open")
        ? "Minder tonen"
        : `+${hidden.length} meer`;
    });
    container.appendChild(more);
  }
  return container;
}

function createTimeline(layout: DayLayout, options: RenderOptions) {
  const timeline = el("div", "planner-timeline");
  timeline.style.height = `${layout.height}px`;
  timeline.style.setProperty(
    "--rail-space",
    `${layout.rails.length ? (Math.max(...layout.rails.map((r) => r.index)) + 1) * RAIL_SPACE_PX : 0}px`
  );

  for (const rail of layout.rails) {
    const element = el("div", "planner-rail");
    setColor(element, rail.entry.color);
    element.style.top = `${rail.top}px`;
    element.style.height = `${rail.height}px`;
    element.style.left = `${rail.index * RAIL_SPACE_PX}px`;
    element.title = `${rail.entry.title}\n${timeRange(rail.entry)}`;
    timeline.appendChild(element);
  }

  for (const gap of layout.gaps) {
    const element = el("div", "planner-gap");
    element.style.top = `${gap.top}px`;
    element.appendChild(
      el(
        "span",
        "planner-gap-label",
        `${formatDuration(gap.toMinute - gap.fromMinute)} vrij`
      )
    );
    timeline.appendChild(element);
  }

  for (const card of layout.cards) {
    const element = createCard(card, options);
    expandOnHover(timeline, element);
    timeline.appendChild(element);
  }

  const now = el("div", "planner-now");
  now.hidden = true;
  timeline.appendChild(now);
  return timeline;
}

/** Marks past cards and moves the "now" line. Call it every minute. */
export function updateClock(
  root: HTMLElement,
  layout: DayLayout,
  day: Date,
  now: Date
) {
  const dayStart = startOfDay(day).getTime();
  const isToday = startOfDay(now).getTime() === dayStart;
  const nowMinute = (now.getTime() - dayStart) / 60_000;

  for (const card of layout.cards) {
    const element = root.querySelector<HTMLElement>(
      `.planner-card[data-key="${CSS.escape(card.entry.key)}"]`
    );
    if (!element) continue;
    const past = card.entry.to.getTime() <= now.getTime();
    const current = !past && card.entry.from.getTime() <= now.getTime();
    element.classList.toggle("planner-card--past", past);
    element.classList.toggle("planner-card--current", current);
  }

  const line = root.querySelector<HTMLElement>(".planner-now");
  if (!line) return;
  const y = isToday ? layout.minuteToY(nowMinute) : null;
  line.hidden = y === null;
  if (y !== null) line.style.top = `${y}px`;
}

/** The planner body for one day: banners and the timeline. */
export function renderDay(
  layout: DayLayout,
  options: RenderOptions
): HTMLElement {
  const body = el("div", "planner-day");
  if (layout.banners.length) body.appendChild(createBanners(layout, options));
  if (layout.cards.length) {
    body.appendChild(createTimeline(layout, options));
  } else {
    const empty = el("div", "planner-empty");
    const ghost = el("div", "planner-empty-ghost");
    empty.appendChild(ghost);
    const weekend = [0, 6].includes(options.day.getDay());
    const free = layout.banners.some((banner) => banner.entry.kind === "free");
    empty.appendChild(
      el(
        "p",
        "planner-empty-text",
        free || weekend
          ? "Geen lessen"
          : layout.banners.length
            ? "Geen lessen of activiteiten"
            : "Niets gepland"
      )
    );
    body.appendChild(empty);
  }
  updateClock(body, layout, options.day, options.now);
  staggerAppear(body);
  return body;
}

// A quick version of the NMBS / De Lijn cards dropping in, fast enough that
// the planner is usable right away. Each item plays it once (appearOnce), so
// dragging the widget doesn't replay it.
const ITEM_APPEAR_STAGGER_MS = 50;
const ITEM_APPEAR_MAX_DELAY_MS = 200;

function staggerAppear(body: HTMLElement) {
  appearOnce(body);
  body
    .querySelectorAll<HTMLElement>(".planner-banner, .planner-card")
    .forEach((item, index) => {
      const delay = Math.min(
        index * ITEM_APPEAR_STAGGER_MS,
        ITEM_APPEAR_MAX_DELAY_MS
      );
      item.style.animationDelay = `${delay}ms`;
      appearOnce(item);
    });
}
