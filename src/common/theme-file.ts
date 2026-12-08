import { colord, extend } from "colord";
import lchPlugin from "colord/plugins/lch";
import type { Theme } from "../main-features/appearance/themes.js";
import type { SMPPImage } from "../main-features/modules/images.js";
extend([lchPlugin]);

export const MAX_THEME_FILE_SIZE = 20 * 1024 * 1024;

export type ThemeFile = {
  format: "smpp-theme";
  version: 1;
  theme: Theme;
  background: SMPPImage | null;
};

// dit is voor moest er toch nog iets fout gaan met de themes van te oude versies krijgen die gwn de basics kleuren
const defaultColors: Record<string, string> = {
  "--color-accent": "#4a9eff",
  "--color-text": "#e0e0e0",
  "--color-base00": "#1a1a1a",
  "--color-base01": "#2a2a2a",
  "--color-base02": "#3a3a3a",
  "--color-base03": "#5a5a5a",
};

function isValidColor(value: unknown): value is string {
  return (
    typeof value === "string" && value.length <= 100 && colord(value).isValid()
  );
}

// dus omdat veel mensen custom themes nog hebben gemaakt op de vorige versies van smpp heb ik hier een blok tegevoegd dat nu ook die theme formats compatibel maken met te downloaden
function repairThemeColors(
  colors: Record<string, unknown>,
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const key of Object.keys(defaultColors)) {
    const color = colors[key];
    result[key] = isValidColor(color) ? color : defaultColors[key]!;
  }

  const text = colord(result["--color-text"]!);
  const base00 = colord(result["--color-base00"]!);

  const derived: Record<string, string> = {
    "--color-splashtext": text.toHex(),
    "--darken-background": base00.alpha(0.3).toHex(),
    "--color-homepage-sidebars-bg": base00.alpha(0.1).toHex(),
  };
  for (const key of Object.keys(derived)) {
    const color = colors[key];
    result[key] = isValidColor(color) ? color : derived[key]!;
  }

  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateThemeFile(value: unknown): ThemeFile {
  if (
    !isRecord(value) ||
    value["format"] !== "smpp-theme" ||
    value["version"] !== 1
  ) {
    throw new Error("Bestand of versie wordt niet ondersteund.");
  }

  const theme = value["theme"];
  if (
    !isRecord(theme) ||
    typeof theme["displayName"] !== "string" ||
    !theme["displayName"].trim() ||
    theme["displayName"].length > 200 ||
    !isRecord(theme["cssProperties"])
  ) {
    throw new Error("Invalid theme name or colors.");
  }

  const cssProperties = repairThemeColors(theme["cssProperties"]);

  let background: SMPPImage | null = null;
  if (value["background"] != null) {
    const image = value["background"];

    if (
      !isRecord(image) ||
      typeof image["imageData"] !== "string" ||
      image["imageData"].length > MAX_THEME_FILE_SIZE ||
      !/^data:image\/(png|jpeg|webp|gif|avif|bmp|x-icon);base64,[A-Za-z0-9+/]+={0,2}$/.test(
        image["imageData"]
      )
    ) {
      throw new Error("De achtergrond moet een ingesloten afbeelding zijn.");
    }

    background = {
      metaData: { type: "file", link: "Imported background" },
      imageData: image["imageData"],
    };
  }

  return {
    format: "smpp-theme",
    version: 1,
    theme: { displayName: theme["displayName"].trim(), cssProperties },
    background,
  };
}

