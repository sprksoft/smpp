import { browser, fillObjectWithDefaults } from "../common/utils.js";
import { loadJSON } from "./json-loader.js";
import { getThemes } from "./themes.js";
import { StorageCache } from "./storage-cache.js";

let settingsTemplate: any;
let defaultSettings: any;

// The template as it is in the file. Its keys (categories and fields) never
// change, only the theme list in getSettingsTemplate() does.
async function getRawSettingsTemplate() {
  if (!settingsTemplate) {
    settingsTemplate = await loadJSON(
      "background-scripts/data/settings-template.json"
    );
  }
  return settingsTemplate;
}

export async function getSettingsTemplate() {
  const template = await getRawSettingsTemplate();
  template.appearance.theme = Object.keys(await getThemes());
  return template;
}

export async function getDefaultSettings() {
  if (!defaultSettings) {
    defaultSettings = await loadJSON(
      "background-scripts/data/default-settings.json"
    );
  }
  return defaultSettings;
}

async function loadSettingsData() {
  let data = (await browser.storage.local.get("settingsData")).settingsData;
  // Cloned: fillObjectWithDefaults puts the default objects themselves into
  // `data`, which would let later changes to the settings modify the defaults.
  data = fillObjectWithDefaults(
    data,
    structuredClone(await getDefaultSettings())
  );

  let categorized: { [key: string]: { [key: string]: any } } = {};
  const template = await getRawSettingsTemplate();
  for (const cat of Object.keys(template)) {
    for (const fieldName of Object.keys(template[cat])) {
      if (!categorized[cat]) {
        categorized[cat] = {};
      }
      Object.assign(categorized[cat], { [fieldName]: data[fieldName] });
    }
  }
  return categorized;
}

// Almost every message needs the settings, so they're kept in memory.
const settingsCache = new StorageCache(["settingsData"], loadSettingsData);

export function invalidateSettingsCache() {
  settingsCache.invalidate();
}

export async function getSettingsData(): Promise<any> {
  // A copy, callers are free to modify it.
  return structuredClone(await settingsCache.get());
}

export async function setSettingsData(data: {
  [key: string]: { [key: string]: any };
}) {
  const settings: { [key: string]: any } = {};
  for (const category of Object.keys(data)) {
    Object.assign(settings, data[category]);
  }
  await browser.storage.local.set({ settingsData: settings });
  invalidateSettingsCache();
}
