import { openURL } from "../../common/utils.js";

export type QuickOption = {
  value: string;
  kind?: string;
  meta?: string;
  badge?: string;
  url?: string;
  loadChildren?: () => Promise<QuickOption[]>;
  onAccept?: () => void;
};

type ModuleLoader = (url: string, label: string) => Promise<QuickOption[]>;

type ModuleDef = {
  key: string;
  label: string;
  loader?: ModuleLoader;
};

const MODULES: ModuleDef[] = [
  { key: "news", label: "vaknieuws" },
  { key: "documents", label: "documenten", loader: loadFolder },
  { key: "uploadzone", label: "uploadzone" },
  { key: "exercises", label: "oefeningen", loader: loadFolder },
  { key: "tasks", label: "taken", loader: loadTasks },
  { key: "lpaths", label: "leerpaden" },
  { key: "weblinks", label: "weblinks", loader: loadFolder },
  { key: "cooperate", label: "samenwerken" },
  { key: "classmates", label: "studiegenoten" },
  { key: "forum", label: "forum" },
  { key: "survey", label: "enquêtes" },
  { key: "wiki", label: "wiki" },
];

const MAX_ITEMS = 300;

const cache = new Map<string, Promise<QuickOption[]>>();

function cached(key: string, load: () => Promise<QuickOption[]>) {
  const existing = cache.get(key);
  if (existing) {
    return existing;
  }
  const promise = load();
  cache.set(key, promise);
  promise.catch(() => {
    if (cache.get(key) === promise) {
      cache.delete(key);
    }
  });
  return promise;
}

