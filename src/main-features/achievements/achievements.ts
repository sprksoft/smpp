import { browser } from "../../common/utils.js";
import { Toast } from "../../fixes-utils/utils.js";
import { liteMode } from "../main.js";
import { showAchievementToast } from "./achievement-toast.js";
import { type AchievementId } from "./registry.js";

const handledIds = new Set<AchievementId>();

export async function unlockAchievement(id: AchievementId): Promise<void> {
  if (liteMode || handledIds.has(id)) return;
  handledIds.add(id);
  try {
    const response = await browser.runtime.sendMessage({
      action: "unlockAchievement",
      id,
    });
    if (response?.error) throw new Error(response.error);
    if (response?.unlocked) showAchievementToast(id);
  } catch (error) {
    handledIds.delete(id);
    console.error("Could not unlock achievement:", error);
  }
}

export async function resetAchievements(): Promise<void> {
  const response = await browser.runtime.sendMessage({
    action: "resetAchievements",
  });
  if (!response?.success) {
    await new Toast("Achievements resetten is mislukt", "error").render();
    return;
  }
  handledIds.clear();
  await new Toast("Achievements gereset", "success").render();
}
