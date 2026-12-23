import { widgetTrainIcon } from "../fixes-utils/svgs.js";
import { appearOnce } from "../main-features/appearance/appear-once.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import { browser } from "../common/utils.js";
import {
  searchButtonSvg,
  loadingSpinnerSvg,
  occupancyPersonSvg,
} from "../fixes-utils/svgs.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";

let stationSearchCache: any[] | null = null;

async function fetchIRailData(url: string): Promise<any> {
  return await browser.runtime.sendMessage({
    action: "fetchIRailData",
    url: url,
  });
}

function normalizeText(text: string): string {
  return (text || "").toLowerCase();
}

function formatTime(timestampSeconds: number): string {
  const date = new Date(timestampSeconds * 1000);
  return `${date.getHours()}:${date.getMinutes().toString().padStart(2, "0")}`;
}

function formatDelay(delaySeconds: unknown, canceled: unknown): string {
  const canceledFlag = canceled === "1" || canceled === 1 || canceled === true;
  if (canceledFlag) {
    return "Cancelled";
  }
  const delayValue = Number(delaySeconds) || 0;
  if (delayValue === 0) {
    return "On time";
  }
  const minutes = Math.round(delayValue / 60);
  return minutes === 0 ? "+1 min" : `+${minutes} min`;
}

type StopInfo = {
  station: string;
  time?: number;
  platform?: string;
  delay: number;
  canceled: boolean;
};

function getSearchableStationName(station: any): string {
  return [station.standardname, station.name, station.id]
    .join(" ")
    .toLowerCase();
}

function normalizeStopData(rawStop: any): StopInfo {
  const stop: StopInfo = {
    station:
      rawStop.stationinfo?.standardname ||
      rawStop.stationinfo?.name ||
      rawStop.station ||
      String(rawStop),
    delay: 0,
    canceled: false,
  };

  if (rawStop.time) {
    stop.time = Number(rawStop.time);
  }
  const platformValue = rawStop.platform || rawStop.platforminfo?.name;
  if (platformValue) {
    stop.platform = platformValue;
  }
  if (rawStop.delay != null) {
    stop.delay = Number(rawStop.delay) || 0;
  }
  stop.canceled =
    rawStop.canceled === "1" ||
    rawStop.canceled === 1 ||
    rawStop.canceled === true;

  return stop;
}

function normalizeDepartureStops(departure: any): StopInfo[] {
  if (Array.isArray(departure.via)) {
    return departure.via.map(normalizeStopData);
  }
  if (typeof departure.via === "string") {
    return departure.via
      .split(/\s*,\s*/)
      .filter(Boolean)
      .map((station: string) => ({ station, delay: 0, canceled: false }));
  }
  if (Array.isArray(departure.stops)) {
    return departure.stops.map(normalizeStopData);
  }
  if (Array.isArray(departure.stop)) {
    return departure.stop.map(normalizeStopData);
  }
  return [];
}

function trimStopsFromStation(
  stops: StopInfo[],
  originStationName: string | undefined
): StopInfo[] {
  if (!originStationName) {
    return stops;
  }
  const origin = normalizeText(originStationName);
  let originIndex = stops.findIndex(
    (stop) => normalizeText(stop.station) === origin
  );
  if (originIndex === -1) {
    originIndex = stops.findIndex((stop) => {
      const station = normalizeText(stop.station);
      return station.includes(origin) || origin.includes(station);
    });
  }
  return originIndex > 0 ? stops.slice(originIndex) : stops;
}

function extractOccupancyText(rawOccupancy: any): string | null {
  if (rawOccupancy == null || rawOccupancy === "") {
    return null;
  }

  if (typeof rawOccupancy === "string" || typeof rawOccupancy === "number") {
    return String(rawOccupancy).trim();
  }

  if (Array.isArray(rawOccupancy)) {
    for (const item of rawOccupancy) {
      const extracted = extractOccupancyText(item);
      if (extracted) {
        return extracted;
      }
    }
    return null;
  }

  if (typeof rawOccupancy === "object") {
    const candidateFields = [
      rawOccupancy.text,
      rawOccupancy.label,
      rawOccupancy.value,
      rawOccupancy.description,
      rawOccupancy.crowdingDescription,
      rawOccupancy.name,
      rawOccupancy.type,
      rawOccupancy.level,
      rawOccupancy.occupancy,
    ];
    for (const candidate of candidateFields) {
      const extracted = extractOccupancyText(candidate);
      if (extracted) {
        return extracted;
      }
    }

    return (
      Object.values(rawOccupancy)
        .map(extractOccupancyText)
        .filter(Boolean)
        .join(" ")
        .trim() || null
    );
  }

  return null;
}

