import { type AchievementId } from "./registry.js";

export const achievementIcons: Record<AchievementId, string> = {};

export function createAchievementIcon(icon: string): HTMLDivElement {
  const element = document.createElement("div");
  element.classList.add("smpp-achievement-icon");
  element.innerHTML = icon;
  return element;
}
