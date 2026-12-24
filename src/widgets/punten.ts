import { widgetResultsIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import { getSchoolName } from "../fixes-utils/utils.js";
import { DEBUG, sendDebug } from "../common/utils.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";

interface EvaluationCourse {
  name?: string | undefined;
}

interface Evaluation {
  graphic?: { value?: number | string | undefined } | null;
  courses?: EvaluationCourse[];
}

interface VakTotaal {
  name: string;
  total: number;
  count: number;
}

const VOLDOENDE_GRENS = 50;
const KRAP_GRENS = 60;
const GOED_GRENS = 70;

const nummer = new Intl.NumberFormat("nl-BE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatProcent(waarde: number) {
  return `${nummer.format(waarde)}%`;
}

function korteVakNaam(naam: string) {
  const zonderCode = naam
    .replace(/^\s*[A-Z0-9]{2,}[A-Za-z0-9._]*\s*[-–:|]\s+/, "")
    .replace(/^\s*\[[^\]]+\]\s*/, "")
    .replace(/^\s*\([^)]+\)\s*/, "")
    .trim();
  return zonderCode || naam;
}

// The evaluations call returns every result of the year, so keep a trimmed
// copy for a few minutes instead of fetching it on every page load.
const EVALUATIES_CACHE_KEY = "smpp-punten-evaluaties";
const EVALUATIES_CACHE_TTL_MS = 5 * 60_000;

