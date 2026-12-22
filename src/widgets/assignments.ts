// @ts-nocheck
import { WidgetBase, registerWidget } from "./widgets.js";
import { getUserId, getSchoolName } from "../fixes-utils/utils.js";
import {
  DEBUG,
  sendDebug,
  getCurrentDate,
  getFutureDate,
} from "../common/utils.js";
import { assignmentsSvg } from "../fixes-utils/svgs.js";
import { setPlannerColorVars } from "../common/planner-colors.js";

const checkmarkSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`;

// i'm a true ✨ Vibe Coder ✨ - Jdev
// code for assignments list 📂
// THANK YOU LDEVVVV 🫂🫂🫂

class TakenWidget extends WidgetBase {
  override defaultSettings() {
    return {
      maxAssignments: 5,
      showCountdown: false,
      monochrome: false,
    };
  }
  override onSettingsChange() {
    this.element.appendChild(this.createContent());
  }
  override createContent() {
    const foresight = 28; // dagen in de toekomst dat het zoekt voor taken
    let userId = getUserId();

    if (DEBUG) {
      sendDebug("[AS]", "Debug mode enabled ✅");
      sendDebug("[AS]", "User ID:", userId);
      sendDebug("[AS]", "Current URL:", window.location.href);
      sendDebug("[AS]", "Today's Date:", getCurrentDate());
      sendDebug("[AS]", "Next Date:", getFutureDate(foresight));
    }
    this.clearContent();
    async function fetchPlannerData() {
      try {
        const schoolName = getSchoolName();
        if (!schoolName) {
          throw new Error("School name could not be determined.");
        }

        const url = `https://${schoolName}.smartschool.be/planner/api/v1/planned-elements/user/${userId}?from=${getCurrentDate()}&to=${getFutureDate(
          foresight,
        )}&types=planned-assignments,planned-to-dos`;
        sendDebug("[AS]", "Fetching planner data from:", url);
        const response = await fetch(url);

        if (!response.ok) {
          throw new Error(
            `planner data kan niet opgehaald worden (Status: ${response.status})`,
          );
        }
        const data = await response.json();
        sendDebug("[AS]", "Planner data:", data);
        return data;
      } catch (error) {
        console.error("Fetch error:", error);
        return null;
      }
    }

    let initTaskList = () => {
      const TasksContainer = document.createElement("div");
      const TitleScreenDiv = document.createElement("div");
      const TitleScreenText = document.createElement("h2");
      TitleScreenText.innerText = "Assignments";
      TitleScreenText.classList.add("assignments-title");
      TitleScreenDiv.append(TitleScreenText);
      TasksContainer.append(TitleScreenDiv);

      if (!userId) {
        return sendDebug("[AS]", "User ID not found.");
      }

      fetchPlannerData().then(async (data) => {
        if (!data) {
          TasksContainer.innerHTML = "Er is iets ernstig misgegaan :(";
          return console.error("No planner data, Did something go wrong?");
        } else if (DEBUG) {
          sendDebug("[AS]", "Planner data fetched successfully.");
        }
        // finished ones only disappear on reload, so the user can still undo a check
        data = data.filter((element) => element.resolvedStatus !== "resolved");
        if (!Array.isArray(data) || data.length === 0) {
          let noDataContainer = document.createElement("div");
          noDataContainer.classList.add("blue-ghost-96");
          let noDataContainerTextContainer = document.createElement("div");
          noDataContainerTextContainer.classList.add("no-data-text");
          noDataContainerTextContainer.innerText = `Er zijn geen opdrachten gepland in de komende ${foresight} dagen.`;
          noDataContainerTextContainer.style.textAlign = "center";
          noDataContainerTextContainer.style.padding = "1rem";
          noDataContainerTextContainer.style.fontSize = "1rem";
          noDataContainerTextContainer.style.fontWeight = "semibold";
          TasksContainer.appendChild(noDataContainer);
          TasksContainer.appendChild(noDataContainerTextContainer);
        }
        // sort based on day
        data.sort(
          (a, b) =>
            new Date(a.period.dateTimeFrom) - new Date(b.period.dateTimeFrom),
        );
        let lastDate = "";
        if (data.length > this.settings.maxAssignments) {
          data = data.slice(0, this.settings.maxAssignments);
        }
        const today = new Date();
        data.forEach((element) => {
          const taskDate = new Date(element.period.dateTimeFrom);
          const tomorrow = new Date(today);
          tomorrow.setDate(today.getDate() + 1);
          const dayAfterTomorrow = new Date(today);
          dayAfterTomorrow.setDate(today.getDate() + 2);

          let dateText = taskDate.toLocaleDateString("nl-NL", {
            weekday: "long",
            month: "long",
            day: "numeric",
          });

          // With the countdown on, the header shows the date and the
          // countdown next to it; otherwise "Vandaag", "Morgen", ...
          if (this.settings.showCountdown) {
            // keep the date
          } else if (taskDate.toDateString() === today.toDateString()) {
            dateText = "Vandaag";
          } else if (taskDate.toDateString() === tomorrow.toDateString()) {
            dateText = "Morgen";
          } else if (
            taskDate.toDateString() === dayAfterTomorrow.toDateString()
          ) {
            dateText = "Overmorgen";
          }

          if (dateText !== lastDate) {
            const dateHeader = document.createElement("h3");
            dateHeader.classList.add("date-header-assignments");
            const dateLabel = document.createElement("span");
            dateLabel.textContent = dateText;
            dateHeader.appendChild(dateLabel);
            if (this.settings.showCountdown) {
              const countdown = getCountdown(taskDate);
              const countdownSpan = document.createElement("span");
              countdownSpan.textContent = countdown.text;
              countdownSpan.classList.add("assignment-countdown");
              if (!this.settings.monochrome) {
                countdownSpan.dataset.urgency = countdown.urgency;
              }
              dateHeader.appendChild(countdownSpan);
            }
            TasksContainer.appendChild(dateHeader);
            lastDate = dateText;
          }

          const rowDiv = document.createElement("div");
          rowDiv.classList.add(
            "listview__row",
            "todo__row",
            "assignment__item",
          );
          rowDiv.setAttribute("data-id", element.id);

          const abbreviationDiv = document.createElement("div");
          abbreviationDiv.classList.add("listview__cell", "abvr__div");

          const wrapperDiv = document.createElement("div");
          wrapperDiv.classList.add(
            "todo-column__abbreviation-cell__wrapper",
            "wrapperdiv",
          );
          if (this.settings.monochrome) {
            wrapperDiv.classList.add("wrapperdiv--monochrome");
          } else {
            wrapperDiv.classList.add(
              `c-${element.color.split("-")[0]}-combo--${
                element.color.split("-")[1]
              }`, // LET HIM COOK
            );
            // Lets the themed planner colors setting restyle it.
            setPlannerColorVars(wrapperDiv, element.color);
          }

          // make the litle icon cubes
          sendDebug(
            "[AS]",
            "Creating icon for assignment:",
            element,
            element.icon,
          );
          if (element.plannedElementType === "planned-to-dos") {
            // dont try to understand, i dont either
            fetchIconSvg(
              `https://${getSchoolName()}.smartschool.be/smsc/svg/${
                element.icon
              }/${element.icon}_16x16.svg`,
            ).then((svgText) => {
              const iconSvg = document.createElementNS(
                "http://www.w3.org/2000/svg",
                "svg",
              );
              iconSvg.setAttribute("width", "16px");
              iconSvg.setAttribute("height", "16px");
              iconSvg.innerHTML = svgText;
              wrapperDiv.appendChild(iconSvg);
            });
          } else {
            const abbreviationSpan = document.createElement("span");
            abbreviationSpan.classList.add(
              "todo-column__abbreviation-cell__wrapper__abbreviation",
            );
            abbreviationSpan.textContent =
              element.assignmentType.abbreviation || "?";
            wrapperDiv.appendChild(abbreviationSpan);
          }

          abbreviationDiv.appendChild(wrapperDiv);
          const detailsDiv = document.createElement("div");
          detailsDiv.classList.add("listview__cell");

          const titleSpan = document.createElement("span");
          titleSpan.textContent = element.name;
          titleSpan.classList.add("task-description", "task-title");

          // Like Smartschool's to-do list: "10:20 • WISKUNDE • N3 • TEACHER",
          // and a to-do of your own just its time range.
          const formatTime = (date) =>
            new Date(date).toLocaleTimeString("nl-NL", {
              hour: "2-digit",
              minute: "2-digit",
            });
          const isTodo = element.plannedElementType === "planned-to-dos";
          const time = isTodo
            ? `${formatTime(element.period.dateTimeFrom)}-${formatTime(
                element.period.dateTimeTo,
              )}`
            : formatTime(element.period.dateTimeFrom);
          const metadataParts = [time];
          if (!isTodo) {
            metadataParts.push(
              element.courses?.[0]?.name,
              ...(element.locations || []).map(
                (location) => location?.title || location?.name,
              ),
              ...(element.organisers?.users || []).map(
                (user) => user?.name?.startingWithFirstName,
              ),
            );
          }
          const metadataSpan = document.createElement("span");
          metadataSpan.textContent = metadataParts.filter(Boolean).join(" • "); // durf dit nog eens aan te passen en ik ga je pesten op het internet
          metadataSpan.classList.add("task-description", "task-metadata");

          detailsDiv.append(titleSpan, metadataSpan);

          const checkButton = document.createElement("button");
          checkButton.type = "button";
          checkButton.classList.add("assignment__check");
          checkButton.innerHTML = checkmarkSvg;

          let resolved = false;
          let busy = false;
          const renderResolved = () => {
            rowDiv.classList.toggle("assignment__item--done", resolved);
            const label = resolved
              ? "Markeer als niet afgewerkt"
              : "Markeer als afgewerkt";
            checkButton.title = label;
            checkButton.setAttribute("aria-label", label);
            checkButton.setAttribute("aria-pressed", String(resolved));
          };
          renderResolved();

          checkButton.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (busy) return;
            busy = true;
            // optimistic: flip now, flip back if Smartschool refuses
            resolved = !resolved;
            renderResolved();
            if (!(await setResolved(element, resolved))) {
              resolved = !resolved;
              renderResolved();
            }
            busy = false;
          });

          rowDiv.append(abbreviationDiv, detailsDiv, checkButton);

          const plannerUrl = getPlannerUrl(element);
          rowDiv.title = "Openen in planner";
          rowDiv.addEventListener("click", (e) => {
            if (e.ctrlKey || e.metaKey) {
              window.open(plannerUrl, "_blank");
            } else {
              window.location.href = plannerUrl;
            }
          });
          rowDiv.addEventListener("auxclick", (e) => {
            if (e.button === 1) window.open(plannerUrl, "_blank");
          });

          TasksContainer.append(rowDiv);
        });

        return sendDebug("[AS]", "UI updated successfully.");
      });
      return TasksContainer;
    };
    return initTaskList();
  }
  override async createPreview() {
    const previewElement = document.createElement("div");

    const previewElementTitle = document.createElement("div");
    previewElementTitle.classList.add("assignments-preview-title");
    previewElementTitle.innerText = "Assignments";

    const previewElementIcon = document.createElement("div");
    previewElementIcon.classList.add("assignments-icon-160-container");
    previewElementIcon.style.marginBottom = "1rem";
    previewElementIcon.innerHTML = assignmentsSvg;

    previewElement.appendChild(previewElementTitle);
    previewElement.appendChild(previewElementIcon);

    return previewElement;
  }
  clearContent() {
    this.element.innerHTML = "";
  }
}

function getCountdown(date: Date) {
  const today = new Date();

  const startToday = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const target = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());

  const days = Math.round((target - startToday) / 86400000);

  if (days < 0) return { text: "Verlopen", urgency: "urgent" };
  if (days === 0) return { text: "Vandaag", urgency: "urgent" };
  if (days === 1) return { text: "Morgen", urgency: "soon" };
  if (days === 2) return { text: "Overmorgen", urgency: "upcoming" };
  if (days <= 3) return { text: `Nog ${days} dagen`, urgency: "upcoming" };

  return { text: `Nog ${days} dagen`, urgency: "normal" };
}

function toDateKey(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

// Opens the element in Smartschool's own planner, e.g.
// Many to-dos share an icon: fetch each one once per page.
const iconSvgCache = new Map();
function fetchIconSvg(url) {
  let svg = iconSvgCache.get(url);
  if (!svg) {
    svg = fetch(url).then((response) => response.text());
    svg.catch(() => iconSvgCache.delete(url));
    iconSvgCache.set(url, svg);
  }
  return svg;
}

// /planner/main/user/<userId>/<date>/planned-assignments/<platformId>/<id>
function getPlannerUrl(element) {
  const schoolName = getSchoolName();
  const userId = getUserId();
  const date = toDateKey(new Date(element.period.dateTimeFrom));
  return `https://${schoolName}.smartschool.be/planner/main/user/${userId}/${date}/${element.plannedElementType}/${element.platformId}/${element.id}`;
}

// Same endpoints Smartschool's planner uses for its "Ik heb deze opdracht afgewerkt." checkbox
async function setResolved(element, resolved: boolean) {
  const schoolName = getSchoolName();
  if (!schoolName) {
    console.error("SMPP: Could not retrieve school name.");
    return false;
  }
  const action = resolved ? "resolve" : "unresolve";
  const url = `https://${schoolName}.smartschool.be/planner/api/v1/${element.plannedElementType}/${element.platformId}/${element.id}/${action}`;

  try {
    const response = await fetch(url, { method: "POST" });
    if (!response.ok) {
      throw new Error(
        `${action} failed for ${element.id}: ${response.status} ${response.statusText}`,
      );
    }
    sendDebug("[AS]", `Assignment ${element.id} ${action}d.`);
    return true;
  } catch (error) {
    console.error("SMPP:", error);
    return false;
  }
}
registerWidget(new TakenWidget()); // so easy