function absoluteUrl(href: string, base: string): string | null {
  if (!href) {
    return null;
  }
  const lower = href.trim().toLowerCase();
  if (
    lower.startsWith("#") ||
    lower.startsWith("javascript:") ||
    lower.startsWith("mailto:")
  ) {
    return null;
  }
  try {
    const url = new URL(href, new URL(base, location.href));
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

function sameOrigin(url: string): boolean {
  try {
    return new URL(url, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

async function fetchDocument(url: string): Promise<Document> {
  if (!sameOrigin(url)) {
    throw new Error("cross-origin");
  }
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error("http " + response.status);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("html")) {
    throw new Error("not html");
  }
  const html = await response.text();
  return new DOMParser().parseFromString(html, "text/html");
}

function cleanText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function openOption(value: string, url: string): QuickOption {
  return {
    value,
    kind: "open",
    url,
    onAccept: () => openURL(url),
  };
}

type FileType = { kind: string; badge: string };

function fileTypeFor(mime: string, name: string): FileType {
  const extMatch = name.match(/\.([a-z0-9]{1,5})$/i);
  const mimeExt = mime.split("_").pop() ?? "";
  const badge = (extMatch?.[1] ?? mimeExt).toUpperCase();
  const group = mime.split("_")[0] ?? "";
  if (mime === "pdf" || badge === "PDF") {
    return { kind: "pdf", badge: "PDF" };
  }
  if (group === "text") {
    return { kind: "word", badge };
  }
  if (group === "calc") {
    return { kind: "sheet", badge };
  }
  if (group === "pres") {
    return { kind: "slides", badge };
  }
  if (group === "img") {
    return { kind: "image", badge };
  }
  if (group === "video" || group === "audio") {
    return { kind: "video", badge };
  }
  if (group === "web") {
    return { kind: "web", badge };
  }
  return { kind: "file", badge: mime && mime !== "ascii" ? badge : "" };
}

function mimeOf(el: Element | null): string {
  if (!el) {
    return "";
  }
  const source =
    (el.getAttribute("style") ?? "") + " " + (el.getAttribute("src") ?? "");
  const match = source.match(/mime_([a-z0-9_]+?)_(?:16|32|64)x(?:16|32|64)/i);
  if (match?.[1]) {
    return match[1].toLowerCase();
  }
  const loose = source.match(/\/mime_([a-z0-9_]+)\//i);
  return loose?.[1]?.toLowerCase() ?? "";
}

function linkFromOnclick(onclick: string, base: string): string | null {
  const decoded = onclick.replace(/&quot;/g, '"');
  const match = decoded.match(/["'](\/[A-Za-z][^"']*)["']/);
  if (!match?.[1]) {
    return null;
  }
  const url = absoluteUrl(match[1], base);
  return url && sameOrigin(url) ? url : null;
}

function cmRows(doc: Document): Element[] {
  const body = doc.querySelector(".smsc_cm_body");
  const scope = body ?? doc;
  return Array.from(scope.querySelectorAll(".smsc_cm_body_row"));
}

function isFolderRow(block: Element | null, href: string): boolean {
  if (block?.classList.contains("folder")) {
    return true;
  }
  if (mimeOf(block) === "folder") {
    return true;
  }
  return (
    /(?:\/parentID\/|[?&]parentID=)\d+/i.test(href) &&
    !/(?:\/docID\/|[?&]docID=)/i.test(href)
  );
}

function folderOption(name: string, url: string, meta?: string): QuickOption {
  const option: QuickOption = {
    value: name,
    kind: "folder",
    url,
    loadChildren: () => loadFolder(url, "deze map"),
  };
  if (meta) {
    option.meta = meta;
  }
  return option;
}

async function loadFolder(
  pageUrl: string,
  label: string
): Promise<QuickOption[]> {
  return cached("folder:" + pageUrl, async () => {
    const doc = await fetchDocument(pageUrl);
    const options: QuickOption[] = [openOption("open " + label, pageUrl)];
    const seen = new Set<string>();
    const isWeblinks = /\/weblinks\//i.test(
      new URL(pageUrl, location.href).pathname
    );
    const isExercises = /module=exercises/i.test(pageUrl);

    for (const row of cmRows(doc)) {
      if (options.length > MAX_ITEMS) {
        break;
      }
      const block = row.querySelector(".smsc_cm_body_row_block");
      const anchor =
        row.querySelector(".name a.smsc_cm_link") ??
        row.querySelector(".name a") ??
        row.querySelector("a[href]");
      if (!anchor) {
        continue;
      }
      const name = cleanText(
        anchor.getAttribute("title") && !isWeblinks
          ? anchor.getAttribute("title")
          : anchor.textContent
      );
      if (!name) {
        continue;
      }
      const rawHref = anchor.getAttribute("href") ?? "";
      let url = absoluteUrl(rawHref, pageUrl);
      if (!url) {
        url = linkFromOnclick(anchor.getAttribute("onclick") ?? "", pageUrl);
      }
      const key = (url ?? "") + "|" + name;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      const desc = cleanText(
        row.querySelector(".smsc_cm_body_row_block_desc")?.textContent
      );

      if (url && isFolderRow(block, url)) {
        if (sameOrigin(url) && url !== pageUrl) {
          options.push(folderOption(name, url, desc || undefined));
        }
        continue;
      }

      const target = url ?? pageUrl;
      const option: QuickOption = { value: name, url: target };

      if (isWeblinks || block?.classList.contains("weblink")) {
        option.kind = "weblink";
        const real = anchor.getAttribute("title");
        option.meta = cleanText(real) || desc;
        option.onAccept = () => openURL(target, true);
      } else if (isExercises && !mimeOf(block)) {
        option.kind = "exercise";
        if (desc) {
          option.meta = desc;
        }
        option.onAccept = () => openURL(target);
      } else {
        const type = fileTypeFor(mimeOf(block), name);
        option.kind = type.kind;
        if (type.badge) {
          option.badge = type.badge;
        }
        const info = cleanText(
          row.querySelector(".smsc_cm_body_row_block_mime")?.textContent
        );
        const meta = info || desc;
        if (meta) {
          option.meta = meta;
        }
        option.onAccept = url
          ? () => openURL(target, true)
          : () => openURL(pageUrl);
      }
      options.push(option);
    }
    return options;
  });
}

async function loadTasks(
  pageUrl: string,
  label: string
): Promise<QuickOption[]> {
  return cached("tasks:" + pageUrl, async () => {
    const doc = await fetchDocument(pageUrl);
    const options: QuickOption[] = [openOption("open " + label, pageUrl)];
    for (const row of cmRows(doc)) {
      if (options.length > MAX_ITEMS) {
        break;
      }
      const name = cleanText(row.querySelector(".name")?.textContent);
      if (!name) {
        continue;
      }
      const due = cleanText(
        row.querySelector(".smsc_cm_body_row_block_indien")?.textContent
      );
      const attachments: QuickOption[] = [];
      for (const line of Array.from(
        row.querySelectorAll(".smsc_cm_task_attachment_line, .smsc-download")
      )) {
        const anchor =
          line.querySelector("a.smsc-download__link") ??
          line.querySelector("a[href]");
        const url = absoluteUrl(anchor?.getAttribute("href") ?? "", pageUrl);
        if (!anchor || !url || attachments.some((a) => a.url === url)) {
          continue;
        }
        const text = cleanText(anchor.textContent);
        const fileName = cleanText(text.replace(/\s*\([^)]*\)\s*$/, ""));
        const size = text.match(/\(([^)]*)\)\s*$/)?.[1];
        const type = fileTypeFor(mimeOf(line.querySelector("img")), fileName);
        const option: QuickOption = {
          value: fileName || text,
          kind: type.kind,
          url,
          onAccept: () => openURL(url, true),
        };
        if (type.badge) {
          option.badge = type.badge;
        }
        if (size) {
          option.meta = size;
        }
        attachments.push(option);
      }

      const option: QuickOption = { value: name, kind: "task", url: pageUrl };
      if (due && !/:\s*-?$/.test(due)) {
        option.meta = due;
      }
      if (attachments.length > 0) {
        const children = [openOption("open " + label, pageUrl), ...attachments];
        option.loadChildren = async () => children;
      } else {
        option.onAccept = () => openURL(pageUrl);
      }
      options.push(option);
    }
    return options;
  });
}

async function loadModules(courseUrl: string): Promise<QuickOption[]> {
  return cached("modules:" + courseUrl, async () => {
    const doc = await fetchDocument(courseUrl);

    const courseId = courseUrl.match(/courseID[=/](\d+)/i)?.[1];
    const found = new Map<string, string>();
    for (const anchor of Array.from(doc.querySelectorAll("a[href]"))) {
      const raw = anchor.getAttribute("href");
      const url = raw ? absoluteUrl(raw, courseUrl) : null;
      if (!url || !sameOrigin(url)) {
        continue;
      }
      const href = url.toLowerCase();
      if (
        courseId &&
        !new RegExp(`courseid[=/]${courseId}(?!\\d)`).test(href)
      ) {
        continue;
      }
      const text = cleanText(anchor.textContent).toLowerCase();
      for (const mod of MODULES) {
        if (found.has(mod.key)) {
          continue;
        }
        const matchesHref =
          href.includes(`/${mod.key}/`) || href.includes(`module=${mod.key}`);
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
      const option: QuickOption = { value: mod.label, kind: "module", url };
      const loader = mod.loader;
      if (loader) {
        option.loadChildren = () => loader(url, mod.label);
      } else {
        option.onAccept = () => openURL(url);
      }
      options.push(option);
    }
    return options;
  });
}

export async function getCourseOptions(
  courseUrl: string
): Promise<QuickOption[]> {
  const modules = await loadModules(courseUrl);
  return [openOption("open vak", courseUrl), ...modules];
}
