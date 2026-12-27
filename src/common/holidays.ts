import {
  holidayCandleIcon,
  holidayCrownIcon,
  holidayEggIcon,
  holidayFireworkIcon,
  holidayFlagIcon,
  holidayFlameIcon,
  holidayFlowerIcon,
  holidayGiftIcon,
  holidayHeartIcon,
  holidayMitreIcon,
  holidayPumpkinIcon,
  holidayStarIcon,
  holidayTreeIcon,
  holidayWorkIcon,
} from "../fixes-utils/svgs.js";

type Tone = "red" | "orange" | "yellow" | "green" | "blue";

export type Holiday = {
  name: string;
  icon: string;
  tone: Tone;
};

const holiday = (name: string, icon: string, tone: Tone): Holiday => ({
  name,
  icon,
  tone,
});

const FIXED: Record<string, Holiday> = {
  "1-1": holiday("Nieuwjaar", holidayFireworkIcon, "yellow"),
  "1-6": holiday("Driekoningen", holidayCrownIcon, "yellow"),
  "2-14": holiday("Valentijn", holidayHeartIcon, "red"),
  "5-1": holiday("Dag van de Arbeid", holidayWorkIcon, "red"),
  "7-11": holiday(
    "Feest van de Vlaamse Gemeenschap",
    holidayFlagIcon,
    "yellow"
  ),
  "7-21": holiday("Nationale feestdag", holidayFireworkIcon, "red"),
  "8-15": holiday("O.L.V.-Hemelvaart", holidayStarIcon, "blue"),
  "10-31": holiday("Halloween", holidayPumpkinIcon, "orange"),
  "11-1": holiday("Allerheiligen", holidayCandleIcon, "orange"),
  "11-11": holiday("Wapenstilstand", holidayFlowerIcon, "red"),
  "12-6": holiday("Sinterklaas", holidayMitreIcon, "red"),
  "12-24": holiday("Kerstavond", holidayTreeIcon, "green"),
  "12-25": holiday("Kerstmis", holidayTreeIcon, "green"),
  "12-26": holiday("Tweede kerstdag", holidayTreeIcon, "green"),
  "12-31": holiday("Oudejaar", holidayFireworkIcon, "yellow"),
};

const AROUND_EASTER: [number, Holiday][] = [
  [0, holiday("Pasen", holidayEggIcon, "yellow")],
  [1, holiday("Paasmaandag", holidayEggIcon, "yellow")],
  [39, holiday("O.L.H.-Hemelvaart", holidayStarIcon, "blue")],
  [49, holiday("Pinksteren", holidayFlameIcon, "orange")],
  [50, holiday("Pinkstermaandag", holidayFlameIcon, "orange")],
];

const MOTHERS_DAY = holiday("Moederdag", holidayHeartIcon, "red");
const FATHERS_DAY = holiday("Vaderdag", holidayGiftIcon, "blue");

const cache = new Map<number, Map<string, Holiday>>();

const keyOf = (date: Date) => `${date.getMonth() + 1}-${date.getDate()}`;

function easterSunday(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor((8 * b + 13) / 25);
  const e = (19 * a + b - Math.floor(b / 4) - d + 15) % 30;
  const f = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - e - (c % 4)) % 7;
  const g = Math.floor((a + 11 * e + 22 * f) / 451);
  const days = e + f - 7 * g + 114;
  return new Date(year, Math.floor(days / 31) - 1, (days % 31) + 1);
}

function secondSunday(year: number, month: number) {
  const firstWeekday = new Date(year, month, 1).getDay();
  return new Date(year, month, 8 + ((7 - firstWeekday) % 7));
}

function holidaysIn(year: number) {
  const cached = cache.get(year);
  if (cached) return cached;
  const days = new Map(Object.entries(FIXED));
  const add = (date: Date, entry: Holiday) => {
    const key = keyOf(date);
    const existing = days.get(key);
    days.set(
      key,
      existing
        ? { ...existing, name: `${existing.name} en ${entry.name}` }
        : entry
    );
  };
  const easter = easterSunday(year);
  for (const [offset, entry] of AROUND_EASTER) {
    add(new Date(year, easter.getMonth(), easter.getDate() + offset), entry);
  }
  add(secondSunday(year, 4), MOTHERS_DAY);
  add(secondSunday(year, 5), FATHERS_DAY);
  cache.set(year, days);
  return days;
}

export function getHoliday(date: Date): Holiday | null {
  return holidaysIn(date.getFullYear()).get(keyOf(date)) ?? null;
}

export function markHoliday(cell: HTMLElement, date: Date): Holiday | null {
  const found = getHoliday(date);
  if (!found) return null;
  cell.classList.add("smpp-holiday");
  cell.dataset["tone"] = found.tone;
  cell.title = found.name;
  const icon = document.createElement("span");
  icon.className = "smpp-holiday-icon";
  icon.innerHTML = found.icon;
  cell.appendChild(icon);
  return found;
}
