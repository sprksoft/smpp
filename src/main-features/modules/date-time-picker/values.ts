const MONTHS = [
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
];

const pad = (value: number) => String(value).padStart(2, "0");

export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

export function addMonths(date: Date, amount: number) {
  const first = new Date(date.getFullYear(), date.getMonth() + amount, 1);
  const lastDay = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0
  ).getDate();
  first.setDate(Math.min(date.getDate(), lastDay));
  return first;
}

export function toDateValue(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toTimeValue(hours: number, minutes: number) {
  return `${pad(hours)}:${pad(minutes)}`;
}

function makeDate(year: number, month: number, day: number): Date | null {
  if (year < 1900 || year > 2999) return null;
  const date = new Date(year, month - 1, day);
  const matches = date.getMonth() === month - 1 && date.getDate() === day;
  return matches ? date : null;
}

export function fromDateValue(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return makeDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function fromTimeValue(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

export function formatDateValue(value: string) {
  const date = fromDateValue(value);
  if (!date) return "";
  const month = (MONTHS[date.getMonth()] ?? "").slice(0, 3);
  const short = month === "maa" ? "mrt" : month;
  return `${date.getDate()} ${short} ${date.getFullYear()}`;
}

function monthFromName(name: string) {
  if (name === "mrt") return 3;
  if (name.length < 3) return 0;
  return MONTHS.findIndex((month) => month.startsWith(name)) + 1;
}

export function parseDateText(text: string, now = new Date()): string | null {
  const input = text.trim().toLowerCase();
  const today = startOfDay(now);
  const relative = ["vandaag", "morgen", "overmorgen"].indexOf(input);
  if (relative !== -1) return toDateValue(addDays(today, relative));
  if (fromDateValue(input)) return input;

  const match = input.match(
    /^(\d{1,2})[\s/.-]+(\d{1,2}|[a-z]+)\.?(?:[\s/.-]+(\d{4}|\d{2}))?$/
  );
  if (!match?.[1] || !match[2]) return null;
  const day = Number(match[1]);
  const month = /^\d/.test(match[2])
    ? Number(match[2])
    : monthFromName(match[2]);
  if (match[3]) {
    const year = Number(match[3]) + (match[3].length === 2 ? 2000 : 0);
    const date = makeDate(year, month, day);
    return date && toDateValue(date);
  }
  const thisYear = makeDate(today.getFullYear(), month, day);
  if (thisYear && thisYear >= today) return toDateValue(thisYear);
  const nextYear = makeDate(today.getFullYear() + 1, month, day);
  return nextYear && toDateValue(nextYear);
}

export function parseTimeText(text: string): string | null {
  const input = text.trim().toLowerCase();
  const match =
    input.match(/^(\d{1,2})(?:\s*(?::|\.|uur|u|h)\s*(\d{2})?)?$/) ??
    input.match(/^(\d{1,2})(\d{2})$/);
  if (!match) return null;
  const value = toTimeValue(Number(match[1]), Number(match[2] ?? 0));
  return fromTimeValue(value) ? value : null;
}
