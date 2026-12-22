// Smartschool's planner colors. An element's color is "<name>-<shade>", e.g.
// "aqua-200". Smartschool paints it with its c-<name>-combo--<shade> class:
// the background and text below (copied from its stylesheet, see
// styles/smpp/root.css). "base" is the 500 shade, the color itself.
//
// With the "Planner colors follow theme" setting (appearance.themedPlannerColors)
// SMPP mixes the base color with the theme instead; see core/planner-colors.css.

type Combo = [background: string, text: string];
type Swatch = { base: string } & Partial<Record<number, Combo>>;

const PALETTE: Record<string, Swatch> = {
  aqua: {
    base: "#00b4e2",
    100: ["#e6f9fe", "#003a4b"],
    200: ["#aceafb", "#003a4b"],
    300: ["#73d9f5", "#003a4b"],
    500: ["#00b4e2", "#ffffff"],
    600: ["#0097bf", "#ffffff"],
    700: ["#00799a", "#ffffff"],
  },
  beach: {
    base: "#f7e594",
    100: ["#fffdf3", "#332514"],
    200: ["#fff8da", "#332514"],
    300: ["#fdf2c1", "#332514"],
    500: ["#f7e594", "#332514"],
    600: ["#ccb46d", "#332514"],
    700: ["#99824a", "#ffffff"],
  },
  black: {
    base: "#262626",
    100: ["#e9e9e9", "#141414"],
    200: ["#b9b9b9", "#141414"],
    300: ["#585858", "#ffffff"],
    500: ["#272727", "#ffffff"],
    600: ["#222222", "#ffffff"],
    700: ["#1d1d1d", "#ffffff"],
  },
  blue: {
    base: "#1b96f1",
    100: ["#e6f5ff", "#022e4d"],
    200: ["#b0deff", "#022e4d"],
    300: ["#7cc6fd", "#022e4d"],
    500: ["#1b96f1", "#ffffff"],
    600: ["#127ccb", "#ffffff"],
    700: ["#0b63a4", "#ffffff"],
  },
  brown: {
    base: "#b26714",
    100: ["#f9f0e6", "#3a1f01"],
    200: ["#eaceaf", "#3a1f01"],
    300: ["#d9ac79", "#3a1f01"],
    500: ["#b26714", "#ffffff"],
    600: ["#96550d", "#ffffff"],
    700: ["#794308", "#ffffff"],
  },
  candy: {
    base: "#ec42bc",
    100: ["#ffeaf9", "#4c0f3b"],
    200: ["#fdbdeb", "#4c0f3b"],
    300: ["#f992dc", "#000000"],
    500: ["#ec42bc", "#ffffff"],
    600: ["#c6339d", "#ffffff"],
    700: ["#9f257d", "#ffffff"],
  },
  dolphin: {
    base: "#8c92ac",
    100: ["#f3f4f7", "#292b35"],
    200: ["#d9dbe5", "#292b35"],
    300: ["#bfc3d2", "#292b35"],
    500: ["#8c92ac", "#ffffff"],
    600: ["#73788f", "#ffffff"],
    700: ["#5a5e71", "#ffffff"],
  },
  dynamite: {
    base: "#d9340a",
    100: ["#fdeae6", "#470c00"],
    200: ["#f8baac", "#470c00"],
    300: ["#f08c73", "#000000"],
    500: ["#d9340a", "#ffffff"],
    600: ["#b72804", "#ffffff"],
    700: ["#941e00", "#ffffff"],
  },
  emerald: {
    base: "#009b77",
    100: ["#e6f7f2", "#003326"],
    200: ["#ace2d5", "#003326"],
    300: ["#73ccb7", "#003326"],
    500: ["#009b77", "#ffffff"],
    600: ["#008364", "#ffffff"],
    700: ["#006a50", "#ffffff"],
  },
  grass: {
    base: "#b2eb31",
    100: ["#f8ffe9", "#384c09"],
    200: ["#e8fdb8", "#384c09"],
    300: ["#d7f989", "#384c09"],
    500: ["#b2eb31", "#384c09"],
    600: ["#94c625", "#384c09"],
    700: ["#94c625", "#ffffff"],
  },
  green: {
    base: "#3bd63d",
    100: ["#eafcea", "#0d450e"],
    200: ["#bcf6bc", "#0d450e"],
    300: ["#8fed90", "#0d450e"],
    500: ["#3bd63d", "#000000"],
    600: ["#2eb42f", "#000000"],
    700: ["#219023", "#ffffff"],
  },
  hazelnut: {
    base: "#d5a372",
    100: ["#fcf6f0", "#43311f"],
    200: ["#f4e1cf", "#43311f"],
    300: ["#ebccaf", "#43311f"],
    500: ["#d5a372", "#ffffff"],
    600: ["#b2875c", "#ffffff"],
    700: ["#8e6a47", "#ffffff"],
  },
  heaven: {
    base: "#b1c9e8",
    100: ["#f7fafd", "#333c47"],
    200: ["#e4edf9", "#333c47"],
    300: ["#d3e1f4", "#333c47"],
    500: ["#b1c9e8", "#333c47 !important"],
    600: ["#91a6c1", "#333c47"],
    700: ["#718299", "#ffffff"],
  },
  jazz: {
    base: "#7b50e6",
    100: ["#f1ecfe", "#23144a"],
    200: ["#d3c3fb", "#23144a"],
    300: ["#b59bf5", "#000000"],
    500: ["#7b50e6", "#ffffff"],
    600: ["#643fc1", "#ffffff"],
    700: ["#4e2f9a", "#ffffff"],
  },
  jeans: {
    base: "#327bf6",
    100: ["#e9f1ff", "#09234d"],
    200: ["#b8d3ff", "#09234d"],
    300: ["#89b5ff", "#09234d"],
    500: ["#327bf6", "#ffffff"],
    600: ["#2564cf", "#ffffff"],
    700: ["#1a4ea6", "#ffffff"],
  },
  kiwi: {
    base: "#d9e031",
    100: ["#fdfee9", "#464909"],
    200: ["#f7f9b8", "#464909"],
    300: ["#eff389", "#464909"],
    500: ["#d9e031", "#464909"],
    600: ["#b6bc25", "#464909"],
    700: ["#b6bc25", "#ffffff"],
  },
  lavender: {
    base: "#d956e0",
    100: ["#fcedfd", "#451647"],
    200: ["#f6c5f8", "#451647"],
    300: ["#ee9ef2", "#451647"],
    500: ["#d956e0", "#ffffff"],
    600: ["#b644bc", "#ffffff"],
    700: ["#913396", "#ffffff"],
  },
  lemon: {
    base: "#fff36d",
    100: ["#ffffdf", "#4d4d0b"],
    200: ["#fffec0", "#4d4d0b"],
    300: ["#fffca3", "#4d4d0b"],
    500: ["#fff36d", "#4d4d0b"],
    600: ["#d2d24b", "#000000"],
    700: ["#a6a62f", "#ffffff"],
  },
  mint: {
    base: "#58e09e",
    100: ["#edfdf5", "#164730"],
    200: ["#c5f8e0", "#164730"],
    300: ["#9ff2ca", "#164730"],
    500: ["#58e09e", "#164730"],
    600: ["#46bc82", "#000000"],
    700: ["#359667", "#ffffff"],
  },
  moss: {
    base: "#9c9c53",
    100: ["#f6f6ed", "#313117"],
    200: ["#e1e1c5", "#313117"],
    300: ["#cbcb9e", "#313117"],
    500: ["#9c9c53", "#ffffff"],
    600: ["#828243", "#ffffff"],
    700: ["#4d4d25", "#ffffff"],
  },
  night: {
    base: "#8186bd",
    100: ["#f2f2f9", "#25273b"],
    200: ["#d5d7eb", "#25273b"],
    300: ["#b8bbdc", "#25273b"],
    500: ["#8186bd", "#ffffff"],
    600: ["#696e9d", "#ffffff"],
    700: ["#52567d", "#ffffff"],
  },
  ocean: {
    base: "#68cbcf",
    100: ["#effbfb", "#1c4041"],
    200: ["#cbf0f2", "#1c4041"],
    300: ["#a9e5e7", "#1c4041"],
    500: ["#68cbcf", "#1c4041"],
    600: ["#54a9ad", "#1c4041"],
    700: ["#40878a", "#ffffff"],
  },
  olive: {
    base: "#2b8114",
    100: ["#e9f4e6", "#0b2a03"],
    200: ["#b9d9b0", "#0b2a03"],
    300: ["#89bd7b", "#0b2a03"],
    500: ["#2b8114", "#ffffff"],
    600: ["#226d0e", "#ffffff"],
    700: ["#1a570a", "#ffffff"],
  },
  orange: {
    base: "#ff7112",
    100: ["#fff0e6", "#4d2100"],
    200: ["#ffcca3", "#4d2100"],
    300: ["#ffaf70", "#4d2100"],
    500: ["#ff7112", "#ffffff"],
    600: ["#d25c0a", "#ffffff"],
    700: ["#a64804", "#ffffff"],
  },
  pink: {
    base: "#ff2e97",
    100: ["#ffe8f5", "#4d082d"],
    200: ["#ffb6dd", "#4d082d"],
    300: ["#ff86c6", "#000000"],
    500: ["#ff2e97", "#ffffff"],
    600: ["#d2227d", "#ffffff"],
    700: ["#a61762", "#ffffff"],
  },
  purple: {
    base: "#9559cd",
    100: ["#f4edfb", "#2d1741"],
    200: ["#ddc6f2", "#2d1741"],
    300: ["#c5a1e7", "#2d1741"],
    500: ["#9559cd", "#ffffff"],
    600: ["#7b47ac", "#ffffff"],
    700: ["#613689", "#ffffff"],
  },
  sage: {
    base: "#9caf88",
    100: ["#f5f7f3", "#2f3628"],
    200: ["#dfe6d7", "#2f3628"],
    300: ["#c9d4bd", "#2f3628"],
    500: ["#9caf88", "#ffffff"],
    600: ["#81916f", "#ffffff"],
    700: ["#657357", "#ffffff"],
  },
  red: {
    base: "#ff0000",
    100: ["#ffe6e6", "#4d0000"],
    200: ["#ffacac", "#4d0000"],
    300: ["#ff7373", "#000000"],
    500: ["#ff0000", "#ffffff"],
    600: ["#d20000", "#ffffff"],
    700: ["#a60000", "#ffffff"],
  },
  salmon: {
    base: "#ff8674",
    100: ["#fff2f0", "#4d251f"],
    200: ["#ffd5ce", "#4d251f"],
    300: ["#ffbaaf", "#000000"],
    500: ["#ff8674", "#ffffff"],
    600: ["#d26c5d", "#ffffff"],
    700: ["#a65447", "#ffffff"],
  },
  silver: {
    base: "#ccc",
    100: ["#f8f8f8", "#444444"],
    200: ["#f4f4f4", "#444444"],
    300: ["#ececec", "#444444"],
    500: ["#dddddd", "#000000"],
    600: ["#c9c9c9", "#000000"],
    700: ["#b7b7b7", "#000000"],
  },
  steel: {
    base: "#91a0af",
    100: ["#f4f6f7", "#343f49"],
    200: ["#dbe0e6", "#343f49"],
    300: ["#c2cbd4", "#000000"],
    500: ["#91a0af", "#ffffff"],
    600: ["#798c9e", "#ffffff"],
    700: ["#677a8d", "#ffffff"],
  },
  tangerine: {
    base: "#ff9301",
    100: ["#fff5e6", "#4d2d00"],
    200: ["#ffddac", "#4d2d00"],
    300: ["#ffc573", "#4d2d00"],
    500: ["#ff9301", "#ffffff"],
    600: ["#d27a00", "#ffffff"],
    700: ["#a66100", "#ffffff"],
  },
  violet: {
    base: "#6046ff",
    100: ["#eeebff", "#190f4d"],
    200: ["#c8beff", "#190f4d"],
    300: ["#a494ff", "#000000"],
    500: ["#6046ff", "#ffffff"],
    600: ["#4d36d2", "#ffffff"],
    700: ["#3a28a6", "#ffffff"],
  },
  watermelon: {
    base: "#ff174c",
    100: ["#ffe6ec", "#4d0013"],
    200: ["#ffaec2", "#4d0013"],
    300: ["#ff7999", "#000000"],
    500: ["#ff174c", "#ffffff"],
    600: ["#d20e3c", "#ffffff"],
    700: ["#a6072d", "#ffffff"],
  },
  yellow: {
    base: "#ffd531",
    100: ["#fffce8", "#4d4409"],
    200: ["#fff4b7", "#4d4409"],
    300: ["#ffeb88", "#4d4409"],
    500: ["#ffd531", "#4d4409"],
    600: ["#d2b224", "#4d4409"],
    700: ["#a68e19", "#ffffff"],
  },
};

