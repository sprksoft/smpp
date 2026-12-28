import { browser } from "../common/utils.js";
import {
  isAchievementId,
  type UnlockedAchievements,
} from "../main-features/achievements/registry.js";

const STORAGE_KEY = "achievements";

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

export async function getAchievements(): Promise<UnlockedAchievements> {
  const stored = await browser.storage.local.get(STORAGE_KEY);
  return stored[STORAGE_KEY] ?? {};
}

export function unlockAchievement(id: unknown): Promise<boolean> {
  return enqueue(async () => {
    if (!isAchievementId(id)) throw new Error(`Unknown achievement: ${id}`);
    const unlocked = await getAchievements();
    if (unlocked[id] !== undefined) return false;
    unlocked[id] = Date.now();
    await browser.storage.local.set({ [STORAGE_KEY]: unlocked });
    return true;
  });
}

export function resetAchievements(): Promise<void> {
  return enqueue(() => browser.storage.local.remove(STORAGE_KEY));
}
