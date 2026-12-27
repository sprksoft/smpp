// @ts-nocheck
import { widgetCalendarIcon } from "../fixes-utils/svgs.js";
import { markHoliday } from "../common/holidays.js";
import { chevronLeftSvg } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";

class CalendarWidget extends WidgetBase {
  override get displayName() {
    return "Kalender";
  }

  override get category() {
    return "school" as const;
  }

  override get description() {
    return "Een maandkalender met vandaag en de feestdagen aangeduid.";
  }

  override get keywords() {
    return [
      "datum",
      "maand",
      "feestdag",
      "calendar",
      "date",
      "month",
      "holiday",
    ];
  }

  override get icon() {
    return widgetCalendarIcon;
  }

  override get previewFit() {
    return "contain" as const;
  }

  defaultSettings() {
    return { hideHolidays: false };
  }

  async onSettingsChange() {
    this.replaceContent(this.generateCalendar());
  }

  private currentDate = new Date();

  // Renders the month of `date`. The preview passes interactive = false.
  private generateCalendar(date = this.currentDate, interactive = true) {
    const showHolidays = !interactive || !this.settings.hideHolidays;
    const year = date.getFullYear();
    const month = date.getMonth();
    const monthName = new Intl.DateTimeFormat("nl-BE", {
      month: "long",
    }).format(date);

    const firstDay = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const container = document.createElement("div");
    container.className = "calendar-widget";

    const header = document.createElement("div");
    header.className = "calendar-header";

    const prevBtn = document.createElement("button");
    prevBtn.className = "calendar-prev";
    prevBtn.innerHTML = chevronLeftSvg;
    if (interactive)
      prevBtn.addEventListener("click", () => {
        this.currentDate.setMonth(this.currentDate.getMonth() - 1);
        this.replaceContent(this.generateCalendar());
      });

    const title = document.createElement("h3");
    title.textContent = `${monthName} ${year}`;

    const nextBtn = document.createElement("button");
    nextBtn.className = "calendar-next";
    nextBtn.innerHTML = chevronLeftSvg;
    if (interactive)
      nextBtn.addEventListener("click", () => {
        this.currentDate.setMonth(this.currentDate.getMonth() + 1);
        this.replaceContent(this.generateCalendar());
      });

    header.appendChild(prevBtn);
    header.appendChild(title);
    header.appendChild(nextBtn);

    const weekdays = document.createElement("div");
    weekdays.className = "calendar-weekdays";
    ["ma", "di", "wo", "do", "vr", "za", "zo"].forEach((day) => {
      const dayEl = document.createElement("div");
      dayEl.className = "calendar-weekday";
      dayEl.textContent = day;
      weekdays.appendChild(dayEl);
    });

    const days = document.createElement("div");
    days.className = "calendar-days";

    // Empty cells before first day
    for (let i = 0; i < firstDay; i++) {
      const empty = document.createElement("div");
      empty.className = "calendar-day empty";
      days.appendChild(empty);
    }

    // Days
    const today = new Date();
    for (let day = 1; day <= daysInMonth; day++) {
      const dayEl = document.createElement("div");
      const isToday =
        day === today.getDate() &&
        month === today.getMonth() &&
        year === today.getFullYear();

      dayEl.className = isToday ? "calendar-day today" : "calendar-day";
      dayEl.textContent = String(day);
      if (showHolidays) markHoliday(dayEl, new Date(year, month, day));
      days.appendChild(dayEl);
    }

    container.appendChild(header);
    container.appendChild(weekdays);
    container.appendChild(days);

    return container;
  }

  async createContent() {
    return this.generateCalendar();
  }

  createPreview() {
    return this.generateCalendar(new Date(), false);
  }
}

registerWidget(new CalendarWidget());
