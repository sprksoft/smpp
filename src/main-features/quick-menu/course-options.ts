import { openURL } from "../../common/utils.js";

export type QuickOption = {
  value: string;
  meta?: string;
  url?: string;
  loadChildren?: () => Promise<QuickOption[]>;
  onAccept?: () => void;
};

const MODULES: { key: string; label: string }[] = [
  { key: "news", label: "vaknieuws" },
  { key: "documents", label: "documenten" },
  { key: "uploadzone", label: "uploadzone" },
  { key: "exercises", label: "oefeningen" },
  { key: "tasks", label: "taken" },
  { key: "lpaths", label: "leerpaden" },
  { key: "weblinks", label: "weblinks" },
  { key: "cooperate", label: "samenwerken" },
  { key: "classmates", label: "studiegenoten" },
  { key: "forum", label: "forum" },
  { key: "survey", label: "enquêtes" },
  { key: "wiki", label: "wiki" },
];

const cache = new Map<string, Promise<QuickOption[]>>();

function cached(key: string, load: () => Promise<QuickOption[]>) {
  const existing = cache.get(key);
  if (existing) {
    return existing;
  }
  const promise = load().catch(() => []);
  cache.set(key, promise);
  return promise;
}

function absoluteUrl(href: string, base: string): string | null {
  if (!href) {
    return null;
  }
  const lower = href.toLowerCase();
  if (
    lower.startsWith("#") ||
    lower.startsWith("javascript:") ||
    lower.startsWith("mailto:")
  ) {
    return null;
  }
  try {
    return new URL(href, new URL(base, location.href)).href;
  } catch {
    return null;
  }
}

async function fetchDocument(url: string): Promise<Document | null> {
  try {
    const response = await fetch(url, { credentials: "same-origin" });
    if (!response.ok) {
      return null;
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("html")) {
      return null;
    }
    const html = await response.text();
    return new DOMParser().parseFromString(html, "text/html");
  } catch {
    return null;
  }
}

function cleanText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

async function loadModules(courseUrl: string): Promise<QuickOption[]> {
  return cached("modules:" + courseUrl, async () => {
    const doc = await fetchDocument(courseUrl);
    if (!doc) {
      return [];
    }

    const found = new Map<string, string>();
    for (const anchor of Array.from(doc.querySelectorAll("a[href]"))) {
      const raw = anchor.getAttribute("href");
      const url = raw ? absoluteUrl(raw, courseUrl) : null;
      if (!url) {
        continue;
      }
      const href = url.toLowerCase();
      const text = cleanText(anchor.textContent);
      for (const mod of MODULES) {
        if (found.has(mod.key)) {
          continue;
        }
        const matchesHref =
          href.includes(`/${mod.key}`) ||
          href.includes(`module=${mod.key}`) ||
          href.includes(`module/${mod.key}`);
        const matchesText =
          text === mod.label || text === mod.key || text === mod.key + "s";
        if (matchesHref || matchesText) {
          found.set(mod.key, url);
        }
      }
    }

    const options: QuickOption[] = [];
    for (const mod of MODULES) {
      const url = found.get(mod.key);
      if (!url) {
        continue;
      }
      options.push({
        value: mod.label,
        meta: "vak",
        url,
        onAccept: () => openURL(url),
        loadChildren: () => loadModuleItems(url),
      });
    }
    return options;
  });
}

async function loadModuleItems(pageUrl: string): Promise<QuickOption[]> {
  return cached("items:" + pageUrl, async () => {
    const doc = await fetchDocument(pageUrl);
    if (!doc) {
      return [];
    }

    for (const selector of [
      "nav",
      "header",
      "footer",
      ".topnav",
      ".js-shortcuts-container",
      "script",
      "style",
    ]) {
      for (const el of Array.from(doc.querySelectorAll(selector))) {
        el.remove();
      }
    }

    const root =
      doc.querySelector("main, #content, .content, #container") ?? doc.body;
    if (!root) {
      return [];
    }

    const seen = new Set<string>([pageUrl]);
    const options: QuickOption[] = [];
    for (const anchor of Array.from(root.querySelectorAll("a[href]"))) {
      const raw = anchor.getAttribute("href");
      const url = raw ? absoluteUrl(raw, pageUrl) : null;
      if (!url || seen.has(url)) {
        continue;
      }
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        continue;
      }
      if (parsed.origin !== location.origin) {
        continue;
      }
      if (parsed.pathname === "/") {
        continue;
      }
      const text = cleanText(anchor.textContent);
      if (!text) {
        continue;
      }
      seen.add(url);
      options.push({
        value: text,
        meta: "item",
        url,
        onAccept: () => openURL(url),
      });
      if (options.length >= 200) {
        break;
      }
    }
    return options;
  });
}

export async function getCourseOptions(
  courseUrl: string
): Promise<QuickOption[]> {
  const modules = await loadModules(courseUrl);
  return [
    {
      value: "open vak",
      meta: "vak",
      url: courseUrl,
      onAccept: () => openURL(courseUrl),
    },
    ...modules,
  ];
}
