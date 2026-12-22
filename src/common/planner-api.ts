// Shared access to the planner API.
//
// Everything is loaded per week (Monday to Sunday): one request is barely
// slower than a single day (~270ms vs ~150ms) and makes moving between days
// instant. Weeks are kept in memory, and the current week is also kept in
// localStorage so the start page can draw the planner before any request.

export type PlannerUser = {
  name?: { startingWithFirstName?: string };
};

export type PlannedElement = {
  id: string;
  platformId?: number;
  plannedElementType: string;
  name?: string;
  color?: string;
  period: {
    dateTimeFrom: string;
    dateTimeTo: string;
    wholeDay?: boolean;
    deadline?: boolean;
  };
  courses?: { name?: string }[];
  organisers?: { users?: PlannerUser[] };
  locations?: { title?: string; name?: string }[];
  assignmentType?: { abbreviation?: string; name?: string };
  resolvedStatus?: string;
};

// Data younger than this is used without asking the server again.
const FRESH_MS = 5 * 60_000;
const STORAGE_KEY = "smpp-planner-cache-v1";
const STORED_WEEKS = 3;

type WeekEntry = {
  time: number;
  data: Promise<PlannedElement[]>;
  // Set once `data` resolves, so cached weeks can be read synchronously.
  value?: PlannedElement[];
};

const weeks = new Map<string, WeekEntry>();

export function dateKey(date: Date): string {
  return (
    date.getFullYear() +
    "-" +
    String(date.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(date.getDate()).padStart(2, "0")
  );
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function startOfWeek(date: Date): Date {
  const day = (date.getDay() + 6) % 7; // monday = 0
  return addDays(date, -day);
}

function weekCacheKey(host: string, user: string, monday: Date) {
  return `${host}|${user}|${dateKey(monday)}`;
}

// Keeps only the fields SMPP uses, so the stored copy stays small.
function slim(element: PlannedElement): PlannedElement {
  const slimmed: PlannedElement = {
    id: element.id,
    plannedElementType: element.plannedElementType,
    period: {
      dateTimeFrom: element.period.dateTimeFrom,
      dateTimeTo: element.period.dateTimeTo,
      wholeDay: Boolean(element.period.wholeDay),
      deadline: Boolean(element.period.deadline),
    },
  };
  if (element.platformId !== undefined) slimmed.platformId = element.platformId;
  if (element.name) slimmed.name = element.name;
  if (element.color) slimmed.color = element.color;
  if (element.courses)
    slimmed.courses = element.courses.map((course) => ({
      name: course?.name ?? "",
    }));
  if (element.organisers?.users)
    slimmed.organisers = {
      users: element.organisers.users.map((user) => ({
        name: {
          startingWithFirstName: user?.name?.startingWithFirstName ?? "",
        },
      })),
    };
  if (element.locations)
    slimmed.locations = element.locations.map((location) => ({
      title: location?.title || location?.name || "",
    }));
  if (element.assignmentType)
    slimmed.assignmentType = {
      abbreviation: element.assignmentType.abbreviation ?? "",
      name: element.assignmentType.name ?? "",
    };
  if (element.resolvedStatus) slimmed.resolvedStatus = element.resolvedStatus;
  return slimmed;
}

function isPlannedElement(value: unknown): value is PlannedElement {
  if (!value || typeof value !== "object") return false;
  const element = value as Partial<PlannedElement>;
  return (
    typeof element.id === "string" &&
    typeof element.plannedElementType === "string" &&
    typeof element.period?.dateTimeFrom === "string" &&
    typeof element.period?.dateTimeTo === "string" &&
    !Number.isNaN(Date.parse(element.period.dateTimeFrom)) &&
    !Number.isNaN(Date.parse(element.period.dateTimeTo))
  );
}

type StoredWeeks = Record<string, { time: number; data: PlannedElement[] }>;

function readStorage(): StoredWeeks {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "{}"
    );
    return parsed && typeof parsed === "object" ? (parsed as StoredWeeks) : {};
  } catch {
    return {};
  }
}

function writeStorage(key: string, data: PlannedElement[]) {
  try {
    const stored = readStorage();
    stored[key] = { time: Date.now(), data };
    const keys = Object.keys(stored)
      .sort((a, b) => (stored[b]?.time ?? 0) - (stored[a]?.time ?? 0))
      .slice(0, STORED_WEEKS);
    const trimmed: StoredWeeks = {};
    for (const k of keys) {
      const week = stored[k];
      if (week) trimmed[k] = week;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Storage full or blocked: the memory cache still works.
  }
}

async function requestRange(
  host: string,
  user: string,
  from: string,
  to: string
): Promise<PlannedElement[]> {
  const url = `https://${host}/planner/api/v1/planned-elements/user/${encodeURIComponent(user)}?from=${from}&to=${to}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Planner request failed (${response.status})`);
  }
  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error("Unexpected planner response");
  return json.filter(isPlannedElement).map(slim);
}

