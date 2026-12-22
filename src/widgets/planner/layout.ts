// Turns the planned elements of one day into a layout for the planner widget.
// Pure: no DOM, so it can be tested on its own.
//
// What it does with the kinds of data Smartschool returns:
// - Whole day elements (holidays, exam periods, ...) become banners.
// - Long timed elements that cover other elements (an exam period from 08:30
//   to 16:15, a teambuilding day) also become banners, plus a rail next to the
//   timeline, instead of squeezing every lesson into a narrow column.
// - Duplicate lessons (same course, same time) are merged into one card.
// - Assignments are deadlines placed on a lesson: they become badges on that
//   lesson. Deadlines without a matching lesson get their own small card.
// - Elements that overlap by a few minutes (12:50-13:40 and 13:35-14:40) are
//   shown one under the other instead of side by side.
// - Long empty stretches (school ends 16:15, meeting at 19:30) are collapsed.
// All geometry is computed in minutes, including the minimum height of a card,
// so cards never overlap.

import { type PlannedElement, startOfDay } from "../../common/planner-api.js";

export const PX_PER_MINUTE = 1.35;
// The smallest card still fits one line of text.
export const MIN_CARD_PX = 24;
export const GAP_PX = 26;
// Empty stretches longer than this are collapsed.
const COLLAPSE_GAP_MINUTES = 75;
// Elements this long that cover other elements become banners.
const SPAN_MINUTES = 150;
// Elements this long are always banners (a 07:00 - 23:00 task).
const ALWAYS_BANNER_MINUTES = 360;
// Overlaps of at most this many minutes are cut off.
const TRIM_OVERLAP_MINUTES = 10;

const MIN_CARD_MINUTES = MIN_CARD_PX / PX_PER_MINUTE;

export type EntryKind =
  | "lesson"
  | "placeholder"
  | "activity"
  | "meeting"
  | "todo"
  | "deadline"
  | "free"
  | "other";

export type Entry = {
  key: string;
  kind: EntryKind;
  elements: PlannedElement[];
  primary: PlannedElement;
  title: string;
  topics: string[];
  teachers: string[];
  rooms: string[];
  color: string | null;
  from: Date;
  to: Date;
  startMinute: number;
  endMinute: number;
  deadlines: PlannedElement[];
};

export type Banner = {
  entry: Entry;
  // Whole day elements spanning more days, and long timed elements.
  span: "day" | "days" | "time";
};

export type Card = {
  entry: Entry;
  top: number;
  height: number;
  column: number;
  columnSpan: number;
  columns: number;
};

export type Rail = {
  entry: Entry;
  top: number;
  height: number;
  index: number;
};

export type Gap = {
  top: number;
  fromMinute: number;
  toMinute: number;
};

export type DayLayout = {
  banners: Banner[];
  cards: Card[];
  rails: Rail[];
  gaps: Gap[];
  height: number;
  startMinute: number;
  endMinute: number;
  /** y position of a minute of the day, or null if outside the timeline. */
  minuteToY: (minute: number) => number | null;
};

const KIND_BY_TYPE: Record<string, EntryKind> = {
  "planned-lessons": "lesson",
  "planned-placeholders": "placeholder",
  "planned-school-activities": "activity",
  "planned-meetings": "meeting",
  "planned-to-dos": "todo",
  "planned-assignments": "deadline",
  "planned-lesson-free-days": "free",
};

