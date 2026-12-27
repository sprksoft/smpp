import { browser } from "../common/utils.js";
import {
  decayedScore,
  type UsageData,
} from "../main-features/quick-menu/usage.js";

const STORAGE_KEY = "quickMenuUsage";
const MAX_ENTRIES = 200;
const MIN_SCORE = 0.05;

let queue: Promise<unknown> = Promise.resolve();

export async function getQuickMenuUsage(): Promise<UsageData> {
  const stored = (await browser.storage.local.get(STORAGE_KEY))[STORAGE_KEY] as
    Partial<UsageData> | undefined;
  return { entries: stored?.entries ?? {}, order: stored?.order ?? [] };
}

function update(change: (data: UsageData) => void): Promise<void> {
  const run = queue.then(async () => {
    const data = await getQuickMenuUsage();
    change(data);
    await browser.storage.local.set({ [STORAGE_KEY]: data });
  });
  queue = run.catch(() => undefined);
  return run;
}

export function recordQuickMenuUse(key: unknown): Promise<void> {
  if (typeof key !== "string" || key === "" || key.length > 300) {
    return Promise.resolve();
  }
  return update((data) => {
    const now = Date.now();
    const entries = new Map(Object.entries(data.entries));
    entries.set(key, {
      score: decayedScore(entries.get(key), now) + 1,
      time: now,
    });
    data.entries = Object.fromEntries(
      [...entries]
        .filter(([, entry]) => decayedScore(entry, now) >= MIN_SCORE)
        .sort((a, b) => decayedScore(b[1], now) - decayedScore(a[1], now))
        .slice(0, MAX_ENTRIES)
    );
  });
}

export function setQuickMenuOrder(order: unknown): Promise<void> {
  if (!Array.isArray(order)) return Promise.resolve();
  return update((data) => {
    data.order = order
      .filter((key) => typeof key === "string")
      .slice(0, MAX_ENTRIES);
  });
}
