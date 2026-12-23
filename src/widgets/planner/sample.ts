// Fixed sample data for widget previews (the widget tray and command bar).
// Times are relative to today so previews never look stale. No real names.

import { type PlannedElement } from "../../common/planner-api.js";

function at(day: Date, hours: number, minutes: number): string {
  const date = new Date(day);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function lesson(
  id: string,
  day: Date,
  from: [number, number],
  to: [number, number],
  course: string,
  room: string,
  color: string,
  topic?: string
): PlannedElement {
  return {
    id,
    plannedElementType: "planned-lessons",
    ...(topic ? { name: topic } : {}),
    color,
    period: {
      dateTimeFrom: at(day, ...from),
      dateTimeTo: at(day, ...to),
    },
    courses: [{ name: course }],
    locations: [{ title: room }],
  };
}

/** A morning of lessons on `day`. */
export function samplePlannerDay(day: Date): PlannedElement[] {
  return [
    lesson("s1", day, [8, 25], [9, 15], "Wiskunde", "B12", "aqua-200"),
    lesson(
      "s2",
      day,
      [9, 15],
      [10, 5],
      "Nederlands",
      "A04",
      "lavender-200",
      "Leesverslag bespreken"
    ),
    lesson("s3", day, [10, 20], [11, 10], "Geschiedenis", "C21", "lemon-200"),
    lesson("s4", day, [11, 10], [12, 0], "Fysica", "Labo 2", "grass-200"),
  ];
}

/** Assignments and tests in the coming days. */
export function sampleAssignments(today: Date): PlannedElement[] {
  const inDays = (days: number, hours: number, minutes: number) => {
    const day = new Date(today);
    day.setDate(day.getDate() + days);
    return at(day, hours, minutes);
  };
  const assignment = (
    id: string,
    days: number,
    time: [number, number],
    name: string,
    course: string,
    abbreviation: string,
    color: string
  ): PlannedElement => ({
    id,
    plannedElementType: "planned-assignments",
    name,
    color,
    period: {
      dateTimeFrom: inDays(days, ...time),
      dateTimeTo: inDays(days, ...time),
      deadline: true,
    },
    courses: [{ name: course }],
    assignmentType: { abbreviation, name: abbreviation },
  });
  return [
    assignment(
      "a1",
      1,
      [8, 25],
      "Oefeningen goniometrie",
      "Wiskunde",
      "TA",
      "aqua-200"
    ),
    assignment(
      "a2",
      1,
      [10, 20],
      "Toets hoofdstuk 4",
      "Geschiedenis",
      "TO",
      "lemon-200"
    ),
    assignment(
      "a3",
      3,
      [9, 15],
      "Leesverslag",
      "Nederlands",
      "TA",
      "lavender-200"
    ),
    assignment("a4", 6, [13, 5], "Labo-verslag", "Fysica", "TA", "grass-200"),
  ];
}
