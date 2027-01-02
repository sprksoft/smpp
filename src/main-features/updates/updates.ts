import { browser, getExtensionImage, releaseOf } from "../../common/utils.js";
import { animateHeight } from "../appearance/height-animation.js";
import patchNotesSource from "./patch-notes.md";

type PatchNote = {
  title: string;
  body: string;
};

type PatchNotes = {
  version: string;
  notes: PatchNote[];
};

type UpdatesState = {
  seenRelease: string | null;
  readRelease: string | null;
  splashRelease: string | null;
  collapsed: boolean;
};

const chevronSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;

const READ_FADE_DELAY = 1200;

const patchNotes = parsePatchNotes(patchNotesSource);

let state: UpdatesState | null = null;
let release: string | null = null;
let saveQueued = false;

function parsePatchNotes(source: string): PatchNotes {
  let version = "";
  const notes: PatchNote[] = [];
  let current: { title: string; lines: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    notes.push({
      title: current.title,
      body: current.lines.join(" ").replace(/\s+/g, " ").trim(),
    });
    current = null;
  };
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      flush();
      current = { title: line.slice(3).trim(), lines: [] };
    } else if (line.startsWith("# ")) {
      flush();
      version = line.slice(2).trim();
    } else if (line && current) {
      current.lines.push(line);
    }
  }
  flush();
  return { version, notes };
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function normalizeState(raw: unknown): UpdatesState | null {
  if (!raw || typeof raw !== "object") return null;
  const stored = raw as Record<string, unknown>;
  const legacy = !("seenRelease" in stored);
  if (legacy) {
    const lastSeen = releaseOf(asString(stored["lastSeenVersion"]));
    return {
      seenRelease: lastSeen,
      readRelease: null,
      splashRelease:
        releaseOf(asString(stored["splashVersion"])) ??
        ("splashVersion" in stored ? null : lastSeen),
      collapsed: stored["collapsed"] === true,
    };
  }
  return {
    seenRelease: asString(stored["seenRelease"]),
    readRelease: asString(stored["readRelease"]),
    splashRelease: asString(stored["splashRelease"]),
    collapsed: stored["collapsed"] === true,
  };
}

async function loadState(): Promise<UpdatesState | null> {
  const stored = await browser.runtime.sendMessage({
    action: "getUpdateState",
  });
  return normalizeState(stored);
}

async function saveState(): Promise<void> {
  if (!state) return;
  await browser.runtime.sendMessage({
    action: "setUpdateState",
    state,
  });
}

function queueSave(): void {
  if (saveQueued) return;
  saveQueued = true;
  queueMicrotask(() => {
    saveQueued = false;
    void saveState();
  });
}

function hasCurrentNotes(): boolean {
  return (
    release !== null &&
    patchNotes.notes.length > 0 &&
    releaseOf(patchNotes.version) === release
  );
}

function isRead(): boolean {
  return state?.readRelease === release;
}

function countUnread(): number {
  if (!state || !hasCurrentNotes() || isRead()) return 0;
  return patchNotes.notes.length;
}

function unreadLabel(count: number): string {
  return count === 1 ? "1 nieuw" : count + " nieuw";
}

function refreshCounters(): void {
  const unread = countUnread();
  document
    .querySelectorAll<HTMLElement>(".smpp-updates-count")
    .forEach((count) => {
      count.textContent = unreadLabel(unread);
      count.hidden = unread === 0;
    });
  syncNotificationBadge();
}

function markRead(list: HTMLElement): void {
  if (!state || isRead()) return;
  state.readRelease = release;
  queueSave();
  refreshCounters();
  window.setTimeout(() => {
    list
      .querySelectorAll(".smpp-update-entry.is-unread")
      .forEach((entry) => entry.classList.remove("is-unread"));
  }, READ_FADE_DELAY);
}

function observeRead(list: HTMLElement): void {
  if (isRead()) return;
  const observer = new IntersectionObserver(
    (records) => {
      if (!records.some((record) => record.isIntersecting)) return;
      observer.disconnect();
      markRead(list);
    },
    { threshold: 0.3 }
  );
  observer.observe(list);
}