/**
 * How much of the color goes into the theme's surface, per shade, when the
 * colors follow the theme: a lighter shade stays lighter. Same steps as
 * .bp-tint-<shade> in smpp/planner-colors.css.
 */
export const THEMED_SHADE_MIX: Record<number, number> = {
  100: 16,
  200: 30,
  300: 44,
  400: 53,
  500: 62,
  600: 74,
  700: 86,
};

export type PlannerColor = {
  /** The color itself (500 shade), used for accents and the themed mix. */
  base: string;
  /** Percentage of the color in the themed mix, from its shade. */
  shadeMix: number;
  /** Smartschool's own background and text for this color. */
  background: string;
  text: string;
};

/** Resolves a planner color like "aqua-200"; null when it is unknown. */
export function plannerColor(
  color: string | null | undefined
): PlannerColor | null {
  if (!color) return null;
  const [name = "", shadeText = "200"] = color.split("-");
  const swatch = PALETTE[name];
  if (!swatch) return null;
  const shade = Number(shadeText);
  const combo = swatch[shade] ?? swatch[200] ?? swatch[100];
  if (!combo) return null;
  return {
    base: swatch.base,
    shadeMix: THEMED_SHADE_MIX[shade] ?? 30,
    background: combo[0],
    text: combo[1],
  };
}

/** Sets the --planner-* custom properties that the planner styles read. */
export function setPlannerColorVars(
  element: HTMLElement,
  color: string | null | undefined
) {
  const value = plannerColor(color);
  if (!value) return;
  element.style.setProperty("--planner-color", value.base);
  element.style.setProperty("--planner-original-bg", value.background);
  element.style.setProperty("--planner-original-text", value.text);
  element.style.setProperty("--planner-shade-mix", `${value.shadeMix}%`);
}

export const THEMED_PLANNER_COLORS_CLASS = "smpp-themed-planner-colors";

/** Turns the themed planner colors on or off for the whole page. */
export function applyThemedPlannerColors(enabled: boolean) {
  document.documentElement.classList.toggle(
    THEMED_PLANNER_COLORS_CLASS,
    enabled
  );
}
