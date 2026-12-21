import { browser } from "../common/utils.js";
import { getSettingsData } from "./settings.js";

// Which stylesheet gets injected into Smartschool pages.
// "smpp"    -> extension/smpp.css    (our features + full Smartschool restyle)
// "classic" -> extension/classic.css (our features only, Smartschool keeps its own look)
//
// The stylesheet is registered as a dynamic content script instead of being
// listed in the manifest, so it can be swapped at runtime while keeping the
// exact same injection timing (document_start) and cascade position as a
// manifest "css" entry.
export type StyleMode = "smpp" | "classic";

const STYLE_SCRIPT_ID = "smpp-style";

export async function getStyleMode(): Promise<StyleMode> {
  const settings = await getSettingsData();
  return settings["appearance"]?.["smartschoolLook"] ? "classic" : "smpp";
}

async function registerStylesheet(mode: StyleMode) {
  // Reuse the targeting of the main content script so both stay in sync.
  const mainScript = browser.runtime.getManifest().content_scripts[0];
  const script: any = {
    id: STYLE_SCRIPT_ID,
    matches: mainScript.matches,
    excludeMatches: mainScript.exclude_matches,
    css: [`${mode}.css`],
    runAt: "document_start",
    allFrames: true,
    persistAcrossSessions: true,
    matchOriginAsFallback: true, // equivalent of match_about_blank
  };

  try {
    await browser.scripting.registerContentScripts([script]);
  } catch (err) {
    // Older browsers don't support every option, retry with the required
    // ones only. Without persistAcrossSessions the registration is redone by
    // initStyleRegistration() on every startup, and a page that loaded before
    // that reloads itself once (see ensureStyleMode).
    console.warn("Registering stylesheet failed, retrying with fewer options", err);
    delete script.matchOriginAsFallback;
    delete script.persistAcrossSessions;
    await browser.scripting.registerContentScripts([script]);
  }
}

async function doSync() {
  const mode = await getStyleMode();
  const existing = await browser.scripting.getRegisteredContentScripts({
    ids: [STYLE_SCRIPT_ID],
  });

  if (existing.length > 0) {
    if (existing[0].css?.length === 1 && existing[0].css[0] === `${mode}.css`) {
      return;
    }
    await browser.scripting.unregisterContentScripts({ ids: [STYLE_SCRIPT_ID] });
  }

  await registerStylesheet(mode);
  console.log(`Registered ${mode}.css`);
}

let queue: Promise<void> = Promise.resolve();

// Make sure the registered stylesheet matches the current setting.
// Calls are serialized so concurrent triggers can't race each other.
export function syncStyleRegistration(): Promise<void> {
  queue = queue
    .then(doSync)
    .catch((err) => console.error("Failed to sync stylesheet registration:", err));
  return queue;
}

export function initStyleRegistration() {
  syncStyleRegistration();
  browser.runtime.onInstalled.addListener(() => syncStyleRegistration());
  browser.storage.onChanged.addListener((changes: any, area: string) => {
    if (area === "local" && changes.settingsData) syncStyleRegistration();
  });
}
