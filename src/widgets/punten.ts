import { widgetResultsIcon } from "../fixes-utils/svgs.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import { getSchoolName } from "../fixes-utils/utils.js";
import { DEBUG, sendDebug } from "../common/utils.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";

interface EvaluationCourse {
  name?: string | undefined;
}

interface Evaluation {
  identifier?: string | undefined;
  name?: string | undefined;
  date?: string | undefined;
  graphic?: {
    value?: number | string | undefined;
    description?: string | undefined;
  } | null;
  courses?: EvaluationCourse[];
}

interface Score {
  behaald: number;
  maximum: number;
}

interface Resultaat {
  id: string | null;
  name: string;
  waarde: number;
  datum: Date | null;
  score: Score | null;
}

interface Vak {
  name: string;
  average: number;
  resultaten: Resultaat[];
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

const scoreNummer = new Intl.NumberFormat("nl-BE", {
  maximumFractionDigits: 2,
  useGrouping: false,
});

const DETAIL_OPEN_DELAY_MS = 60;
const DETAIL_SLUIT_DELAY_MS = 160;
const GRAFIEK_MIN_BEREIK = 10;
const GRAFIEK_LABEL_AFSTAND = 20;

function parseScore(beschrijving: unknown): Score | null {
  if (typeof beschrijving !== "string") return null;
  const match = beschrijving.match(
    /^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*$/
  );
  if (!match?.[1] || !match[2]) return null;
  const maximum = parseFloat(match[2].replace(",", "."));
  if (maximum <= 0) return null;
  return { behaald: parseFloat(match[1].replace(",", ".")), maximum };
}

function parseDatum(datum: unknown): Date | null {
  if (typeof datum !== "string") return null;
  const parsed = new Date(datum);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatScore(score: Score) {
  return `${scoreNummer.format(score.behaald)}/${scoreNummer.format(
    score.maximum
  )}`;
}

function scoreTekst({ score, waarde }: Resultaat) {
  return score ? formatScore(score) : formatProcent(waarde);
}

function formatAantal(aantal: number) {
  return `${aantal} ${aantal === 1 ? "resultaat" : "resultaten"}`;
}

function gemiddelde(resultaten: Resultaat[]): number {
  return (
    resultaten.reduce((som, resultaat) => som + resultaat.waarde, 0) /
    resultaten.length
  );
}

function sorteerOudNaarNieuw(resultaten: Resultaat[]) {
  const omgekeerd = [...resultaten].reverse();
  if (omgekeerd.some((resultaat) => !resultaat.datum)) return omgekeerd;
  return omgekeerd.sort(
    (a, b) => (a.datum?.getTime() ?? 0) - (b.datum?.getTime() ?? 0)
  );
}

function maakElement(className: string, tekst?: string) {
  const element = document.createElement("div");
  element.className = className;
  if (tekst !== undefined) element.textContent = tekst;
  return element;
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
const EVALUATIES_CACHE_KEY = "smpp-punten-evaluaties-v4";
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
  const trimmed: Evaluation[] = evaluaties.map((evaluatie) => ({
    identifier: evaluatie?.identifier,
    name: evaluatie?.name,
    date: evaluatie?.date,
    graphic: {
      value: evaluatie?.graphic?.value,
      description: evaluatie?.graphic?.description,
    },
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
    const perVak = new Map<string, Resultaat[]>();

    for (const evaluatie of evaluaties) {
      const raw = evaluatie?.graphic?.value;
      const waarde = typeof raw === "string" ? parseFloat(raw) : raw;
      if (typeof waarde !== "number" || Number.isNaN(waarde)) continue;

      const vakNaam = evaluatie.courses?.[0]?.name || "Onbekend vak";
      const resultaten = perVak.get(vakNaam) ?? [];
      resultaten.push({
        id: evaluatie.identifier || null,
        name: evaluatie.name || "Naamloos resultaat",
        waarde,
        datum: parseDatum(evaluatie.date),
        score: parseScore(evaluatie.graphic?.description),
      });
      perVak.set(vakNaam, resultaten);
    }

    const vakken: Vak[] = Array.from(perVak.entries())
      .map(([name, resultaten]) => ({
        name,
        average: gemiddelde(resultaten),
        resultaten: sorteerOudNaarNieuw(resultaten),
      }))
      .sort((a, b) =>
        korteVakNaam(a.name).localeCompare(korteVakNaam(b.name), "nl-BE", {
          sensitivity: "base",
        })
      );

    const alles = [...perVak.values()].flat();

    return {
      vakken,
      overallAverage: gemiddelde(alles),
      aantal: alles.length,
    };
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

  maakVakRij(vak: Vak): HTMLElement {
    const row = document.createElement("div");
    row.classList.add("punten-vak");
    row.dataset["niveau"] = this.niveauVoorWaarde(vak.average);

    const naam = document.createElement("span");
    naam.classList.add("punten-vak-name");
    naam.innerText = korteVakNaam(vak.name);

    const waarde = document.createElement("span");
    waarde.classList.add("punten-vak-value");
    waarde.innerText = formatProcent(vak.average);

    const track = document.createElement("div");
    track.classList.add("punten-vak-track");

    const fill = document.createElement("div");
    fill.classList.add("punten-vak-fill");
    fill.style.width = `${Math.min(100, Math.max(0, vak.average))}%`;
    track.appendChild(fill);

    const kop = maakElement("punten-vak-kop");
    kop.append(naam, track, waarde);
    row.appendChild(kop);
    return row;
  }

  maakGrafiek(vak: Vak): HTMLElement {
    const { resultaten, average } = vak;
    const waarden = resultaten.map((resultaat) => resultaat.waarde);
    const hoogste = Math.max(...waarden);
    const laagste = Math.min(...waarden);
    const bereik = Math.max(
      GRAFIEK_MIN_BEREIK,
      hoogste - average,
      average - laagste
    );
    const positie = (waarde: number) => 50 - ((waarde - average) / bereik) * 50;

    const grafiek = maakElement("punten-grafiek");
    const vlak = maakElement("punten-grafiek-vlak");
    const labels = maakElement("punten-grafiek-labels");
    grafiek.append(vlak, labels);

    const geplaatst: number[] = [];
    const plaatsLabel = (tekst: string, top: number, extraClass?: string) => {
      if (geplaatst.some((y) => Math.abs(y - top) < GRAFIEK_LABEL_AFSTAND)) {
        return;
      }
      geplaatst.push(top);
      const label = maakElement("punten-grafiek-label", tekst);
      if (extraClass) label.classList.add(extraClass);
      label.style.top = `${top}%`;
      labels.appendChild(label);
    };

    plaatsLabel("gem.", 50, "punten-grafiek-label--gemiddelde");
    plaatsLabel(`${Math.round(hoogste)}%`, positie(hoogste));
    plaatsLabel(`${Math.round(laagste)}%`, positie(laagste));

    const grens = positie(VOLDOENDE_GRENS);
    if (grens >= 0 && grens <= 100) {
      const grensLijn = maakElement("punten-grafiek-grens");
      grensLijn.style.top = `${grens}%`;
      vlak.appendChild(grensLijn);
      plaatsLabel(`${VOLDOENDE_GRENS}%`, grens);
    }

    vlak.appendChild(maakElement("punten-grafiek-gemiddelde"));

    const breedte = 100 / resultaten.length;

    const tip = maakElement("punten-grafiek-tip");
    tip.setAttribute("aria-hidden", "true");
    const verbergTip = () => tip.remove();
    const toonTip = (resultaat: Resultaat, stip: HTMLElement) => {
      tip.replaceChildren(
        maakElement("punten-grafiek-tip-naam", resultaat.name),
        maakElement("punten-grafiek-tip-score", scoreTekst(resultaat))
      );
      grafiek.appendChild(tip);
      const kader = grafiek.getBoundingClientRect();
      const doel = stip.getBoundingClientRect();
      const midden = doel.left + doel.width / 2 - kader.left;
      const links = Math.min(
        Math.max(0, midden - tip.offsetWidth / 2),
        kader.width - tip.offsetWidth
      );
      tip.style.left = `${links}px`;
      tip.style.top = `${doel.top - kader.top}px`;
    };

    resultaten.forEach((resultaat, index) => {
      const top = positie(resultaat.waarde);
      const punt = document.createElement("a");
      punt.className = "punten-grafiek-punt";
      punt.draggable = false;
      punt.setAttribute(
        "aria-label",
        `${resultaat.name}: ${scoreTekst(resultaat)}`
      );
      if (resultaat.id) {
        punt.href = `/results/main/results/details/${encodeURIComponent(
          resultaat.id
        )}`;
      }
      punt.dataset["niveau"] = this.niveauVoorWaarde(resultaat.waarde);
      punt.style.left = `${index * breedte}%`;
      punt.style.width = `${breedte}%`;

      const steel = maakElement("punten-grafiek-steel");
      steel.style.top = `${Math.min(50, top)}%`;
      steel.style.height = `${Math.abs(50 - top)}%`;

      const stip = maakElement("punten-grafiek-stip");
      stip.style.top = `${top}%`;

      punt.append(steel, stip);
      punt.addEventListener("pointerenter", () => toonTip(resultaat, stip));
      punt.addEventListener("pointerleave", verbergTip);
      punt.addEventListener("focus", () => toonTip(resultaat, stip));
      punt.addEventListener("blur", verbergTip);
      vlak.appendChild(punt);
    });
    grafiek.classList.toggle("punten-grafiek--dicht", resultaten.length > 18);

    return grafiek;
  }

  maakVakDetail(vak: Vak): HTMLElement {
    const { resultaten } = vak;
    const detail = maakElement("punten-detail");

    const info = maakElement("punten-detail-info");
    info.appendChild(maakElement("", formatAantal(resultaten.length)));

    const scores = resultaten.flatMap(({ score }) => (score ? [score] : []));
    if (scores.length > 0 && scores.length === resultaten.length) {
      const totaal = formatScore({
        behaald: scores.reduce((som, score) => som + score.behaald, 0),
        maximum: scores.reduce((som, score) => som + score.maximum, 0),
      });
      info.appendChild(maakElement("punten-detail-punten", `${totaal} punten`));
    }

    detail.append(info, this.maakGrafiek(vak));
    return detail;
  }

  koppelVakDetails(list: HTMLElement, rijen: Map<HTMLElement, Vak>) {
    let actieveRij: HTMLElement | null = null;
    let timer: number | undefined;
    let muisX = NaN;
    let muisY = NaN;

    const sluit = () => {
      window.clearTimeout(timer);
      const rij = actieveRij;
      if (!rij) return;
      actieveRij = null;
      animateHeight(rij, () => {
        rij.classList.remove("punten-vak--open");
        rij.querySelector(".punten-detail")?.remove();
      });
    };

    const open = (rij: HTMLElement) => {
      window.clearTimeout(timer);
      const vak = rijen.get(rij);
      if (!vak || !rij.isConnected || rij === actieveRij) return;
      sluit();
      actieveRij = rij;
      animateHeight(rij, () => {
        rij.classList.add("punten-vak--open");
        rij.appendChild(this.maakVakDetail(vak));
      });
    };

    const rijVan = (target: EventTarget | null) =>
      target instanceof Element
        ? target.closest<HTMLElement>(".punten-vak")
        : null;

    let doelRij: HTMLElement | null = null;
    list.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      if (event.screenX === muisX && event.screenY === muisY) return;
      muisX = event.screenX;
      muisY = event.screenY;
      const rij = rijVan(event.target);
      if (!rij || rij === doelRij) return;
      doelRij = rij;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => open(rij), DETAIL_OPEN_DELAY_MS);
    });
    list.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      doelRij = null;
      window.clearTimeout(timer);
      timer = window.setTimeout(sluit, DETAIL_SLUIT_DELAY_MS);
    });
    list.addEventListener("focusin", (event) => {
      const rij = rijVan(event.target);
      if (rij) open(rij);
    });
    list.addEventListener("focusout", (event) => {
      if (event.relatedTarget && rijVan(event.relatedTarget)) return;
      sluit();
    });
    list.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && actieveRij) {
        event.stopPropagation();
        sluit();
      }
    });

    for (const [rij, vak] of rijen) {
      const waarden = vak.resultaten.map(({ waarde }) => waarde);
      rij.tabIndex = 0;
      rij.setAttribute("role", "group");
      rij.setAttribute(
        "aria-label",
        `${vak.name}: gemiddeld ${formatProcent(vak.average)}, ${formatAantal(
          waarden.length
        )}, hoogste ${formatProcent(
          Math.max(...waarden)
        )}, laagste ${formatProcent(Math.min(...waarden))}`
      );
    }
  }

  renderPunten(
    body: HTMLElement,
    evaluaties: Evaluation[],
    monochrome: boolean,
    interactive = true
  ) {
    const { vakken, overallAverage, aantal } =
      this.berekenGemiddeldes(evaluaties);
    body.classList.toggle("punten-body--monochrome", monochrome);

    if (vakken.length === 0) {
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
    overallLabel.innerText = formatAantal(aantal);
    overallMeta.appendChild(overallLabel);

    const tekorten = vakken.filter(
      ({ average }) => average < VOLDOENDE_GRENS
    ).length;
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
      const rijen = new Map<HTMLElement, Vak>();
      for (const vak of vakken) {
        const rij = this.maakVakRij(vak);
        rijen.set(rij, vak);
        list.appendChild(rij);
      }
      if (interactive) this.koppelVakDetails(list, rijen);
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
      false,
      false
    );
    return container;
  }
}

registerWidget(new PuntenWidget());