function createEntry(note: PatchNote, unread: boolean): HTMLElement {
  const entry = document.createElement("li");
  entry.classList.add("smpp-update-entry");
  if (unread) entry.classList.add("is-unread");

  const dot = document.createElement("span");
  dot.classList.add("smpp-update-dot");
  dot.setAttribute("aria-hidden", "true");

  const title = document.createElement("span");
  title.classList.add("smpp-update-title");
  title.textContent = note.title;

  const body = document.createElement("p");
  body.classList.add("smpp-update-body");
  body.textContent = note.body;

  entry.append(dot, title, body);
  return entry;
}

function createList(): HTMLElement {
  const list = document.createElement("div");
  list.classList.add("smpp-updates-list");

  const meta = document.createElement("p");
  meta.classList.add("smpp-updates-version");
  if (patchNotes.version == "7.0.0") {
    meta.textContent =
      "Software version 7.0,\n looking at life through the eyes of a tirehub.";
  } else {
    meta.textContent = "Versie " + patchNotes.version;
  }

  const unread = !isRead();
  const entries = document.createElement("ul");
  entries.classList.add("smpp-updates-entries");
  for (const note of patchNotes.notes) {
    entries.appendChild(createEntry(note, unread));
  }

  list.append(meta, entries);
  observeRead(list);
  return list;
}

function setCollapsed(
  section: HTMLElement,
  toggle: HTMLButtonElement,
  list: HTMLElement,
  collapsed: boolean
): void {
  animateHeight(section, () => {
    section.classList.toggle("is-collapsed", collapsed);
    list.hidden = collapsed;
    toggle.setAttribute("aria-expanded", String(!collapsed));
  });
}

function renderSection(section: HTMLElement): void {
  const collapsed = state?.collapsed ?? false;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.classList.add("smpp-updates-header");
  toggle.title = "Updates in- of uitklappen";

  const logo = document.createElement("img");
  logo.classList.add("smpp-updates-logo");
  logo.src = getExtensionImage("icons/smpp/128.png");
  logo.alt = "";

  const heading = document.createElement("span");
  heading.classList.add("smpp-updates-heading");
  heading.textContent = "Smartschool++";

  const unread = countUnread();
  const count = document.createElement("span");
  count.classList.add("smpp-updates-count");
  count.textContent = unreadLabel(unread);
  count.hidden = unread === 0;

  const chevron = document.createElement("span");
  chevron.classList.add("smpp-updates-chevron");
  chevron.setAttribute("aria-hidden", "true");
  chevron.innerHTML = chevronSvg;

  toggle.append(logo, heading, count, chevron);

  const list = createList();
  list.id = "smpp-updates-list";
  toggle.setAttribute("aria-controls", list.id);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  list.hidden = collapsed;
  section.classList.toggle("is-collapsed", collapsed);

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!state) return;
    state.collapsed = !state.collapsed;
    queueSave();
    setCollapsed(section, toggle, list, state.collapsed);
  });

  section.replaceChildren(toggle, list);
}

function ensureSection(): void {
  if (!hasCurrentNotes()) return;
  const menu = document.getElementById("notifsMenu");
  if (!menu) return;
  if (menu.querySelector(".smpp-updates-section")) return;

  const section = document.createElement("section");
  section.classList.add("smpp-updates-section");
  section.setAttribute("aria-label", "Smartschool++ updates");
  renderSection(section);

  const list = menu.querySelector(".js-notifs-list");
  if (list?.parentElement) {
    list.parentElement.insertBefore(section, list);
    return;
  }

  const content = menu.querySelector(".notifs__content");
  if (content) {
    content.prepend(section);
    return;
  }

  menu.prepend(section);
}

