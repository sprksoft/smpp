// The widgets the tray and command bar list, in which order, and searching
// them.

import { liteMode } from "../main-features/main.js";
import {
  type WidgetCatalogEntry,
  type WidgetCategory,
  getWidgetCatalog,
} from "./widgets.js";

export const CATEGORY_ORDER: WidgetCategory[] = [
  "school",
  "travel",
  "everyday",
  "games",
  "smartschool",
];

export const CATEGORY_LABELS: Record<WidgetCategory, string> = {
  school: "School",
  travel: "Onderweg",
  everyday: "Alledaags",
  games: "Games",
  smartschool: "Smartschool",
};

/** Listed widgets in tab order. Lite has no games. */
export function getListedWidgets(): WidgetCatalogEntry[] {
  const entries = getWidgetCatalog().filter(
    (entry) => !(liteMode && entry.template.category === "games")
  );
  const rank = (entry: WidgetCatalogEntry) =>
    CATEGORY_ORDER.indexOf(entry.template.category ?? "everyday");
  // Array.prototype.sort is stable: registration order within a category.
  return entries.sort((a, b) => rank(a) - rank(b));
}

/** Lower case, without accents: "Één" -> "een". */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Every letter of `query` in `text`, in order. Higher when the letters are
// close together and early. 0 when they aren't all there.
function fuzzyScore(text: string, query: string): number {
  let position = -1;
  let gaps = 0;
  for (const char of query) {
    const next = text.indexOf(char, position + 1);
    if (next === -1) return 0;
    if (position !== -1) gaps += next - position - 1;
    position = next;
  }
  // Letters scattered over the whole name aren't a match.
  if (query.length < 3 || gaps > query.length * 2) return 0;
  return Math.max(1, 100 - gaps * 5 - (text.indexOf(query[0] ?? "") || 0));
}

function wordStarts(text: string, query: string): boolean {
  return text.split(/[\s\-()+]+/).some((word) => word.startsWith(query));
}

// How well one search word matches a widget: name prefix, name, keyword,
// description, then a fuzzy match on the name.
function termScore(entry: WidgetCatalogEntry, term: string): number {
  const widget = entry.template;
  const name = normalizeSearchText(widget.displayName);
  // The exact name wins over a longer name with the same start.
  if (name === term) return 1100;
  if (name.startsWith(term)) return 1000;
  if (wordStarts(name, term)) return 900;
  if (name.includes(term)) return 800;

  const keywords = widget.keywords.map(normalizeSearchText).filter(Boolean);
  if (keywords.some((keyword) => keyword === term)) return 700;
  if (keywords.some((keyword) => keyword.startsWith(term))) return 650;
  if (keywords.some((keyword) => keyword.includes(term))) return 550;

  if (normalizeSearchText(widget.description).includes(term)) return 400;

  return fuzzyScore(name, term);
}

/** Matching widgets, best first. Every word of the query has to match. */
export function searchWidgets(
  entries: WidgetCatalogEntry[],
  query: string
): WidgetCatalogEntry[] {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return entries;
  const scored: { entry: WidgetCatalogEntry; score: number }[] = [];
  for (const entry of entries) {
    let score = 0;
    for (const term of terms) {
      const termMatch = termScore(entry, term);
      if (!termMatch) {
        score = 0;
        break;
      }
      score += termMatch;
    }
    if (score > 0) scored.push({ entry, score });
  }
  // Stable: equal scores keep tab order.
  return scored.sort((a, b) => b.score - a.score).map(({ entry }) => entry);
}