function getOccupancyLabel(
  departure: any
): { label: string; className: string } | null {
  const rawOccupancy =
    departure.occupancy ??
    departure.occupancylevel ??
    departure.passengerlevel ??
    departure.crowdingsummary;
  const occupancyText = extractOccupancyText(rawOccupancy);
  if (!occupancyText) {
    return null;
  }

  const normalized = occupancyText.toLowerCase();
  const percentageMatch = normalized.match(/(\d{1,3})\s*%/);
  if (percentageMatch) {
    const percentage = Number(percentageMatch[1]);
    if (percentage >= 75) {
      return { label: "heel druk", className: "occupancy-high" };
    }
    if (percentage >= 40) {
      return { label: "druk", className: "occupancy-medium" };
    }
    return { label: "rustig", className: "occupancy-low" };
  }

  if (/(high|druk|vol|gevuld|zwaar|drukke|drukker|3|4|5)/.test(normalized)) {
    return { label: "heel druk", className: "occupancy-high" };
  }
  if (/(medium|moderat|matig|normaal|gemiddeld|druk|2)/.test(normalized)) {
    return { label: "druk", className: "occupancy-medium" };
  }
  if (/(low|rustig|weinig|leeg|1)/.test(normalized)) {
    return { label: "rustig", className: "occupancy-low" };
  }

  return null;
}

async function getVehicleStops(
  vehicleId: string,
  timestampSeconds?: number,
  signal?: AbortSignal
): Promise<StopInfo[]> {
  if (!vehicleId) {
    return [];
  }

  const date = timestampSeconds
    ? new Date(timestampSeconds * 1000)
    : new Date();
  const dateString = `${date.getDate().toString().padStart(2, "0")}${(
    date.getMonth() + 1
  )
    .toString()
    .padStart(2, "0")}${date.getFullYear().toString().slice(-2)}`;

  const vehicleData = await fetchIRailData(
    `https://api.irail.be/v1/vehicle/?id=${encodeURIComponent(
      vehicleId
    )}&date=${dateString}&format=json&lang=nl&alerts=false`
  );
  if (signal?.aborted) {
    return [];
  }

  let stops = vehicleData?.stops?.stop;
  if (!stops) {
    return [];
  }

  if (!Array.isArray(stops)) {
    stops = [stops];
  }

  return stops
    .map(normalizeStopData)
    .filter((stop: StopInfo) => Boolean(stop.station));
}

async function getStationList(): Promise<any[]> {
  if (stationSearchCache) {
    return stationSearchCache;
  }
  const stationsData = await fetchIRailData(
    "https://api.irail.be/v1/stations/?format=json&lang=nl"
  );
  const stationField = stationsData?.station;
  if (!stationField) {
    return [];
  }
  stationSearchCache = Array.isArray(stationField)
    ? stationField
    : [stationField];
  return stationSearchCache;
}

type ExpandedCardTracker = { card: HTMLElement | null };

// Delay tussen de kaart-animaties zodat ze na elkaar verschijnen.
const CARD_APPEAR_STAGGER_MS = 75;

// appearIndex is the card's position in the appear animation, null for cards
// that were already visible before (e.g. after "Meer"), which shouldn't
// animate in again.
function setCardAppear(card: HTMLElement, appearIndex: number | null) {
  if (appearIndex === null) {
    card.style.animation = "none";
  } else {
    card.style.animationDelay = `${appearIndex * CARD_APPEAR_STAGGER_MS}ms`;
    appearOnce(card);
  }
}