function readCachedEvaluaties(schoolName: string): Evaluation[] | null {
  try {
    const raw = sessionStorage.getItem(EVALUATIES_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (
      cached?.school !== schoolName ||
      Date.now() - cached.time > EVALUATIES_CACHE_TTL_MS ||
      !Array.isArray(cached.evaluaties)
    ) {
      return null;
    }
    return cached.evaluaties;
  } catch {
    return null;
  }
}

function writeCachedEvaluaties(schoolName: string, evaluaties: Evaluation[]) {
  // Only what berekenGemiddeldes needs.
  const trimmed: Evaluation[] = evaluaties.map((evaluatie) => ({
    graphic: { value: evaluatie?.graphic?.value },
    courses: [{ name: evaluatie?.courses?.[0]?.name }],
  }));
  try {
    sessionStorage.setItem(
      EVALUATIES_CACHE_KEY,
      JSON.stringify({
        school: schoolName,
        time: Date.now(),
        evaluaties: trimmed,
      })
    );
  } catch {
    // Storage full or blocked: just fetch again next time.
  }
}

class PuntenWidget extends WidgetBase {
  override get displayName() {
    return "Punten";
  }

  override get category() {
    return "school" as const;
  }

  override get description() {
    return "Je gemiddelde en je resultaten per vak.";
  }

  override get keywords() {
    return [
      "resultaten",
      "cijfers",
      "rapport",
      "gemiddelde",
      "grades",
      "results",
      "scores",
    ];
  }

  override get icon() {
    return widgetResultsIcon;
  }

  body: HTMLElement | null = null;

  override defaultSettings() {
    return {
      monochrome: false,
    };
  }

  override async onSettingsChange() {
    if (this.body) {
      this.loadPunten(this.body);
    }
  }

  async fetchEvaluaties(): Promise<Evaluation[]> {
    const schoolName = getSchoolName();
    if (!schoolName) {
      throw new Error("Schoolnaam kon niet bepaald worden.");
    }
    const cached = readCachedEvaluaties(schoolName);
    if (cached) return cached;

    const url = `https://${schoolName}.smartschool.be/results/api/v1/evaluations/?itemsOnPage=1000`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (DEBUG) sendDebug("[PT]", "Evaluations fetched:", data);
    const evaluaties = Array.isArray(data) ? data : [];
    writeCachedEvaluaties(schoolName, evaluaties);
    return evaluaties;
  }

  berekenGemiddeldes(evaluaties: Evaluation[]) {
    const perVak = new Map<string, VakTotaal>();
    let totaal = 0;
    let aantal = 0;

    for (const evaluatie of evaluaties) {
      const raw = evaluatie?.graphic?.value;
      const waarde = typeof raw === "string" ? parseFloat(raw) : raw;
      if (typeof waarde !== "number" || Number.isNaN(waarde)) continue;

      const vakNaam = evaluatie.courses?.[0]?.name || "Onbekend vak";
      const vak = perVak.get(vakNaam) || { name: vakNaam, total: 0, count: 0 };
      vak.total += waarde;
      vak.count += 1;
      perVak.set(vakNaam, vak);

      totaal += waarde;
      aantal += 1;
    }

    const vakken = Array.from(perVak.values())
      .map((vak) => ({
        name: vak.name,
        average: vak.total / vak.count,
        count: vak.count,
      }))
      .sort((a, b) =>
        korteVakNaam(a.name).localeCompare(korteVakNaam(b.name), "nl-BE", {
          sensitivity: "base",
        })
      );

    const overallAverage = aantal > 0 ? totaal / aantal : null;

    return { vakken, overallAverage, aantal };
  }

  niveauVoorWaarde(waarde: number) {
    if (waarde < VOLDOENDE_GRENS) return "tekort";
    if (waarde < KRAP_GRENS) return "krap";
    if (waarde < GOED_GRENS) return "voldoende";
    return "goed";
  }

  #build() {
    const container = document.createElement("div");
    container.classList.add("punten-widget");

    const header = document.createElement("div");
    header.classList.add("smpp-widget-header", "punten-header");
    container.appendChild(header);

    const title = document.createElement("h2");
    title.classList.add("punten-title", "smpp-widget-title");
    title.innerText = this.displayName;
    header.appendChild(title);

    const body = document.createElement("div");
    body.classList.add("punten-body");
    container.appendChild(body);
    return { container, body };
  }

  override async createContent() {
    const { container, body } = this.#build();
    this.body = body;

    this.loadPunten(body);

    return container;
  }

  maakVakRij(vak: {
    name: string;
    average: number;
    count: number;
  }): HTMLElement {
    const row = document.createElement("div");
    row.classList.add("punten-vak");
    row.dataset["niveau"] = this.niveauVoorWaarde(vak.average);

    const naam = document.createElement("span");
    naam.classList.add("punten-vak-name");
    naam.innerText = korteVakNaam(vak.name);
    naam.title = `${vak.name} (${vak.count} ${
      vak.count === 1 ? "resultaat" : "resultaten"
    })`;

    const waarde = document.createElement("span");
    waarde.classList.add("punten-vak-value");
    waarde.innerText = formatProcent(vak.average);

    const track = document.createElement("div");
    track.classList.add("punten-vak-track");

    const fill = document.createElement("div");
    fill.classList.add("punten-vak-fill");
    fill.style.width = `${Math.min(100, Math.max(0, vak.average))}%`;
    track.appendChild(fill);

    row.append(naam, track, waarde);
    return row;
  }

  renderPunten(
    body: HTMLElement,
    evaluaties: Evaluation[],
    monochrome: boolean
  ) {
    const { vakken, overallAverage, aantal } =
      this.berekenGemiddeldes(evaluaties);
    body.classList.toggle("punten-body--monochrome", monochrome);

    if (overallAverage === null) {
      const geen = document.createElement("div");
      geen.classList.add("punten-geen-data");
      geen.innerText = "Nog geen resultaten gevonden.";
      body.replaceChildren(geen);
      return;
    }

    const overall = document.createElement("div");
    overall.classList.add("punten-overall");
    overall.dataset["niveau"] = this.niveauVoorWaarde(overallAverage);

    const overallValue = document.createElement("div");
    overallValue.classList.add("punten-overall-value");
    overallValue.innerText = formatProcent(overallAverage);

    const overallMeta = document.createElement("div");
    overallMeta.classList.add("punten-overall-meta");

    const overallLabel = document.createElement("span");
    overallLabel.classList.add("punten-overall-label");
    overallLabel.innerText = `${aantal} ${
      aantal === 1 ? "resultaat" : "resultaten"
    }`;
    overallMeta.appendChild(overallLabel);

    const tekorten = vakken.filter((v) => v.average < VOLDOENDE_GRENS).length;
    const status = document.createElement("span");
    status.classList.add("punten-overall-status");
    if (tekorten > 0) {
      status.classList.add("punten-overall-status--tekort");
      status.innerText = `${tekorten} ${tekorten === 1 ? "tekort" : "tekorten"}`;
    } else {
      status.innerText = "Geen tekorten";
    }
    overallMeta.appendChild(status);

    overall.append(overallValue, overallMeta);

    const children: HTMLElement[] = [overall];

    if (vakken.length > 1) {
      const lijstHeader = document.createElement("div");
      lijstHeader.classList.add("punten-lijst-header");

      const lijstTitel = document.createElement("span");
      lijstTitel.classList.add("punten-lijst-titel");
      lijstTitel.innerText = "Per vak";

      lijstHeader.append(lijstTitel);
      children.push(lijstHeader);

      const list = document.createElement("div");
      list.classList.add("punten-vakken-list");
      for (const vak of vakken) {
        list.appendChild(this.maakVakRij(vak));
      }
      children.push(list);
    }

    body.replaceChildren(...children);
  }

  loadPunten(body: HTMLElement) {
    const loading = document.createElement("div");
    loading.classList.add("punten-geen-data");
    loading.innerText = "Bezig met laden...";
    body.replaceChildren(loading);
    const monochrome = Boolean(this.settings.monochrome);

    this.fetchEvaluaties()
      .then((evaluaties) => {
        animateHeight(body, () =>
          this.renderPunten(body, evaluaties, monochrome)
        );
      })
      .catch((error) => {
        console.error("SMPP: Kon punten niet ophalen:", error);
        const fout = document.createElement("div");
        fout.classList.add("punten-geen-data");
        fout.innerText = "Kon je punten niet ophalen.";
        animateHeight(body, () => body.replaceChildren(fout));
      });
  }

  override createPreview() {
    const { container, body } = this.#build();
    const sample: [string, number][] = [
      ["Wiskunde", 74],
      ["Wiskunde", 81],
      ["Nederlands", 68],
      ["Nederlands", 72],
      ["Frans: communicatie", 55],
      ["Geschiedenis", 88],
      ["Fysica", 46],
      ["Fysica", 51],
      ["Lichamelijke opvoeding", 92],
      ["Engels", 79],
    ];
    this.renderPunten(
      body,
      sample.map(([name, value]) => ({
        graphic: { value },
        courses: [{ name }],
      })),
      false
    );
    return container;
  }
}

registerWidget(new PuntenWidget());
