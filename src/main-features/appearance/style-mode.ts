// The background script injects either smpp.css or classic.css (see
// background-scripts/style-registration.ts). Both set --smpp-style-mode on
// <html>, so the stylesheet that is actually loaded decides how this page
// behaves. Switching modes always reloads the page, which keeps every
// cosmetic tweak free of "undo" code.

export type StyleMode = "smpp" | "classic";

const RELOAD_GUARD_KEY = "smpp-style-mode-reload";

let cachedLoadedMode: StyleMode | null | undefined;

export function getLoadedStyleMode(): StyleMode | null {
  if (cachedLoadedMode !== undefined) return cachedLoadedMode;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--smpp-style-mode")
    .trim();
  const mode = value === "smpp" || value === "classic" ? value : null;
  // Only cache a real result, the stylesheet might not be applied yet.
  if (mode) cachedLoadedMode = mode;
  return mode;
}

/**
 * True when this page runs in the "Smartschool look": Smartschool keeps its
 * own styling and SMPP only styles its own features. Cosmetic changes to
 * Smartschool (fonts, icons, login page, backgrounds, ...) must be skipped.
 */
export function isSmartschoolLook(): boolean {
  return getLoadedStyleMode() === "classic";
}

/**
 * Reloads the page when the loaded stylesheet doesn't match the setting.
 * Returns true when a reload was started, callers should stop applying.
 */
export function ensureStyleMode(smartschoolLook: boolean): boolean {
  const wanted: StyleMode = smartschoolLook ? "classic" : "smpp";
  if (getLoadedStyleMode() === wanted) {
    sessionStorage.removeItem(RELOAD_GUARD_KEY);
    return false;
  }

  // Frames follow when the top page reloads.
  if (window !== window.top) return false;

  // Don't loop if the stylesheet couldn't be registered for some reason.
  if (sessionStorage.getItem(RELOAD_GUARD_KEY) === wanted) {
    console.warn(
      `Expected ${wanted}.css but found "${getLoadedStyleMode()}", not reloading again.`
    );
    return false;
  }

  sessionStorage.setItem(RELOAD_GUARD_KEY, wanted);
  location.reload();
  return true;
}