function clean(text: string | undefined | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function courseName(element: PlannedElement): string {
  return clean(element.courses?.[0]?.name);
}

function teachersOf(element: PlannedElement): string[] {
  return unique(
    (element.organisers?.users ?? []).map((user) =>
      clean(user?.name?.startingWithFirstName)
    )
  );
}

function roomsOf(element: PlannedElement): string[] {
  return unique(
    (element.locations ?? []).map((location) =>
      clean(location?.title || location?.name)
    )
  );
}

function minuteOfDay(date: Date, dayStart: number): number {
  return Math.min(Math.max((date.getTime() - dayStart) / 60_000, 0), 24 * 60);
}

function createEntry(elements: PlannedElement[], dayStart: number): Entry {
  const primary = elements[0] as PlannedElement;
  const from = new Date(primary.period.dateTimeFrom);
  const to = new Date(primary.period.dateTimeTo);
  const kind = KIND_BY_TYPE[primary.plannedElementType] ?? "other";
  const course = courseName(primary);
  const names = unique(elements.map((element) => clean(element.name)));

  // Lessons are titled by their course and list their topics; other
  // elements are titled by their own name.
  let title: string;
  let topics: string[];
  if (kind === "deadline") {
    // A deadline without a lesson: what is due matters most.
    title = names[0] || course || "Opdracht";
    topics = names.slice(1);
  } else if (course && kind !== "activity" && kind !== "meeting") {
    title = course;
    topics = names;
  } else {
    title = names[0] || course || "Zonder titel";
    topics = names.slice(1);
  }

  const startMinute = minuteOfDay(from, dayStart);
  return {
    key: elements.map((element) => element.id).join("+"),
    kind,
    elements,
    primary,
    title,
    topics,
    teachers: unique(elements.flatMap(teachersOf)),
    rooms: unique(elements.flatMap(roomsOf)),
    color: primary.color ?? null,
    from,
    to,
    startMinute,
    endMinute: Math.max(minuteOfDay(to, dayStart), startMinute),
    deadlines: [],
  };
}

function duration(entry: Entry) {
  return entry.endMinute - entry.startMinute;
}

function overlaps(a: Entry, b: Entry) {
  return a.startMinute < b.endMinute && b.startMinute < a.endMinute;
}

// Same course (or name) at the same time, shown as one card.
function mergeKey(element: PlannedElement): string {
  const kind = KIND_BY_TYPE[element.plannedElementType] ?? "other";
  const group = kind === "placeholder" ? "lesson" : kind;
  const what = courseName(element) || clean(element.name);
  return [
    group,
    what,
    element.period.dateTimeFrom,
    element.period.dateTimeTo,
  ].join("|");
}

function sortEntries(entries: Entry[]) {
  return entries.sort(
    (a, b) =>
      a.startMinute - b.startMinute ||
      b.endMinute - a.endMinute ||
      a.title.localeCompare(b.title)
  );
}

// A lesson takes the deadlines that fall in it, preferring the same course,
// then the same teacher. Returns the deadlines that found no lesson.
function attachDeadlines(deadlines: Entry[], timeline: Entry[]): Entry[] {
  const unattached: Entry[] = [];
  for (const deadline of deadlines) {
    const course = courseName(deadline.primary);
    const teachers = deadline.teachers;
    const point = deadline.startMinute;
    const candidates = timeline.filter(
      (entry) =>
        entry.kind !== "deadline" &&
        (overlaps(entry, deadline) ||
          (entry.startMinute <= point && point < entry.endMinute))
    );
    const score = (entry: Entry) => {
      const entryCourse = courseName(entry.primary);
      let s = 0;
      if (course && entryCourse === course) s += 4;
      if (teachers.some((teacher) => entry.teachers.includes(teacher))) s += 2;
      if (entry.startMinute === deadline.startMinute) s += 1;
      return s;
    };
    let best: Entry | null = null;
    let bestScore = 0;
    for (const candidate of candidates) {
      const s = score(candidate);
      if (s > bestScore) {
        best = candidate;
        bestScore = s;
      }
    }
    // A match on time alone is only good enough when there is no doubt.
    if (best && (bestScore >= 2 || candidates.length === 1)) {
      best.deadlines.push(...deadline.elements);
    } else {
      unattached.push(deadline);
    }
  }
  return unattached;
}

// The visual end of an entry, in minutes: at least one line tall.
function visualEnd(entry: Entry, trimmedEnd: Map<Entry, number>): number {
  const end = trimmedEnd.get(entry) ?? entry.endMinute;
  return Math.max(end, entry.startMinute + MIN_CARD_MINUTES);
}

export function layoutDay(elements: PlannedElement[], day: Date): DayLayout {
  const dayStart = startOfDay(day).getTime();

  // 1. Group duplicates and split whole day elements from timed ones.
  const groups = new Map<string, PlannedElement[]>();
  const wholeDay: PlannedElement[] = [];
  const deadlineElements: PlannedElement[] = [];
  for (const element of elements) {
    if (element.period.wholeDay) {
      wholeDay.push(element);
      continue;
    }
    if (element.plannedElementType === "planned-assignments") {
      deadlineElements.push(element);
      continue;
    }
    const key = mergeKey(element);
    const group = groups.get(key);
    if (group) group.push(element);
    else groups.set(key, [element]);
  }

  const banners: Banner[] = wholeDay
    .map((element) => {
      const entry = createEntry([element], dayStart);
      const multiDay =
        new Date(element.period.dateTimeFrom).toDateString() !==
        new Date(element.period.dateTimeTo).toDateString();
      return { entry, span: multiDay ? "days" : "day" } as Banner;
    })
    .sort(
      (a, b) =>
        Number(b.entry.kind === "free") - Number(a.entry.kind === "free") ||
        a.entry.from.getTime() - b.entry.from.getTime() ||
        a.entry.title.localeCompare(b.entry.title)
    );

  let timeline = sortEntries(
    [...groups.values()].map((group) => createEntry(group, dayStart))
  );

  // 2. Long elements that cover others become banners with a rail.
  const spans: Entry[] = [];
  timeline = timeline.filter((entry) => {
    const length = duration(entry);
    const covered = timeline.filter(
      (other) => other !== entry && overlaps(entry, other)
    ).length;
    if (
      length >= ALWAYS_BANNER_MINUTES ||
      (length >= SPAN_MINUTES && covered >= 2)
    ) {
      spans.push(entry);
      return false;
    }
    return true;
  });

  // 3. Deadlines become badges on their lesson.
  const deadlines = deadlineElements.map((element) =>
    createEntry([element], dayStart)
  );
  const looseDeadlines = attachDeadlines(deadlines, timeline);
  for (const deadline of looseDeadlines) {
    deadline.deadlines = deadline.elements;
    if (duration(deadline) >= ALWAYS_BANNER_MINUTES) spans.push(deadline);
    else timeline.push(deadline);
  }
  sortEntries(timeline);

  // Rails only make sense next to a timeline.
  for (const entry of sortEntries(spans)) {
    banners.push({ entry, span: "time" });
  }

  // 4. Cut off small overlaps, so back to back elements stack.
  const trimmedEnd = new Map<Entry, number>();
  for (let i = 0; i < timeline.length; i++) {
    const a = timeline[i] as Entry;
    for (let j = i + 1; j < timeline.length; j++) {
      const b = timeline[j] as Entry;
      if (b.startMinute >= a.endMinute) break;
      const overlap = a.endMinute - b.startMinute;
      if (
        overlap > 0 &&
        overlap <= TRIM_OVERLAP_MINUTES &&
        b.startMinute - a.startMinute >= 2 * TRIM_OVERLAP_MINUTES &&
        b.endMinute > a.endMinute
      ) {
        trimmedEnd.set(
          a,
          Math.min(trimmedEnd.get(a) ?? a.endMinute, b.startMinute)
        );
      }
    }
  }

  // 5. The time axis, with long empty stretches collapsed.
  type Interval = { from: number; to: number };
  const intervals: Interval[] = [];
  for (const entry of timeline) {
    const from = entry.startMinute;
    const to = visualEnd(entry, trimmedEnd);
    const last = intervals[intervals.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else intervals.push({ from, to });
  }

  type Segment = { from: number; to: number; y: number };
  const segments: Segment[] = [];
  const gaps: Gap[] = [];
  let y = 0;
  intervals.forEach((interval, index) => {
    const previous = intervals[index - 1];
    if (previous) {
      const empty = interval.from - previous.to;
      if (empty > COLLAPSE_GAP_MINUTES) {
        gaps.push({ top: y, fromMinute: previous.to, toMinute: interval.from });
        y += GAP_PX;
      } else {
        segments.push({ from: previous.to, to: interval.from, y });
        y += empty * PX_PER_MINUTE;
      }
    }
    segments.push({ from: interval.from, to: interval.to, y });
    y += (interval.to - interval.from) * PX_PER_MINUTE;
  });
  const height = Math.ceil(y);
  const startMinute = intervals[0]?.from ?? 0;
  const endMinute = intervals[intervals.length - 1]?.to ?? 0;

  const minuteToY = (minute: number): number | null => {
    if (!intervals.length || minute < startMinute || minute > endMinute) {
      return null;
    }
    for (const segment of segments) {
      if (minute >= segment.from && minute <= segment.to) {
        return segment.y + (minute - segment.from) * PX_PER_MINUTE;
      }
    }
    for (const gap of gaps) {
      if (minute > gap.fromMinute && minute < gap.toMinute) {
        const progress =
          (minute - gap.fromMinute) / (gap.toMinute - gap.fromMinute);
        return gap.top + progress * GAP_PX;
      }
    }
    return null;
  };
  const clampedY = (minute: number) =>
    minuteToY(Math.min(Math.max(minute, startMinute), endMinute)) ?? 0;

  // 6. Columns: entries that overlap (visually) share the width.
  const cards: Card[] = [];
  let cluster: { card: Card; end: number }[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const columnEnds: number[] = [];
    for (const item of cluster) {
      let column = columnEnds.findIndex(
        (end) => end <= item.card.entry.startMinute
      );
      if (column === -1) column = columnEnds.length;
      columnEnds[column] = item.end;
      item.card.column = column;
    }
    const columns = Math.max(columnEnds.length, 1);
    for (const item of cluster) {
      item.card.columns = columns;
      // Grow to the right while the next columns are free.
      let span = 1;
      for (let c = item.card.column + 1; c < columns; c++) {
        const blocked = cluster.some(
          (other) =>
            other.card.column === c &&
            other.card.entry.startMinute < item.end &&
            item.card.entry.startMinute < other.end
        );
        if (blocked) break;
        span++;
      }
      item.card.columnSpan = span;
      cards.push(item.card);
    }
    cluster = [];
    clusterEnd = -Infinity;
  };
  for (const entry of timeline) {
    const end = visualEnd(entry, trimmedEnd);
    if (entry.startMinute >= clusterEnd) flush();
    const top = clampedY(entry.startMinute);
    cluster.push({
      card: {
        entry,
        top,
        height: Math.max(clampedY(end) - top, MIN_CARD_PX),
        column: 0,
        columnSpan: 1,
        columns: 1,
      },
      end,
    });
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();

  const rails: Rail[] = [];
  if (timeline.length) {
    banners
      .filter((banner) => banner.span === "time")
      .forEach((banner, index) => {
        const top = clampedY(banner.entry.startMinute);
        const bottom = clampedY(banner.entry.endMinute);
        if (bottom - top < 1) return;
        rails.push({ entry: banner.entry, top, height: bottom - top, index });
      });
  }

  return {
    banners,
    cards,
    rails,
    gaps,
    height,
    startMinute,
    endMinute,
    minuteToY,
  };
}
