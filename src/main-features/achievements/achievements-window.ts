import { browser } from "../../common/utils.js";
import { achievementLockIcon } from "../../fixes-utils/svgs.js";
import { Dialog } from "../modules/windows.js";
import { achievementIcons, createAchievementIcon } from "./icons.js";
import { achievements, type UnlockedAchievements } from "./registry.js";

function createTile(
  achievement: (typeof achievements)[number],
  unlockedAt: number | undefined
) {
  const unlocked = unlockedAt !== undefined;
  const tile = document.createElement("li");
  tile.classList.add("smpp-achievement");
  tile.classList.toggle("is-unlocked", unlocked);
  if (unlocked) {
    const date = new Date(unlockedAt).toLocaleDateString("nl-BE", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    tile.title = `Behaald op ${date}`;
  }

  const title = document.createElement("div");
  title.classList.add("smpp-achievement-title");
  title.textContent = achievement.title;
  const description = document.createElement("div");
  description.classList.add("smpp-achievement-description");
  description.textContent = unlocked ? achievement.description : "???";

  const icon = unlocked
    ? achievementIcons[achievement.id]
    : achievementLockIcon;
  tile.append(createAchievementIcon(icon), title, description);
  return tile;
}

class AchievementsWindow extends Dialog {
  private count = document.createElement("span");
  private list = document.createElement("ul");

  constructor() {
    super("achievements-window");
  }

  override async renderContent() {
    const content = document.createElement("div");
    const header = document.createElement("div");
    header.classList.add("smpp-achievements-header");
    const title = document.createElement("h2");
    title.textContent = "Achievements";
    this.count.classList.add("smpp-achievements-count");
    header.append(title, this.count);
    this.list.classList.add("smpp-achievements-list");
    content.append(header, this.list);
    return content;
  }

  async refresh() {
    const unlocked = (await browser.runtime.sendMessage({
      action: "getAchievements",
    })) as UnlockedAchievements;
    const unlockedCount = achievements.filter(
      ({ id }) => unlocked[id] !== undefined
    ).length;
    this.count.textContent = `${unlockedCount}/${achievements.length}`;
    this.list.replaceChildren(
      ...achievements.map((achievement) =>
        createTile(achievement, unlocked[achievement.id])
      )
    );
  }
}

let creation: Promise<AchievementsWindow> | null = null;

async function createAchievementsWindow() {
  const achievementsWindow = new AchievementsWindow();
  await achievementsWindow.create();
  return achievementsWindow;
}

export async function openAchievementsWindow() {
  creation ??= createAchievementsWindow();
  const achievementsWindow = await creation;
  await achievementsWindow.refresh();
  achievementsWindow.show();
}
