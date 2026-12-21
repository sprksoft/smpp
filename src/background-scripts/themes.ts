import { loadJSON } from "./json-loader.js";
import { validateThemeFile } from "../common/theme-file.js";
import { browser, setByPath, fnv1aHash } from "../common/utils.js";
import {
  getBase64,
  getBase64FromResponse,
  getImage,
  removeImage,
  setImage,
} from "./data-background-script.js";
import { getSettingsData, setSettingsData } from "./settings.js";
import type {
  Theme,
  ShareId,
  Themes,
  ThemeCategories,
  ThemeCategory,
  ThemeId,
} from "../main-features/appearance/themes.js";
import type { SMPPImage } from "../main-features/modules/images.js";
import type { ApiThemeInfo } from "./theme_share_api.js";
import { StorageCache } from "./storage-cache.js";

let nativeThemes: Themes | undefined;
let categories: ThemeCategories | undefined;

async function getAllThemes(): Promise<Themes> {
  if (!nativeThemes) {
    nativeThemes = (await loadJSON(
      "background-scripts/data/themes.json"
    )) as Themes;
  }
  let customThemes = await getAllCustomThemes();
  let themes = { ...nativeThemes, ...customThemes };
  return themes;
}

export async function getThemeCategories(includeHidden = false) {
  let allCategories = await getAllThemeCategories();
  if (!includeHidden) {
    const { hidden, ...rest } = allCategories;
    allCategories = rest;
  }
  return allCategories;
}

export async function getAllThemeCategories(): Promise<ThemeCategories> {
  if (!categories) {
    categories = (await loadJSON(
      "background-scripts/data/theme-categories.json"
    )) as ThemeCategories;
  }
  categories["quickSettings"] = await getQuickSettingsThemes();
  categories["custom"] = await getCustomCategory();
  return categories;
}

export async function getFirstThemeInCategory(
  category: string,
  includeHidden: boolean
): Promise<string> {
  let themeNames = await getThemeCategory(category);
  if (!themeNames) {
    return "error";
  }

  if (!includeHidden) {
    let hiddenThemeKeys = (await getThemeCategory("hidden")) as ThemeCategory;
    themeNames = themeNames.filter(
      (themeKey) => !hiddenThemeKeys.includes(themeKey)
    );
  }

  if (!themeNames[0]) return "error";
  return themeNames[0];
}

async function getQuickSettingsThemes() {
  let data = await getSettingsData();
  return data.appearance.quickSettingsThemes;
}

async function getThemeCategory(
  category: string
): Promise<ThemeCategory | undefined> {
  let categories = await getAllThemeCategories();
  return categories[category];
}

export async function getThemes(
  categorynames: string[] = ["all"],
  includeHidden = false,
  mustMatchAllCategories = false
) {
  let themes = await getAllThemes();
  if (categorynames.includes("all")) return themes;

  const categories = await Promise.all(
    categorynames.map(
      (category) => getThemeCategory(category) as Promise<ThemeCategory>
    )
  );
  // Names of all the themes in the requested categories.
  const allThemeNames = categories.flat();

  let allowedThemeNames: string[];
  if (mustMatchAllCategories) {
    allowedThemeNames = allThemeNames.filter((themeName) =>
      categories.every((cat) => cat.includes(themeName))
    );
  } else {
    allowedThemeNames = allThemeNames;
  }

  if (!includeHidden) {
    let hiddenThemeKeys = (await getThemeCategory("hidden")) as ThemeCategory;
    allowedThemeNames = allowedThemeNames.filter(
      (themeKey) => !hiddenThemeKeys.includes(themeKey)
    );
  }
  const filteredThemes = Object.fromEntries(
    Object.entries(themes).filter(([key]) => allowedThemeNames.includes(key))
  );
  return filteredThemes;
}

export async function getTheme(name: ThemeId): Promise<Theme> {
  let allThemes = await getAllThemes();
  let theme = allThemes[name];
  if (theme != undefined) {
    return theme;
  } else {
    console.error(`Invalid theme requested:"${name}", sent "error" theme`);
    return allThemes["error"] as Theme;
  }
}

export async function getSharedThemeId(
  shareId: ShareId
): Promise<ThemeId | null> {
  const cache = await loadThemeShareCache();
  for (let [theme, themeShareId] of Object.entries(cache)) {
    if (themeShareId === shareId) {
      return theme;
    }
  }
  return null;
}
export async function getSharedTheme(shareId: ShareId): Promise<Theme | null> {
  const id = await getSharedThemeId(shareId);
  if (!id) {
    return null;
  }
  return await getTheme(id);
}

export async function getCustomTheme(id: ThemeId): Promise<Theme | undefined> {
  let themes = await getAllCustomThemes();
  return themes[id];
}

// Read for almost every theme message (getTheme, getThemes, categories), so
// they're kept in memory. Writers below invalidate right after writing.
const customThemesCache = new StorageCache(["customThemes"], async () => {
  const result = await browser.storage.local.get("customThemes");
  return (result.customThemes || {}) as Themes;
});

async function getAllCustomThemes(): Promise<Themes> {
  // A copy, the writers below modify it before saving.
  return structuredClone(await customThemesCache.get());
}

async function getCustomCategory(): Promise<ThemeCategory> {
  const customThemes = await getAllCustomThemes();
  let customCategory = Object.keys(customThemes) as ThemeCategory;
  return customCategory;
}

