import { delay } from "../../common/utils.js";
import { animationsEnabled } from "../appearance/height-animation.js";
import { openAchievementsWindow } from "./achievements-window.js";
import { achievementIcons, createAchievementIcon } from "./icons.js";
import { achievements, type AchievementId } from "./registry.js";

const VISIBLE_DURATION = 6000;
const EXIT_DURATION = 300;
const TOP_MARGIN = 12;

let queue: Promise<void> = Promise.resolve();

function createToast(id: AchievementId) {
  const achievement = achievements.find((entry) => entry.id === id)!;
  const toast = document.createElement("div");
  toast.classList.add("smpp-achievement-toast");
  toast.setAttribute("role", "status");

  const icon = createAchievementIcon(achievementIcons[id]);
  icon
    .querySelectorAll("svg *")
    .forEach((shape) => shape.setAttribute("pathLength", "1"));

  const text = document.createElement("div");
  text.classList.add("smpp-achievement-toast-text");
  const title = document.createElement("div");
  title.classList.add("smpp-achievement-toast-title");
  title.textContent = achievement.title;
  const subtitle = document.createElement("div");
  subtitle.classList.add("smpp-achievement-toast-subtitle");
  subtitle.textContent = "Achievement behaald";
  text.append(title, subtitle);

  const card = document.createElement("div");
  card.classList.add("smpp-achievement-toast-card");
  card.append(icon, text);
  toast.appendChild(card);

  const navBottom =
    document.querySelector("nav.topnav")?.getBoundingClientRect().bottom ?? 0;
  toast.style.top = `${Math.max(0, navBottom) + TOP_MARGIN}px`;
  return toast;
}

async function displayToast(id: AchievementId) {
  const toast = createToast(id);
  const clicked = new Promise<void>((resolve) => {
    toast.addEventListener(
      "click",
      () => {
        void openAchievementsWindow();
        resolve();
      },
      { once: true }
    );
  });
  document.body.appendChild(toast);
  await Promise.race([delay(VISIBLE_DURATION), clicked]);
  if (animationsEnabled()) {
    toast.classList.add("being-removed");
    await delay(EXIT_DURATION);
  }
  toast.remove();
}

export function showAchievementToast(id: AchievementId) {
  queue = queue
    .then(() => displayToast(id))
    .catch((error) => console.error("Could not show achievement:", error));
}
