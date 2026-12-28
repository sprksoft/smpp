export type AchievementId = never;

export type Achievement = {
  id: AchievementId;
  title: string;
  description: string;
};

export const achievements: readonly Achievement[] = [];

export type UnlockedAchievements = Record<string, number>;

export function isAchievementId(id: unknown): id is AchievementId {
  return achievements.some((achievement) => achievement.id === id);
}