export async function saveCustomTheme(
  data: Theme,
  id: string | undefined = undefined
) {
  if (id === undefined) id = crypto.randomUUID();

  const customThemes = await getAllCustomThemes();
  customThemes[id] = data;
  await browser.storage.local.set({ customThemes });
  customThemesCache.invalidate();
  return id;
}

export async function importThemeFile(input: unknown) {
  const file = validateThemeFile(input);
  const id = crypto.randomUUID();
  const customThemes = await getAllCustomThemes();

  customThemes[id] = file.theme;

  const update: Record<string, unknown> = { customThemes };

  if (file.background) {
    const images = (await browser.storage.local.get("images")).images || {};

    images[id] = file.background.metaData;
    update["images"] = images;
    update["SMPPImage-" + id] = file.background.imageData;
  }

  await browser.storage.local.set(update);
  customThemesCache.invalidate();
  return id;
}

export async function removeCustomTheme(id: ThemeId) {
  await purgeThemeShareCache(id);
  const customThemes = await getAllCustomThemes();
  delete customThemes[id];
  await removeImage(id);
  await removeImage("compressed-" + id);
  let data = (await getSettingsData()) as any;
  let quickSettingsThemes = data.appearance.quickSettingsThemes.filter(
    (name: string) => {
      return name != id;
    }
  );
  setByPath(data, "appearance.quickSettingsThemes", quickSettingsThemes);
  await setSettingsData(data);
  await browser.storage.local.set({ customThemes });
  customThemesCache.invalidate();
}

export async function installTheme(shareId: ShareId) {
  const resp = await fetch("https://theme.smpp.be/" + shareId, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
  });
  const json = await resp.json();

  const theme: Theme = {
    displayName: json.name,
    cssProperties: json.css,
  };
  let id = await saveCustomTheme(theme);
  await updateThemeShareCache(id, shareId);

  const settingsData = (await getSettingsData()) as any;
  settingsData.appearance.theme = id;
  await setSettingsData(settingsData);

  if (json.img_url) {
    const resp = await fetch(json.img_url);

    let filename = "ImportedFile.webp";
    if (json.img_filename && json.img_filename.trim() != "") {
      filename = json.img_filename.trim();
    }

    const base64 = await getBase64FromResponse(resp);
    if (base64 === null) {
      throw new Error(
        "Failed to fetch img_url returned by the server while trying to create base64."
      );
    }

    const image: SMPPImage = {
      metaData: {
        type: "file",
        link: filename,
      },
      imageData: base64,
    };
    await setImage(id, image);
  }

  return;
}

async function fetchAsUnit8Array(url: string): Promise<Uint8Array | Error> {
  try {
    const resp = await fetch(url);
    return new Uint8Array(await resp.arrayBuffer());
  } catch (e) {
    return e as Error;
  }
}

export function shareUrlFromShareId(id: ShareId): string {
  return "https://theme.smpp.be/" + id;
}

type ThemeShareCache = { [themeId: ThemeId]: ShareId };

export async function loadThemeShareCache(): Promise<ThemeShareCache> {
  const cache = await browser.storage.local.get("themeShareCache");
  if (!cache.themeShareCache) {
    return {};
  }
  return cache.themeShareCache;
}

export async function purgeThemeShareCache(themeId: ThemeId) {
  const data = await loadThemeShareCache();
  delete data[themeId];
  await browser.storage.local.set({ themeShareCache: data });
}

export async function getCachedShareId(
  themeId: ThemeId
): Promise<ShareId | undefined> {
  const data = await loadThemeShareCache();
  return data[themeId];
}

export async function updateThemeShareCache(
  themeId: ThemeId,
  shareId: ShareId
) {
  const data = await loadThemeShareCache();
  data[themeId] = shareId;
  await browser.storage.local.set({ themeShareCache: data });
}

export async function shareTheme(id: ThemeId): Promise<string | Error> {
  const cachedShareId = await getCachedShareId(id);
  if (cachedShareId) {
    return shareUrlFromShareId(cachedShareId);
  }

  let theme = (await getTheme(id)) as Theme;
  let image = (await getImage(id)) as SMPPImage;

  let hash = null;
  let imageData = null;
  if (image.imageData != "") {
    const data = await fetchAsUnit8Array(image.imageData);
    if (data instanceof Error) {
      throw new Error(
        "Failed to get image data while trying to sharing theme: " +
          data.message
      );
    }
    imageData = data;
    hash = fnv1aHash(imageData);
  }

  const apiTheme = {
    name: theme.displayName,
    css: theme.cssProperties,
    img_upload_chksum: hash,
    img_filename: image.metaData.link,
  };

  const resp = await fetch("https://theme.smpp.be", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(apiTheme),
  });
  if (!resp.ok) {
    return new Error(await resp.text());
  }
  const themeInfo: ApiThemeInfo = await resp.json();

  if (themeInfo.needs_img && hash && imageData) {
    const resp = await fetch(
      "https://theme.smpp.be/" + themeInfo.id + "/image",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + themeInfo.edit_key,
        },
        body: imageData.buffer as ArrayBuffer,
      }
    );
    if (!resp.ok) {
      return new Error(await resp.text());
    }
  }

  await updateThemeShareCache(id, themeInfo.id);

  return shareUrlFromShareId(themeInfo.id);
}
