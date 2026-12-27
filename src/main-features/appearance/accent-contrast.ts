import { colord, extend } from "colord";
import a11yPlugin from "colord/plugins/a11y";
import lchPlugin from "colord/plugins/lch";

extend([a11yPlugin, lchPlugin]);

const READABLE = 3;
const FALLBACKS = ["#0f0f0f", "#ffffff"];

export function readableOnAccent(accent: string, base00: string): string {
  const background = colord(accent.trim());
  if (!background.isValid()) return base00;
  const contrast = (color: string) => {
    const parsed = colord(color.trim());
    return parsed.isValid() ? background.contrast(parsed.alpha(1)) : 0;
  };
  if (contrast(base00) >= READABLE) return base00;
  return FALLBACKS.reduce((best, color) =>
    contrast(color) > contrast(best) ? color : best
  );
}

export function refreshOnAccentColor() {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  root.style.setProperty(
    "--color-on-accent",
    readableOnAccent(
      style.getPropertyValue("--color-accent"),
      style.getPropertyValue("--color-base00")
    )
  );
}