function createDepartureCard(
  departure: any,
  expandedTracker: ExpandedCardTracker,
  originStationName: string | undefined,
  appearIndex: number | null,
  signal?: AbortSignal
): HTMLElement {
  const trainNumber =
    departure.vehicleinfo?.shortname || departure.vehicle || "Onbekend";
  const destination = departure.direction?.name || departure.station || "-";
  // platform from iRail (fallbacks)
  const platform =
    departure.platform ||
    departure.platforminfo?.name ||
    departure.platforminfo ||
    "-";
  const departureTime = formatTime(departure.time || 0);
  const delayText = formatDelay(departure.delay, departure.canceled);

  const card = document.createElement("div");
  card.classList.add("trainCard");
  setCardAppear(card, appearIndex);

  // Add delay status class for styling
  const canceledFlag =
    departure.canceled === "1" ||
    departure.canceled === 1 ||
    departure.canceled === true;
  if (canceledFlag) {
    card.classList.add("trainCancelled");
  } else if ((departure.delay || 0) <= 0) {
    card.classList.add("trainOnTime");
  } else {
    card.classList.add("trainLate");
  }

  const cardTop = document.createElement("div");
  cardTop.classList.add("trainCardTop");

  const leftBlock = document.createElement("div");
  leftBlock.classList.add("trainCardLeft");

  const trainType =
    departure.vehicleinfo?.type || String(trainNumber).split(" ")[0] || "?";
  const trainTypeBadge = document.createElement("span");
  trainTypeBadge.classList.add("trainTypeBadge");
  trainTypeBadge.textContent = trainType;
  leftBlock.appendChild(trainTypeBadge);

  const centerBlock = document.createElement("div");
  centerBlock.classList.add("trainCardCenter");
  const trainDestinationElement = document.createElement("span");
  trainDestinationElement.classList.add("trainDestination");
  trainDestinationElement.textContent = destination;

  if (destination.length > 15) {
    trainDestinationElement.classList.add("trainDestinationLong");
  }
  centerBlock.appendChild(trainDestinationElement);

  const rightBlock = document.createElement("div");
  rightBlock.classList.add("trainCardRight");

  const timeElement = document.createElement("span");
  timeElement.classList.add("time");
  timeElement.textContent = departureTime;

  const statusLabel = document.createElement("span");
  statusLabel.classList.add("statusLabel");
  statusLabel.textContent = delayText;

  rightBlock.appendChild(timeElement);

  cardTop.appendChild(leftBlock);
  cardTop.appendChild(centerBlock);
  cardTop.appendChild(rightBlock);

  const cardBottom = document.createElement("div");
  cardBottom.classList.add("trainCardBottom");

  const platformLabel = document.createElement("span");
  platformLabel.classList.add("platformLabel");
  platformLabel.textContent = platform === "-" ? "" : `Spoor ${platform}`;
  cardBottom.appendChild(platformLabel);

  const occupancyInfo = getOccupancyLabel(departure);
  if (occupancyInfo) {
    const occupancyBox = document.createElement("span");
    occupancyBox.classList.add("occupancy-box", occupancyInfo.className);
    occupancyBox.title = occupancyInfo.label;
    occupancyBox.innerHTML = occupancyPersonSvg.repeat(3);
    cardBottom.appendChild(occupancyBox);
  }
  // traincard separator
  const trainCardSeparator = document.createElement("div");
  trainCardSeparator.classList.add("trainCardSeparator");

  // optional route preview (dropdown-style stop list)
  const routePreview = document.createElement("div");
  routePreview.classList.add("routePreview");

  let stops: StopInfo[] = trimStopsFromStation(
    normalizeDepartureStops(departure),
    originStationName
  );
  const routeStops = document.createElement("div");
  routeStops.classList.add("routeStops");

  let routeLoaded = stops.length > 0;
  let canFetchVehicleStops =
    !routeLoaded && Boolean(departure.vehicle || departure.vehicleinfo?.name);
  let isLoadingRoute = false;

  const renderStopList = (stopItems: StopInfo[]) => {
    routeStops.innerHTML = "";
    stopItems.forEach((stop, index) => {
      const item = document.createElement("div");
      item.classList.add("routeStopItem");
      if (index === 0) {
        item.classList.add("routeStopFirst");
      }
      if (index === stopItems.length - 1) {
        item.classList.add("routeStopLast");
      }

      const leftDetails = document.createElement("div");
      leftDetails.classList.add("routeStopLeft");

      const stationName = document.createElement("span");
      stationName.classList.add("routeStopStation");
      stationName.textContent = stop.station;
      leftDetails.appendChild(stationName);
      if (stop.time) {
        const stopTime = document.createElement("span");
        stopTime.classList.add("routeStopTime");
        stopTime.textContent = formatTime(stop.time);

        if (stop.canceled || (stop.delay && stop.delay > 0)) {
          const stopDelay = document.createElement("span");
          stopDelay.classList.add("routeStopDelay");
          stopDelay.textContent = formatDelay(stop.delay, stop.canceled);
          stopTime.appendChild(stopDelay);
        }

        leftDetails.appendChild(stopTime);
      }

      const rightDetails = document.createElement("div");
      rightDetails.classList.add("routeStopRight");
      if (stop.platform) {
        const platformLabel = document.createElement("span");
        platformLabel.classList.add("routeStopPlatform");
        platformLabel.textContent = `Spoor ${stop.platform}`;
        rightDetails.appendChild(platformLabel);
      }

      item.appendChild(leftDetails);
      item.appendChild(rightDetails);
      routeStops.appendChild(item);
    });

    routePreview.replaceChildren(routeStops);
  };

  const setExpanded = (expanded: boolean) => {
    const previous = expandedTracker.card;
    if (expanded && previous && previous !== card) {
      animateHeight(previous, () => previous.classList.remove("expanded"));
    }
    if (expanded) {
      expandedTracker.card = card;
    } else if (previous === card) {
      expandedTracker.card = null;
    }
    animateHeight(card, () => card.classList.toggle("expanded", expanded));
  };

  const loadVehicleStops = async () => {
    if (
      !canFetchVehicleStops ||
      routeLoaded ||
      signal?.aborted ||
      isLoadingRoute
    ) {
      return;
    }

    const vehicleId =
      departure.vehicle ||
      departure.vehicleinfo?.name ||
      departure.vehicleinfo?.shortname;
    if (!vehicleId) {
      canFetchVehicleStops = false;
      return;
    }

    // The stops are fetched before the card opens, so it can animate straight
    // to its final height. Until then the card pulses to show it's loading.
    isLoadingRoute = true;
    card.classList.add("trainCardLoading");

    const fetchedStops = await getVehicleStops(
      vehicleId,
      Number(departure.time),
      signal
    );
    isLoadingRoute = false;
    card.classList.remove("trainCardLoading");

    if (signal?.aborted) {
      return;
    }

    if (!fetchedStops.length) {
      canFetchVehicleStops = false;
      if (routePreview.parentElement === card) {
        routePreview.remove();
      }
      return;
    }

    stops = trimStopsFromStation(fetchedStops, originStationName);
    renderStopList(stops);
    routeLoaded = true;
  };

  // Nothing to open (a bus, an international train, no stops found): the
  // card bulges and flashes once, so the click is still answered. Through
  // the Web Animations API: a CSS animation class would replace the card's
  // appear animation, which then plays again when the class goes.
  let nothingAnimation: Animation | null = null;
  const showNothingToOpen = () => {
    if (
      !document.body.classList.contains("enableAnimations") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    nothingAnimation?.cancel();
    nothingAnimation = card.animate(
      [
        {},
        { transform: "scale(1.05)", filter: "brightness(1.25)", offset: 0.4 },
        {},
      ],
      { duration: 350, easing: "ease-out" }
    );
  };

  const toggleStops = async () => {
    if (isLoadingRoute) {
      return;
    }
    if (!routeLoaded && canFetchVehicleStops) {
      await loadVehicleStops();
    }

    if (!routeLoaded) {
      if (!signal?.aborted) showNothingToOpen();
      return;
    }

    setExpanded(!card.classList.contains("expanded"));
  };

  if (routeLoaded) {
    renderStopList(stops);
  }
  card.classList.add("trainCardExpandable");
  card.addEventListener("click", () => toggleStops());

  card.appendChild(cardTop);
  card.appendChild(statusLabel);
  card.appendChild(cardBottom);
  card.appendChild(trainCardSeparator);

  if (routeLoaded || canFetchVehicleStops) {
    card.appendChild(routePreview);
  }

  return card;
}

class NmbsWidget extends WidgetBase {
  override get displayName() {
    return "NMBS";
  }

  override get category() {
    return "travel" as const;
  }

  override get description() {
    return "Vertrekkende treinen in je station.";
  }

  override get keywords() {
    return ["trein", "station", "spoor", "train", "sncb", "railway"];
  }

  override get icon() {
    return widgetTrainIcon;
  }

  searchResultLimit: number;
  currentStationSearchAbortController: AbortController | null;
  currentLiveboardAbortController: AbortController | null;
  displayedTrainCount: number;
  cachedDepartures: any[];
  searchDebounceTimer: ReturnType<typeof setTimeout> | null;
  lastLiveboardFetchTime: number;
  readonly minLiveboardFetchInterval: number = 5000; // 5 seconden minimum tussen zoekopdrachten anders kunnen wee een ban krijgen
  elements: {
    topContainer: HTMLElement | null;
    searchInput: HTMLInputElement | null;
    searchButton: HTMLButtonElement | null;
    bottomContainer: HTMLElement | null;
    infoContainer: HTMLElement | null;
  };
  container: HTMLElement | null;

  constructor() {
    super();
    this.searchResultLimit = 5;
    this.displayedTrainCount = 5;
    this.cachedDepartures = [];
    this.currentStationSearchAbortController = null;
    this.currentLiveboardAbortController = null;
    this.searchDebounceTimer = null;
    this.lastLiveboardFetchTime = 0;
    this.elements = {
      topContainer: null,
      searchInput: null,
      searchButton: null,
      bottomContainer: null,
      infoContainer: null,
    };
    this.container = null;
  }

  override defaultSettings() {
    return {
      maxTrains: 5,
      station: { id: null, standardname: "", name: "" },
    };
  }

  override get frameClasses() {
    return ["smpp-widget-transparent"];
  }

  override async createContent(): Promise<HTMLElement> {
    this.initializeHTML();
    this.initializeData();
    return this.container!;
  }

  override async onSettingsChange() {
    if (this.currentLiveboardAbortController) {
      this.currentLiveboardAbortController.abort();
    }
    this.initializeData();
  }

  // The search bar and an empty list, shared by the widget and its preview.
  buildShell() {
    const container = document.createElement("div");
    container.classList.add("nmbsContainer");

    const topContainer = document.createElement("div");
    topContainer.classList.add("nmbsTopContainer");

    const searchInput = document.createElement("input");
    searchInput.classList.add("popupinput", "stationInput");
    searchInput.spellcheck = false;

    const searchButton = document.createElement("button");
    searchButton.classList.add("nmbsSearchButton");
    searchButton.innerHTML = searchButtonSvg;

    const bottomContainer = document.createElement("div");
    bottomContainer.classList.add("nmbsBottomContainer");

    topContainer.appendChild(searchInput);
    topContainer.appendChild(searchButton);
    container.appendChild(topContainer);
    container.appendChild(bottomContainer);
    return {
      container,
      topContainer,
      searchInput,
      searchButton,
      bottomContainer,
    };
  }

  initializeHTML() {
    const shell = this.buildShell();
    this.container = shell.container;
    this.elements.topContainer = shell.topContainer;
    this.elements.searchInput = shell.searchInput;
    this.elements.searchButton = shell.searchButton;
    this.elements.bottomContainer = shell.bottomContainer;
    this.elements.infoContainer = null;

    shell.searchInput.addEventListener("keyup", (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        this.handleStationSearch();
      }
    });
    shell.searchButton.addEventListener("click", () =>
      this.handleStationSearch()
    );

    this.displayInfo("Bezig met laden...");
  }

  async displayDepartures() {
    // Rate limiting: zo da ze niet vaker dan 1 keer per 5 seconden de liveboard API aanroepen, anders kunnen we een ban krijgen van iRail. We checken dit voordat we een nieuwe fetch doen, en als het te vroeg is, doen we niks.
    const now = Date.now();
    if (now - this.lastLiveboardFetchTime < this.minLiveboardFetchInterval) {
      return;
    }
    this.lastLiveboardFetchTime = now;

    if (this.currentLiveboardAbortController) {
      this.currentLiveboardAbortController.abort();
    }
    this.currentLiveboardAbortController = new AbortController();
    const signal = this.currentLiveboardAbortController.signal;

    this.showMessage("Bezig met laden...");

    const stationId = this.settings.station?.id;
    if (!stationId) {
      this.showMessage("Kies een station om vertrektijden te zien.");
      return;
    }

    let liveboardData;
    try {
      liveboardData = await fetchIRailData(
        `https://api.irail.be/v1/liveboard/?id=${encodeURIComponent(
          stationId
        )}&format=json&lang=nl&arrdep=departure&alerts=false`
      );
    } catch (error: any) {
      if (error?.name === "AbortError") {
        return;
      }
      this.showMessage("Er liep iets mis: " + error);
      console.error(error);
      return;
    }

    if (signal.aborted) return;

    if (liveboardData?.exception) {
      this.showMessage(
        "Er liep iets mis: " + (liveboardData.message || "Fout bij liveboard")
      );
      return;
    }

    let departures = liveboardData?.departures?.departure || [];
    if (!Array.isArray(departures)) {
      departures = [departures];
    }

    if (!departures.length) {
      this.showMessage("Er zijn momenteel geen vertrekkende treinen.");
      return;
    }

    departures.sort((a: any, b: any) => (a.time || 0) - (b.time || 0));
    this.cachedDepartures = departures;
    this.displayedTrainCount = Number(this.settings.maxTrains) || 5;
    this.renderTrains(signal);
  }

  // Cards before `alreadyShownCount` were visible before this render and don't
  // play their appear animation again.
  renderTrains(signal?: AbortSignal, alreadyShownCount = 0) {
    const expandedTracker: ExpandedCardTracker = { card: null };
    const originStationName =
      this.settings.station?.standardname ||
      this.settings.station?.name ||
      this.settings.station?.id;

    const visibleDepartures = this.cachedDepartures.slice(
      0,
      this.displayedTrainCount
    );
    if (signal?.aborted) return;
    const content: HTMLElement[] = visibleDepartures.map((departure, i) =>
      createDepartureCard(
        departure,
        expandedTracker,
        originStationName,
        i < alreadyShownCount ? null : i - alreadyShownCount,
        signal
      )
    );

    if (this.displayedTrainCount > 5) {
      content.push(this.createShowLessTrainsButton());
    }

    if (this.cachedDepartures.length > this.displayedTrainCount) {
      content.push(this.createShowMoreTrainsButton());
    }

    this.setBottomContent(content);
  }

  createShowMoreTrainsButton() {
    const showMoreButton = document.createElement("button");
    showMoreButton.classList.add("showMoreTrainsButton");
    showMoreButton.innerText = "Meer";
    showMoreButton.addEventListener("click", async () => {
      const previousTrainCount = this.displayedTrainCount;
      this.displayedTrainCount += 5;
      if (this.displayedTrainCount > this.cachedDepartures.length) {
        showMoreButton.disabled = true;
        showMoreButton.innerText = "Laden...";
        const fetched = await this.fetchMoreDepartures();
        if (!fetched) {
          // Rate limit of mislukte fetch: zet alles terug zoals het was, anders
          // blijft de knop uitgeschakeld op "Laden..." hangen.
          this.displayedTrainCount = previousTrainCount;
          showMoreButton.disabled = false;
          showMoreButton.innerText = "Meer";
          return;
        }
      }
      this.renderTrains(undefined, previousTrainCount);
    });
    return showMoreButton;
  }

  async fetchMoreDepartures(): Promise<boolean> {
    const stationId = this.settings.station?.id;
    if (!stationId || !this.cachedDepartures.length) return false;

    // Zelfde rate limiting als de liveboard fetch, anders kunnen we een ban krijgen van iRail.
    const now = Date.now();
    if (now - this.lastLiveboardFetchTime < this.minLiveboardFetchInterval) {
      return false;
    }
    this.lastLiveboardFetchTime = now;

    const lastDeparture =
      this.cachedDepartures[this.cachedDepartures.length - 1];
    // Vraag de liveboard op vanaf net na de laatste gekende trein, zodat we verder
    // dan het standaard tijdsvenster van iRail (ongeveer 1 uur) vooruit kunnen kijken.
    const anchorDate = new Date((Number(lastDeparture.time) + 60) * 1000);
    const dateParam = `${anchorDate.getDate().toString().padStart(2, "0")}${(
      anchorDate.getMonth() + 1
    )
      .toString()
      .padStart(2, "0")}${anchorDate.getFullYear().toString().slice(-2)}`;
    const timeParam = `${anchorDate.getHours().toString().padStart(2, "0")}${anchorDate
      .getMinutes()
      .toString()
      .padStart(2, "0")}`;

    let liveboardData;
    try {
      liveboardData = await fetchIRailData(
        `https://api.irail.be/v1/liveboard/?id=${encodeURIComponent(
          stationId
        )}&format=json&lang=nl&arrdep=departure&alerts=false&date=${dateParam}&time=${timeParam}`
      );
    } catch (error) {
      return false;
    }

    let newDepartures = liveboardData?.departures?.departure || [];
    if (!Array.isArray(newDepartures)) {
      newDepartures = [newDepartures];
    }

    const existingKeys = new Set(
      this.cachedDepartures.map((d: any) => `${d.vehicle}-${d.time}`)
    );
    const uniqueNewDepartures = newDepartures.filter(
      (d: any) => !existingKeys.has(`${d.vehicle}-${d.time}`)
    );

    this.cachedDepartures = this.cachedDepartures.concat(uniqueNewDepartures);
    this.cachedDepartures.sort(
      (a: any, b: any) => (a.time || 0) - (b.time || 0)
    );
    return true;
  }

  createShowLessTrainsButton() {
    const showLessButton = document.createElement("button");
    showLessButton.classList.add("showLessTrainsButton");
    showLessButton.innerText = "Minder";
    showLessButton.addEventListener("click", () => {
      this.displayedTrainCount = 5;
      this.renderTrains(undefined, this.displayedTrainCount);
    });
    return showLessButton;
  }

  async initializeData() {
    if (!this.settings.station?.id) {
      this.showMessage("Zoek een station");
    } else {
      await this.displayDepartures();
    }
  }

  setLoadingState(isLoading: boolean) {
    if (isLoading) {
      this.elements.searchButton!.innerHTML = loadingSpinnerSvg;
      this.elements.searchButton!.disabled = true;
      this.elements.searchButton!.classList.add("loading");
    } else {
      this.elements.searchButton!.innerHTML = searchButtonSvg;
      this.elements.searchButton!.disabled = false;
      this.elements.searchButton!.classList.remove("loading");
    }
  }

  debouncedSearch() {
    if (this.searchDebounceTimer) {
      clearTimeout(this.searchDebounceTimer);
    }
    this.searchDebounceTimer = setTimeout(() => {
      this.handleStationSearch();
    }, 500);
  }

  async handleStationSearch() {
    const searchQuery = this.elements.searchInput!.value.trim();
    this.searchResultLimit = 5;

    // The current content stays until the results are ready, then the
    // container animates straight to its new size.
    if (!searchQuery) {
      this.showMessage("Gelieve een station te kiezen.");
      return;
    }

    this.setLoadingState(true);
    await this.showStationOptions(searchQuery);
    this.setLoadingState(false);
  }

  // Stations before `alreadyShownCount` were visible before (after "Meer")
  // and don't play their appear animation again.
  async showStationOptions(searchQuery: string, alreadyShownCount = 0) {
    if (this.currentStationSearchAbortController) {
      this.currentStationSearchAbortController.abort();
    }

    this.currentStationSearchAbortController = new AbortController();
    const signal = this.currentStationSearchAbortController.signal;

    let stations;
    try {
      const allStations = await getStationList();
      if (signal.aborted) return;
      const query = normalizeText(searchQuery);
      stations = allStations.filter((station) =>
        getSearchableStationName(station).includes(query)
      );
    } catch (error) {
      if ((error as any)?.name === "AbortError") return;
      this.showMessage("Er liep iets mis: " + error);
      return;
    }

    if (!stations.length) {
      this.showMessage("Geen zoekresultaten");
      return;
    }

    const results = stations.slice(0, this.searchResultLimit);
    const content: HTMLElement[] = results.map((station, i) =>
      this.createStationOption(
        station,
        i < alreadyShownCount ? null : i - alreadyShownCount
      )
    );

    if (stations.length > this.searchResultLimit) {
      content.push(this.createShowMoreStationsButton());
    }

    this.setBottomContent(content);
  }

  createStationOption(station: any, appearIndex: number | null) {
    const stationCard = document.createElement("div");
    setCardAppear(stationCard, appearIndex);
    stationCard.dataset["stationId"] = station.id;
    stationCard.dataset["stationStandardname"] = station.standardname;
    stationCard.dataset["stationName"] = station.name;

    stationCard.classList.add("trainCard", "trainCardStation");

    const title = document.createElement("h3");
    title.classList.add("stationTitle");
    title.textContent = station.standardname;

    stationCard.appendChild(title);

    if (station.name !== station.standardname) {
      const detail = document.createElement("div");
      detail.classList.add("stationDetail");
      detail.textContent = `${station.name}`;
      stationCard.appendChild(detail);
    }

    stationCard.addEventListener("click", (event: MouseEvent) => {
      this.choseThisStation(event.currentTarget as HTMLElement);
    });

    return stationCard;
  }

  async choseThisStation(stationElement: HTMLElement) {
    await this.setSetting("station", {
      id: stationElement.dataset["stationId"],
      standardname: stationElement.dataset["stationStandardname"],
      name: stationElement.dataset["stationName"],
    });
    this.lastLiveboardFetchTime = Date.now() - 10000;
  }

  createShowMoreStationsButton() {
    const showMoreButton = document.createElement("button");
    showMoreButton.classList.add("showMoreStationsButton");
    showMoreButton.innerText = "Meer";
    showMoreButton.addEventListener("click", () => {
      const previousLimit = this.searchResultLimit;
      this.searchResultLimit += 5;
      showMoreButton.disabled = true;
      this.setLoadingState(true);
      this.showStationOptions(
        this.elements.searchInput!.value.trim(),
        previousLimit
      ).finally(() => {
        this.setLoadingState(false);
      });
    });
    return showMoreButton;
  }

  createInfoElement() {
    if (!this.elements.infoContainer) {
      this.elements.infoContainer = document.createElement("div");
      this.elements.infoContainer.classList.add(
        "nmbsInfoContainer",
        "nmbsInfoContainerVisible"
      );
      this.elements.bottomContainer!.appendChild(this.elements.infoContainer!);
    }
    return this.elements.infoContainer;
  }

  displayInfo(info: string) {
    const infoContainer = this.createInfoElement();
    if (info) infoContainer.innerText = info;
    infoContainer.classList.add("nmbsInfoContainerVisible");
    infoContainer.classList.remove("nmbsInfoContainerHidden");
  }

  hideInfo() {
    const infoContainer = this.createInfoElement();
    infoContainer.classList.add("nmbsInfoContainerHidden");
    infoContainer.classList.remove("nmbsInfoContainerVisible");
  }

  // Replaces everything below the search bar with `content` and animates the
  // container to its new height.
  setBottomContent(content: HTMLElement[]) {
    const bottomContainer = this.elements.bottomContainer!;
    animateHeight(bottomContainer, () => {
      const infoContainer = this.createInfoElement();
      this.hideInfo();
      bottomContainer.replaceChildren(infoContainer, ...content);
    });
  }

  // Replaces everything below the search bar with a message.
  showMessage(message: string) {
    const bottomContainer = this.elements.bottomContainer!;
    animateHeight(bottomContainer, () => {
      bottomContainer.replaceChildren(this.createInfoElement());
      this.displayInfo(message);
    });
  }

  // A station with three sample departures, rendered like real ones. The
  // samples have no vehicle id, so the cards never fetch their stops.
  override createPreview(): HTMLElement {
    const { container, searchInput, bottomContainer } = this.buildShell();
    searchInput.value = "Leuven";
    const inMinutes = (minutes: number) =>
      Math.round(Date.now() / 1000 / 60 + minutes) * 60;
    const departures = [
      {
        time: inMinutes(4),
        delay: 0,
        platform: "6",
        direction: { name: "Brussel-Zuid" },
        vehicleinfo: { type: "IC", shortname: "IC 2013" },
        occupancy: { name: "low" },
      },
      {
        time: inMinutes(11),
        delay: 240,
        platform: "9",
        direction: { name: "Antwerpen-Centraal" },
        vehicleinfo: { type: "IC", shortname: "IC 2913" },
        occupancy: { name: "medium" },
      },
      {
        time: inMinutes(19),
        delay: 0,
        platform: "3",
        direction: { name: "Hasselt" },
        vehicleinfo: { type: "L", shortname: "L 4569" },
        occupancy: { name: "low" },
      },
    ];
    const tracker: ExpandedCardTracker = { card: null };
    bottomContainer.append(
      ...departures.map((departure) =>
        createDepartureCard(departure, tracker, "Leuven", null)
      )
    );
    return container;
  }
}

registerWidget(new NmbsWidget());