function readSmartschoolCount(badge: HTMLElement): number {
  if (badge.hidden) return 0;
  const raw = badge.dataset["value"] ?? badge.textContent ?? "";
  const value = parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function syncNotificationBadge(): void {
  const button = document.querySelector<HTMLElement>(".js-btn-notifs");
  if (!button) return;
  const original = button.querySelector<HTMLElement>(".js-badge-notifs");
  const existing = button.querySelector<HTMLElement>(".smpp-updates-badge");
  const unread = countUnread();

  if (!original || unread === 0) {
    existing?.remove();
    button.classList.remove("smpp-notifs-combined");
    return;
  }

  const total = readSmartschoolCount(original) + unread;
  const text = total > 99 ? "99+" : String(total);
  const label = total + " Ongelezen meldingen";

  let badge = existing;
  if (!badge) {
    badge = document.createElement("span");
    badge.classList.add("topnav__badge", "smpp-updates-badge");
    badge.setAttribute("role", "status");
    badge.setAttribute("aria-live", "polite");
    badge.style.position = getComputedStyle(original).position;
    original.after(badge);
  }
  if (badge.textContent !== text) badge.textContent = text;
  if (badge.getAttribute("aria-label") !== label) {
    badge.setAttribute("aria-label", label);
  }
  if (!button.classList.contains("smpp-notifs-combined")) {
    button.classList.add("smpp-notifs-combined");
  }
}

function startNotificationInjection(): void {
  ensureSection();
  syncNotificationBadge();
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      ensureSection();
      syncNotificationBadge();
    });
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-value", "hidden"],
  });
}

function showUpdateSplash(onContinue: () => void): void {
  if (document.querySelector(".smpp-updates-splash")) return;

  const overlay = document.createElement("div");
  overlay.classList.add("smpp-updates-splash");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "smpp-updates-splash-title");

  const card = document.createElement("div");
  card.classList.add("smpp-updates-splash-card");

  const logo = document.createElement("img");
  logo.classList.add("smpp-updates-splash-logo");
  logo.src = getExtensionImage("icons/smpp/128.png");
  logo.alt = "";

  const title = document.createElement("h2");
  title.id = "smpp-updates-splash-title";
  title.classList.add("smpp-updates-splash-title");
  title.textContent = "Nieuw in Smartschool++";

  const text = document.createElement("p");
  text.classList.add("smpp-updates-splash-text");

  if (patchNotes.version == "7.0.0") {
    text.textContent =
      "Software version 7.0,\n looking at life through the eyes of a tirehub.";
  } else {
    text.textContent = "Versie " + patchNotes.version;
  }

  const highlights = document.createElement("ul");
  highlights.classList.add("smpp-updates-splash-list");
  for (const note of patchNotes.notes) {
    const item = document.createElement("li");
    const dot = document.createElement("span");
    dot.classList.add("smpp-updates-splash-dot");
    dot.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.textContent = note.title;
    item.append(dot, label);
    highlights.appendChild(item);
  }

  const hint = document.createElement("p");
  hint.classList.add("smpp-updates-splash-hint");
  hint.textContent = "Meer uitleg vind je bij je meldingen.";

  const button = document.createElement("button");
  button.type = "button";
  button.classList.add("smpp-updates-splash-button");
  button.textContent = "Verdergaan";

  card.append(logo, title, text, highlights, hint, button);
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    overlay.remove();
    onContinue();
  };

  button.addEventListener("click", close);
  button.focus();
}

export async function initUpdates(showSplash: boolean): Promise<void> {
  if (window !== window.top) return;

  release = releaseOf(browser.runtime.getManifest().version as string);
  const loaded = await loadState();

  if (!loaded) {
    state = {
      seenRelease: release,
      readRelease: release,
      splashRelease: release,
      collapsed: false,
    };
    await saveState();
  } else {
    state = loaded;
    if (state.seenRelease !== release) {
      state.seenRelease = release;
      state.collapsed = false;
      await saveState();
    }
  }

  if (showSplash && hasCurrentNotes() && state.splashRelease !== release) {
    showUpdateSplash(() => {
      if (!state) return;
      state.splashRelease = release;
      void saveState();
    });
  }

  startNotificationInjection();
}
