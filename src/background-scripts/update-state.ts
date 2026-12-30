import { browser, releaseOf } from "../common/utils.js";

const STORAGE_KEY = "updateState";

export function initUpdateState(): void {
  browser.runtime.onInstalled.addListener(
    async (details: { reason: string; previousVersion?: string }) => {
      if (details.reason !== "update") return;
      const previous = releaseOf(details.previousVersion);
      const current = releaseOf(browser.runtime.getManifest().version);
      if (!previous || previous === current) return;
      await browser.storage.local.set({
        [STORAGE_KEY]: {
          seenRelease: previous,
          readRelease: previous,
          splashRelease: previous,
          collapsed: false,
        },
      });
    }
  );
}