function loadWeek(
  host: string,
  user: string,
  monday: Date,
  force = false
): WeekEntry {
  const key = weekCacheKey(host, user, monday);
  const cached = weeks.get(key);
  if (cached && !force) {
    if (Date.now() - cached.time < FRESH_MS || !cached.value) return cached;
  }

  const entry: WeekEntry = {
    time: Date.now(),
    data: requestRange(
      host,
      user,
      dateKey(monday),
      dateKey(addDays(monday, 6))
    ),
  };
  // Keep showing the old copy while the new one loads.
  if (cached?.value) entry.value = cached.value;
  weeks.set(key, entry);

  entry.data.then(
    (data) => {
      entry.value = data;
      if (dateKey(startOfWeek(new Date())) === dateKey(monday)) {
        writeStorage(key, data);
      }
    },
    () => {
      // Don't keep a failed request around (but keep an older copy).
      if (weeks.get(key) !== entry) return;
      if (cached?.value) weeks.set(key, cached);
      else weeks.delete(key);
    }
  );
  return entry;
}

function restoreFromStorage(host: string, user: string, monday: Date) {
  const key = weekCacheKey(host, user, monday);
  if (weeks.has(key)) return;
  const stored = readStorage()[key];
  if (!stored || !Array.isArray(stored.data)) return;
  const data = stored.data.filter(isPlannedElement);
  // time 0: shown right away, but always refreshed.
  weeks.set(key, { time: 0, data: Promise.resolve(data), value: data });
}

/** The elements of `date`'s week if they are already loaded, else null. */
export function peekPlannerWeek(
  host: string,
  user: string,
  date: Date
): PlannedElement[] | null {
  const monday = startOfWeek(date);
  restoreFromStorage(host, user, monday);
  return weeks.get(weekCacheKey(host, user, monday))?.value ?? null;
}

/** True when the cached copy of `date`'s week should be refreshed. */
export function isPlannerWeekStale(host: string, user: string, date: Date) {
  const entry = weeks.get(weekCacheKey(host, user, startOfWeek(date)));
  return !entry || Date.now() - entry.time >= FRESH_MS;
}

/** Loads (or reuses) all elements of the week that contains `date`. */
export function getPlannerWeek(
  host: string,
  user: string,
  date: Date,
  force = false
): Promise<PlannedElement[]> {
  const monday = startOfWeek(date);
  restoreFromStorage(host, user, monday);
  return loadWeek(host, user, monday, force).data;
}

/** Loads the weeks around `date` in the background. */
export function prefetchPlannerWeeks(host: string, user: string, date: Date) {
  const run = () => {
    for (const offset of [7, -7]) {
      getPlannerWeek(host, user, addDays(date, offset)).catch(() => {});
    }
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 3000 });
  } else {
    setTimeout(run, 1000);
  }
}

/** The elements that take place on (part of) `day`. */
export function elementsOnDay(
  elements: PlannedElement[],
  day: Date
): PlannedElement[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(day, 1).getTime();
  const key = dateKey(day);
  const seen = new Set<string>();
  return elements.filter((element) => {
    if (seen.has(element.id)) return false;
    const from = new Date(element.period.dateTimeFrom);
    const to = new Date(element.period.dateTimeTo);
    let onDay: boolean;
    if (element.period.wholeDay) {
      // Whole day elements end at some time on their last day.
      onDay = dateKey(from) <= key && key <= dateKey(to);
    } else if (from.getTime() === to.getTime()) {
      onDay = from.getTime() >= dayStart && from.getTime() < dayEnd;
    } else {
      onDay = from.getTime() < dayEnd && to.getTime() > dayStart;
    }
    if (onDay) seen.add(element.id);
    return onDay;
  });
}

/** Loads the elements of one day (through the week cache). */
export async function getPlannerDay(
  host: string,
  user: string,
  date: Date
): Promise<PlannedElement[]> {
  return elementsOnDay(await getPlannerWeek(host, user, date), date);
}

/** Smartschool's own planner page for an element. */
export function plannerElementUrl(
  host: string,
  user: string,
  element: PlannedElement
): string {
  const date = dateKey(new Date(element.period.dateTimeFrom));
  const base = `https://${host}/planner/main/user/${user}/${date}`;
  if (element.platformId === undefined) return base;
  return `${base}/${element.plannedElementType}/${element.platformId}/${element.id}`;
}
