import { browser } from "../../common/utils.js";

export type UsageEntry = { score: number; time: number };
export type UsageData = {
  entries: Record<string, UsageEntry>;
  order: string[];
};

export const FREQUENT_LIMIT = 5;
const FREQUENT_MIN_SCORE = 2.5;
const OVERTAKE_RATIO = 1.25;
const HALF_LIFE_MS = 30 * 24 * 60 * 60_000;
const LAST_PLACE_KEY = "smpp-quick-menu-last-place";

export function decayedScore(entry: UsageEntry | undefined, now: number) {
  if (!entry) return 0;
  const age = Math.max(0, now - entry.time);
  return entry.score * Math.pow(2, -age / HALF_LIFE_MS);
}

export function placeKeyFor(url: string, base: string): string | null {
  let parsed: URL;
  let origin: string;
  try {
    parsed = new URL(url, base);
    origin = new URL(base).origin;
  } catch {
    return null;
  }
  if (parsed.origin !== origin) return null;
  const target = parsed.pathname + parsed.search;
  const course = target.match(/courseID[=/](\d+)/i)?.[1];
  if (course) return `place:course:${course}`;
  const module = parsed.searchParams.get("module");
  if (module) return `place:module:${module.toLowerCase()}`;
  const segment = parsed.pathname.split("/").find(Boolean);
  if (!segment || segment === "index.php" || segment === "login") return null;
  return `place:path:${segment.toLowerCase()}`;
}

export function rankFrequent(
  scores: Map<string, number>,
  previousOrder: string[]
): string[] {
  const qualifies = (key: string) =>
    (scores.get(key) ?? 0) >= FREQUENT_MIN_SCORE;
  const kept = [...new Set(previousOrder)].filter(qualifies);
  const added = [...scores.keys()]
    .filter((key) => qualifies(key) && !kept.includes(key))
    .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
  const order = [...kept];
  for (const key of added) {
    order.push(key);
  }
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0; j--) {
      const above = order[j - 1] ?? "";
      const below = order[j] ?? "";
      const overtakes =
        (scores.get(below) ?? 0) > (scores.get(above) ?? 0) * OVERTAKE_RATIO;
      const bothNew = !kept.includes(above) && !kept.includes(below);
      if (!overtakes || bothNew) break;
      order[j - 1] = below;
      order[j] = above;
    }
  }
  return order;
}

export function usageBoost(usage: number) {
  return 1 + (0.5 * usage) / (usage + 5);
}

export async function loadUsage(): Promise<UsageData> {
  const stored = (await browser.runtime.sendMessage({
    action: "getQuickMenuUsage",
  })) as Partial<UsageData> | null;
  return {
    entries: stored?.entries ?? {},
    order: Array.isArray(stored?.order) ? stored.order : [],
  };
}

export function recordUse(key: string) {
  void browser.runtime.sendMessage({ action: "recordQuickMenuUse", key });
}

export function saveOrder(order: string[]) {
  void browser.runtime.sendMessage({ action: "setQuickMenuOrder", order });
}

export function recordPlaceVisit() {
  if (window !== window.top) return;
  const key = placeKeyFor(location.href, location.href);
  try {
    if ((sessionStorage.getItem(LAST_PLACE_KEY) ?? "") === (key ?? "")) return;
    sessionStorage.setItem(LAST_PLACE_KEY, key ?? "");
  } catch {
    return;
  }
  if (key) recordUse(key);
}
