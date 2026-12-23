import { browser, getExtensionImage } from "../../common/utils.js";

export type UpdateMessage = {
  id: string;
  version: string;
  date: string;
  title: string;
  body: string;
};

type UpdatesState = {
  lastSeenVersion: string | null;
  readIds: string[];
};

export const UPDATE_MESSAGES: UpdateMessage[] = [
  {
    id: "6.2.1-widget-tray",
    version: "6.2.1",
    date: "2026-12-23",
    title: "Nieuwe widget-lade en zoekbalk",
    body: "De widget-bag is vernieuwd: een lade onderaan met categorieën en een zoekbalk. Druk op W om widgets te zoeken.",
  },
  {
    id: "6.2.1-quicks",
    version: "6.2.1",
    date: "2026-12-23",
    title: "Quicks widget",
    body: "Sla je favoriete links op en open ze in een klik vanuit de Quicks widget.",
  },
  {
    id: "6.2.1-photo-widget",
    version: "6.2.1",
    date: "2026-12-23",
    title: "Foto widget",
    body: "Toon je eigen foto op je startpagina met de nieuwe Foto widget.",
  },
  {
    id: "6.2.1-pomodoro",
    version: "6.2.1",
    date: "2026-12-23",
    title: "Vernieuwde Pomodoro",
    body: "De Pomodoro widget heeft een nieuwe opmaak en meer instellingen gekregen.",
  },
];

const UPDATE_STATE_KEY = "updateState";
let state: UpdatesState | null = null;

async function loadState(): Promise<UpdatesState | null> {
  const stored = (await browser.runtime.sendMessage({
    action: "getUpdateState",
  })) as UpdatesState | null;
  return stored ?? null;
}

async function saveState(): Promise<void> {
  if (!state) return;
  await browser.runtime.sendMessage({
    action: "setUpdateState",
    state,
  });
}

function messagesForVersion(version: string): UpdateMessage[] {
  return UPDATE_MESSAGES.filter((message) => message.version === version);
}

function countUnread(): number {
  if (!state) return 0;
  return UPDATE_MESSAGES.filter(
    (message) => !state?.readIds.includes(message.id)
  ).length;
}

async function markRead(id: string): Promise<void> {
  if (!state || state.readIds.includes(id)) return;
  state.readIds = [...state.readIds, id];
  await saveState();
  document
    .querySelectorAll<HTMLElement>(".smpp-updates-section")
    .forEach((section) => renderSection(section));
}

function renderSection(section: HTMLElement): void {
  const header = document.createElement("div");
  header.classList.add("smpp-updates-header");

  const logo = document.createElement("img");
  logo.classList.add("smpp-updates-logo");
  logo.src = getExtensionImage("icons/smpp/128.png");
  logo.alt = "";

  const heading = document.createElement("span");
  heading.classList.add("smpp-updates-heading");
  heading.textContent = "Smartschool++";

  header.appendChild(logo);
  header.appendChild(heading);

  const unread = countUnread();
  if (unread > 0) {
    const badge = document.createElement("span");
    badge.classList.add("smpp-updates-unread");
    badge.textContent = String(unread);
    header.appendChild(badge);
  }

  const list = document.createElement("div");
  list.classList.add("smpp-updates-list");

  if (UPDATE_MESSAGES.length === 0) {
    const empty = document.createElement("p");
    empty.classList.add("smpp-updates-empty");
    empty.textContent = "Geen updates.";
    list.appendChild(empty);
  }

  for (const message of UPDATE_MESSAGES) {
    const read = state?.readIds.includes(message.id) ?? false;
    const card = document.createElement("button");
    card.type = "button";
    card.classList.add("smpp-update-card");
    card.classList.add(read ? "is-read" : "is-unread");

    const top = document.createElement("div");
    top.classList.add("smpp-update-card-top");

    const dot = document.createElement("span");
    dot.classList.add("smpp-update-dot");

    const title = document.createElement("span");
    title.classList.add("smpp-update-card-title");
    title.textContent = message.title;

    const version = document.createElement("span");
    version.classList.add("smpp-update-card-version");
    version.textContent = "v" + message.version;

    top.appendChild(dot);
    top.appendChild(title);
    top.appendChild(version);

    const body = document.createElement("span");
    body.classList.add("smpp-update-card-body");
    body.textContent = message.body;

    card.appendChild(top);
    card.appendChild(body);

    card.addEventListener("click", () => {
      void markRead(message.id);
    });

    list.appendChild(card);
  }

  section.replaceChildren(header, list);
}

function ensureSection(): void {
  const menu = document.getElementById("notifsMenu");
  if (!menu) return;
  if (menu.querySelector(".smpp-updates-section")) return;

  const section = document.createElement("section");
  section.classList.add("smpp-updates-section");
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

function startNotificationInjection(): void {
  ensureSection();
  let frame = 0;
  const observer = new MutationObserver(() => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      ensureSection();
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

function showUpdateSplash(version: string, onContinue: () => void): void {
  if (document.querySelector(".smpp-updates-splash")) return;

  const overlay = document.createElement("div");
  overlay.classList.add("smpp-updates-splash");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");

  const card = document.createElement("div");
  card.classList.add("smpp-updates-splash-card");

  const logo = document.createElement("img");
  logo.classList.add("smpp-updates-splash-logo");
  logo.src = getExtensionImage("icons/smpp/128.png");
  logo.alt = "Smartschool++";

  const title = document.createElement("h2");
  title.classList.add("smpp-updates-splash-title");
  title.textContent = "Hey, er zijn nieuwe features!";

  const text = document.createElement("p");
  text.classList.add("smpp-updates-splash-text");
  text.textContent =
    "Smartschool++ is bijgewerkt naar versie " + version + ".";

  const highlights = document.createElement("ul");
  highlights.classList.add("smpp-updates-splash-list");
  for (const message of messagesForVersion(version)) {
    const item = document.createElement("li");
    item.textContent = message.title;
    highlights.appendChild(item);
  }

  const hint = document.createElement("p");
  hint.classList.add("smpp-updates-splash-hint");
  hint.textContent =
    "Je vindt alle updates later terug bij Meldingen, onder Smartschool++.";

  const button = document.createElement("button");
  button.type = "button";
  button.classList.add("smpp-updates-splash-button");
  button.textContent = "Verdergaan";

  card.appendChild(logo);
  card.appendChild(title);
  card.appendChild(text);
  if (highlights.childElementCount > 0) card.appendChild(highlights);
  card.appendChild(hint);
  card.appendChild(button);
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

  const version = browser.runtime.getManifest().version as string;
  state = await loadState();

  if (!state) {
    state = { lastSeenVersion: null, readIds: [] };
  }

  if (state.lastSeenVersion === null) {
    state.lastSeenVersion = version;
    await saveState();
  } else if (state.lastSeenVersion !== version && showSplash) {
    showUpdateSplash(version, () => {
      if (!state) return;
      state.lastSeenVersion = version;
      void saveState();
    });
  }

  startNotificationInjection();
}
