// @ts-nocheck
import { widgetBusIcon } from "../fixes-utils/svgs.js";
import { appearOnce } from "../main-features/appearance/appear-once.js";
import { WidgetBase, registerWidget } from "./widgets.js";
import { randomChance, browser } from "../common/utils.ts";
import { loadingSpinnerSvg, searchButtonSvg } from "../fixes-utils/svgs.js";
import { animateHeight } from "../main-features/appearance/height-animation.js";

// Constants and configuration

let lijnDataKleuren;

// Delay between the card animations so they appear one after another.
const CARD_APPEAR_STAGGER_MS = 75;

// Lists are only shown once every line number and color is in, so these
// requests run in parallel. Capped so a halte search (up to 5 haltes with 5
// lines each) doesn't fire dozens of requests at the De Lijn API at once.
const MAX_PARALLEL_REQUESTS = 4;

// Utility functions
function calculateTimeUntilDepartureInMins(ETA) {
  const currentDate = new Date();
  return Math.round((ETA - currentDate) / 1000 / 60);
}

function getHexByCode(code) {
  // Sample data in previews gives the colors directly.
  if (typeof code === "string" && code.startsWith("#")) return code;
  const color = lijnDataKleuren?.kleuren?.find((color) => color.code === code);
  return color ? "#" + color.hex : null;
}

function getHalteDirections(delijnDirectionsData) {
  let delijnDirectionsArray = [];
  delijnDirectionsData.forEach((lijn) => {
    let description = lijn.omschrijving.split("-");
    let descriptionEndStop = description[description.length - 1];
    descriptionEndStop = descriptionEndStop.replace(")", "").replace("(", "");
    if (
      !delijnDirectionsArray.includes(descriptionEndStop) &&
      delijnDirectionsArray.length < 3
    ) {
      delijnDirectionsArray.push(descriptionEndStop);
    }
  });
  return delijnDirectionsArray.join(", ");
}

function setCardAppear(card, appearIndex) {
  if (appearIndex === null) {
    card.style.animation = "none";
  } else {
    card.style.animationDelay = `${appearIndex * CARD_APPEAR_STAGGER_MS}ms`;
    appearOnce(card);
  }
}

// Data fetching functions
let activeRequests = 0;
const waitingRequests = [];

async function fetchDelijnData(url) {
  if (activeRequests < MAX_PARALLEL_REQUESTS) {
    activeRequests++;
  } else {
    // The finishing request hands its slot over, see below.
    await new Promise((resolve) => waitingRequests.push(resolve));
  }
  try {
    return await browser.runtime.sendMessage({
      action: "fetchDelijnData",
      url: url,
    });
  } finally {
    const next = waitingRequests.shift();
    if (next) next();
    else activeRequests--;
  }
}

// A line's public number and colors never change, so they're fetched once per
// page load and shared by every card that shows the line.
const lijnInfoCache = new Map();

function getLijnInfo(entiteitnummer, lijnnummer) {
  const key = `${entiteitnummer}_${lijnnummer}`;
  let lijnInfo = lijnInfoCache.get(key);
  if (!lijnInfo) {
    lijnInfo = fetchLijnInfo(entiteitnummer, lijnnummer);
    lijnInfoCache.set(key, lijnInfo);
    // Don't cache failures, the next render tries again.
    lijnInfo.catch(() => lijnInfoCache.delete(key));
  }
  return lijnInfo;
}

async function fetchLijnInfo(entiteitnummer, lijnnummer) {
  const lijnUrl = `https://api.delijn.be/DLKernOpenData/api/v1/lijnen/${entiteitnummer}/${lijnnummer}`;
  const [lijnData, lijnColors] = await Promise.all([
    fetchDelijnData(lijnUrl),
    fetchDelijnData(`${lijnUrl}/lijnkleuren`),
  ]);
  if (!lijnData?.lijnnummerPubliek) {
    throw new Error(`No data for lijn ${entiteitnummer}/${lijnnummer}`);
  }
  return {
    publicNumber: lijnData.lijnnummerPubliek,
    colors: lijnColors?.achtergrond
      ? {
          background: lijnColors.achtergrond.code,
          border: lijnColors.achtergrondRand?.code,
          foreground: lijnColors.voorgrond?.code,
        }
      : null,
  };
}

// Resolves to null when the line info couldn't be loaded.
async function getLijnInfoOrNull(entiteitnummer, lijnnummer) {
  try {
    return await getLijnInfo(entiteitnummer, lijnnummer);
  } catch (error) {
    console.error("Failed to fetch lijn data:", error);
    return null;
  }
}

function applyLijnInfo(lijnNumberElement, lijnInfo, monochrome) {
  lijnNumberElement.textContent = lijnInfo.publicNumber;
  if (monochrome || !lijnInfo.colors) return;
  lijnNumberElement.style.backgroundColor = getHexByCode(
    lijnInfo.colors.background
  );
  lijnNumberElement.style.borderColor = getHexByCode(lijnInfo.colors.border);
  lijnNumberElement.style.color = getHexByCode(lijnInfo.colors.foreground);
}

// Display functions
async function createHalteDoorkomst(doorkomst, monochrome, appearIndex) {
  // Falls back to the internal line number without colors.
  const lijnInfo = await getLijnInfoOrNull(
    doorkomst.entiteitnummer,
    doorkomst.lijnnummer
  );
  return renderHalteDoorkomst(doorkomst, lijnInfo, monochrome, appearIndex);
}

// Builds a departure card. Pure, shared with the preview.
function renderHalteDoorkomst(doorkomst, lijnInfo, monochrome, appearIndex) {
  const lijnnummer = doorkomst.lijnnummer;
  const destination = doorkomst.bestemming;

  const originalETA = new Date(doorkomst.dienstregelingTijdstip);
  let ETA = originalETA;
  let predictionStatuses = doorkomst.predictionStatussen;
  let timeUntilDeparture;
  let arrivalTimeDeviation;

  const lijnCard = document.createElement("div");
  lijnCard.classList.add("lijnCard");
  setCardAppear(lijnCard, appearIndex);

  if (predictionStatuses.includes("GESCHRAPT")) {
    lijnCard.classList.add("lijnCardCancelled");
    timeUntilDeparture = "Cancelled";
    arrivalTimeDeviation = "";
  } else if (predictionStatuses.includes("GEENREALTIME")) {
    lijnCard.classList.add("lijnCardNoData");
    timeUntilDeparture = calculateTimeUntilDepartureInMins(ETA);
    timeUntilDeparture =
      timeUntilDeparture < 1 ? "Now" : `${timeUntilDeparture} Min.`;
    arrivalTimeDeviation = "No data";
  } else if (predictionStatuses.includes("REALTIME")) {
    if (doorkomst["real-timeTijdstip"] != null) {
      ETA = new Date(doorkomst["real-timeTijdstip"]);
    }
    arrivalTimeDeviation = Math.round((ETA - originalETA) / 1000 / 60);
    arrivalTimeDeviation =
      arrivalTimeDeviation === 0
        ? "On time"
        : arrivalTimeDeviation > 0
          ? `+${arrivalTimeDeviation}`
          : arrivalTimeDeviation;
    timeUntilDeparture = calculateTimeUntilDepartureInMins(ETA);
    timeUntilDeparture =
      timeUntilDeparture < 1 ? "Now" : `${timeUntilDeparture} Min.`;
  }

  const lijnCardTop = document.createElement("div");
  lijnCardTop.classList.add("lijnCardTop");

  const lijnNumberElement = document.createElement("span");
  lijnNumberElement.classList.add("lijnNumber");
  lijnNumberElement.textContent = lijnnummer;

  const lijnDestinationElement = document.createElement("span");
  lijnDestinationElement.classList.add("lijnDestination");
  if (destination.length > 15) {
    lijnDestinationElement.classList.add("lijnDestinationLong");
  }
  lijnDestinationElement.textContent = destination;

  lijnCardTop.appendChild(lijnNumberElement);
  lijnCardTop.appendChild(lijnDestinationElement);

  const arrivalTimeDeviationElement = document.createElement("span");
  arrivalTimeDeviationElement.classList.add("arrivalTimeDeviation");
  arrivalTimeDeviationElement.textContent = arrivalTimeDeviation;

  const lijnCardBottom = document.createElement("div");
  lijnCardBottom.classList.add("lijnCardBottom");

  const time = document.createElement("span");
  time.classList.add("time");
  time.textContent = `${ETA.getHours()}:${ETA.getMinutes()
    .toString()
    .padStart(2, "0")}`;

  const timeUntilDepartureElement = document.createElement("span");
  timeUntilDepartureElement.classList.add("timeUntilDeparture");
  timeUntilDepartureElement.textContent = timeUntilDeparture;

  lijnCardBottom.appendChild(time);
  lijnCardBottom.appendChild(timeUntilDepartureElement);

  lijnCard.appendChild(lijnCardTop);
  lijnCard.appendChild(arrivalTimeDeviationElement);
  lijnCard.appendChild(lijnCardBottom);

  if (lijnInfo) applyLijnInfo(lijnNumberElement, lijnInfo, monochrome);

  return lijnCard;
}

function createDelijnAttest() {
  const delijnAttestElement = document.createElement("a");
  delijnAttestElement.classList.add("delijnAttest");
  delijnAttestElement.target = "_blank";
  delijnAttestElement.rel = "noopener noreferrer";
  let specialChance = randomChance(1 / 12);
  delijnAttestElement.href = specialChance
    ? "https://www.coolblue.be/nl/koffiezetapparaten/koffiezetapparaten-voor-latte-macchiato"
    : "https://www.delijn.be/nl/contact/attest-aanvraag/";
  delijnAttestElement.innerText = specialChance ? "Latte?" : "Late?";
  return delijnAttestElement;
}

class DelijnWidget extends WidgetBase {
  override get displayName() {
    return "De Lijn";
  }

  override get category() {
    return "travel" as const;
  }

  override get description() {
    return "Vertrektijden van bussen en trams aan je halte.";
  }

  override get keywords() {
    return ["bus", "tram", "halte", "vertrek", "stop", "departures"];
  }

  override get icon() {
    return widgetBusIcon;
  }

  constructor() {
    super();
    this.searchResultLimit = 5;
    this.currentHalteOptionsAbortController = null;
    this.currentDoorkomstenAbortController = null;
    this.elements = {
      topContainer: null,
      searchInput: null,
      searchButton: null,
      bottomContainer: null,
      infoContainer: null,
    };
  }

  defaultSettings() {
    return {
      maxBusses: 5,
      monochrome: false,
      halte: { nummer: null, entiteit: null },
    };
  }

  get frameClasses() {
    return ["smpp-widget-transparent"];
  }

  async createContent() {
    this.initializeHTML();
    this.initializeData();
    return this.container;
  }

  async onSettingsChange() {
    if (this.currentDoorkomstenAbortController) {
      this.currentDoorkomstenAbortController.abort();
    }
    this.initializeData();
  }

  // The search bar and an empty list, shared by the widget and its preview.
  buildShell() {
    const container = document.createElement("div");
    container.classList.add("delijncontainer");

    const topContainer = document.createElement("div");
    topContainer.classList.add("delijnTopContainer");

    const searchInput = document.createElement("input");
    searchInput.classList.add("popupinput");
    searchInput.classList.add("halteInput");
    searchInput.spellcheck = false;

    const searchButton = document.createElement("button");
    searchButton.classList.add("delijnSearchButton");
    searchButton.innerHTML = searchButtonSvg;

    const bottomContainer = document.createElement("div");
    bottomContainer.classList.add("delijnBottomContainer");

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

    this.elements.searchInput.addEventListener("keyup", (event) => {
      if (event.key === "Enter") this.handleHalteSearch();
    });
    this.elements.searchButton.addEventListener("click", () =>
      this.handleHalteSearch()
    );

    this.displayInfo("Loading...");
  }

  async displayLijnenBasedOnHalte() {
    // Abort previous request if any
    if (this.currentDoorkomstenAbortController) {
      this.currentDoorkomstenAbortController.abort();
    }

    // Create new abort controller for this request
    this.currentDoorkomstenAbortController = new AbortController();
    const signal = this.currentDoorkomstenAbortController.signal;

    this.showMessage("Loading...");

    let delijnData;

    try {
      delijnData = await fetchDelijnData(
        `https://api.delijn.be/DLKernOpenData/api/v1/haltes/${this.settings.halte.entiteit}/${this.settings.halte.nummer}/real-time?maxAantalDoorkomsten=${this.settings.maxBusses}`
      );
    } catch (error) {
      this.showMessage("Er liep iets mis: " + error);
      console.error(error);
      return;
    }

    if (signal.aborted) return;

    if (!delijnData?.halteDoorkomsten?.[0]) {
      this.showMessage(
        "Er zijn momenteel geen bussen beschikbaar voor deze halte."
      );
      return;
    } else if (delijnData.halteDoorkomsten[0].doorkomsten.length < 1) {
      this.showMessage("Er zijn momenteel geen vertrekkende bussen");
      return;
    }

    let sortedDoorkomsten = delijnData.halteDoorkomsten[0].doorkomsten.sort(
      (a, b) => {
        const timeA = new Date(
          a["real-timeTijdstip"] || a.dienstregelingTijdstip
        );
        const timeB = new Date(
          b["real-timeTijdstip"] || b.dienstregelingTijdstip
        );
        return timeA - timeB;
      }
    );

    // Build every card (line numbers and colors included) before showing
    // anything, so the container can animate straight to its final height.
    const cards = await Promise.all(
      sortedDoorkomsten.map((doorkomst, i) =>
        createHalteDoorkomst(doorkomst, this.settings.monochrome, i)
      )
    );
    if (signal.aborted) return;

    this.setBottomContent([...cards, createDelijnAttest()]);
  }

  async initializeData() {
    lijnDataKleuren = await browser.runtime.sendMessage({
      action: "getDelijnColorData",
    });
    if (this.settings.halte.nummer == null) {
      this.showMessage("Zoek een halte");
    } else {
      await this.displayLijnenBasedOnHalte();
    }
  }

  setLoadingState(isLoading) {
    if (isLoading) {
      this.elements.searchButton.innerHTML = loadingSpinnerSvg;
      this.elements.searchButton.disabled = true;
      this.elements.searchButton.classList.add("loading");
    } else {
      this.elements.searchButton.innerHTML = searchButtonSvg;
      this.elements.searchButton.disabled = false;
      this.elements.searchButton.classList.remove("loading");
    }
  }

  async handleHalteSearch() {
    const searchQuery = this.elements.searchInput.value;
    this.searchResultLimit = 5;

    // The current content stays until the results are ready, then the
    // container animates straight to its new size.
    if (!searchQuery) {
      this.showMessage("Gelieve een halte te kiezen.");
      return;
    }

    this.setLoadingState(true);
    await this.showHalteOptions(searchQuery);
    this.setLoadingState(false);
  }

  async showHalteOptions(searchQuery) {
    if (this.currentHalteOptionsAbortController) {
      this.currentHalteOptionsAbortController.abort();
    }

    this.currentHalteOptionsAbortController = new AbortController();
    const signal = this.currentHalteOptionsAbortController.signal;

    let delijnHaltesData;
    try {
      delijnHaltesData = await fetchDelijnData(
        `https://api.delijn.be/DLZoekOpenData/v1/zoek/haltes/${searchQuery}?maxAantalHits=${this.searchResultLimit}`
      );
    } catch (error) {
      if (signal.aborted) return;
      this.showMessage("Er liep iets mis: " + error);
      return;
    }

    if (signal.aborted) return;

    if (!delijnHaltesData?.haltes?.length) {
      this.showMessage("Geen zoekresultaten");
      return;
    }

    const halteSleutels = delijnHaltesData.haltes
      .map((halte) => `${halte.entiteitnummer}_${halte.haltenummer}`)
      .join("_");

    let delijnHaltesLijnrichtingenData;
    try {
      delijnHaltesLijnrichtingenData = await fetchDelijnData(
        `https://api.delijn.be/DLKernOpenData/api/v1/haltes/lijst/${halteSleutels}/lijnrichtingen`
      );
    } catch (error) {
      if (signal.aborted) return;
      this.showMessage("Er liep iets mis: " + error);
      return;
    }

    if (signal.aborted) return;

    delijnHaltesLijnrichtingenData.halteLijnrichtingen.forEach((halte, i) => {
      halte.halte.omschrijving = delijnHaltesData.haltes[i].omschrijving;
    });

    // The search returns all hits up to the limit, after "Meer" only the new
    // ones are added below the haltes that are already shown.
    const startIndex = this.searchResultLimit - 5;
    const results =
      delijnHaltesLijnrichtingenData.halteLijnrichtingen.slice(startIndex);

    // Build every card (line numbers and colors included) before showing
    // anything, so the container can animate straight to its final height.
    let cards;
    try {
      cards = await Promise.all(
        results.map((halte, i) => this.createHalteOption(halte, i))
      );
    } catch (error) {
      if (signal.aborted) return;
      this.showMessage("Er liep iets mis: " + error);
      console.error(error);
      return;
    }
    if (signal.aborted) return;

    if (delijnHaltesData.aantalHits > this.searchResultLimit) {
      cards.push(this.createShowMoreHaltesButton());
    }

    if (startIndex > 0) {
      const bottomContainer = this.elements.bottomContainer;
      animateHeight(bottomContainer, () => {
        bottomContainer.querySelector(".showMoreHaltesButton")?.remove();
        bottomContainer.append(...cards);
      });
    } else {
      this.setBottomContent(cards);
    }
  }

  async createHalteOption(halte, appearIndex) {
    const halteLijnCard = document.createElement("div");
    halteLijnCard.dataset.entiteitnummer = halte.halte.entiteitnummer;
    halteLijnCard.dataset.haltenummer = halte.halte.haltenummer;
    halteLijnCard.classList.add("lijnCard", "lijnCardHalte");
    setCardAppear(halteLijnCard, appearIndex);

    const title = document.createElement("h3");
    title.classList.add("halteTitle");
    title.textContent = halte.halte.omschrijving;

    const directions = document.createElement("div");
    directions.classList.add("halteDirections");
    directions.textContent =
      "Naar: " + getHalteDirections(halte.lijnrichtingen);

    const lijnenContainer = document.createElement("div");
    lijnenContainer.classList.add("halteLijnen");

    halteLijnCard.append(title, directions, lijnenContainer);

    const lijnrichtingen = halte.lijnrichtingen.slice(0, 5);
    const lijnInfos = await Promise.all(
      lijnrichtingen.map((lijnrichting) =>
        getLijnInfoOrNull(lijnrichting.entiteitnummer, lijnrichting.lijnnummer)
      )
    );

    // Several directions can share a public line number, show it once.
    const shownLijnen = [];
    lijnrichtingen.forEach((lijnrichting, i) => {
      const lijnInfo = lijnInfos[i];
      if (!lijnInfo || shownLijnen.includes(lijnInfo.publicNumber)) return;
      shownLijnen.push(lijnInfo.publicNumber);

      const lijn = document.createElement("span");
      lijn.classList.add("lijnNumber", "halteLijnNumber");
      lijn.dataset.entiteitnummer = lijnrichting.entiteitnummer;
      lijn.dataset.lijnnummer = lijnrichting.lijnnummer;
      applyLijnInfo(lijn, lijnInfo, this.settings.monochrome);
      lijnenContainer.append(lijn);
    });

    halteLijnCard.addEventListener("click", (event) => {
      this.choseThisHalte(event.currentTarget);
    });

    return halteLijnCard;
  }

  async choseThisHalte(halteElement) {
    this.currentHalteOptionsAbortController?.abort();
    this.setSetting("halte", {
      entiteit: halteElement.dataset.entiteitnummer,
      nummer: halteElement.dataset.haltenummer,
    });
  }

  createShowMoreHaltesButton() {
    const showMoreButton = document.createElement("button");
    showMoreButton.classList.add("showMoreHaltesButton");
    showMoreButton.innerText = "Meer";
    showMoreButton.addEventListener("click", () => {
      this.searchResultLimit += 5;
      // Removed once the new haltes are in, in the same height animation.
      showMoreButton.disabled = true;
      this.setLoadingState(true);
      this.showHalteOptions(this.elements.searchInput.value).finally(() => {
        this.setLoadingState(false);
      });
    });
    return showMoreButton;
  }

  createInfoElement() {
    if (!this.elements.infoContainer) {
      this.elements.infoContainer = document.createElement("div");
      this.elements.infoContainer.classList.add(
        "delijnInfoContainer",
        "delijnInfoContainerVisible"
      );
      this.elements.bottomContainer.appendChild(this.elements.infoContainer);
    }
    return this.elements.infoContainer;
  }

  displayInfo(info) {
    const infoContainer = this.createInfoElement();
    if (info) infoContainer.innerText = info;
    infoContainer.classList.add("delijnInfoContainerVisible");
    infoContainer.classList.remove("delijnInfoContainerHidden");
  }

  hideInfo() {
    const infoContainer = this.createInfoElement();
    infoContainer.classList.add("delijnInfoContainerHidden");
    infoContainer.classList.remove("delijnInfoContainerVisible");
  }

  // Replaces everything below the search bar with `content` and animates the
  // container to its new height.
  setBottomContent(content) {
    const bottomContainer = this.elements.bottomContainer;
    animateHeight(bottomContainer, () => {
      const infoContainer = this.createInfoElement();
      this.hideInfo();
      bottomContainer.replaceChildren(infoContainer, ...content);
    });
  }

  // Replaces everything below the search bar with a message.
  showMessage(message) {
    const bottomContainer = this.elements.bottomContainer;
    animateHeight(bottomContainer, () => {
      bottomContainer.replaceChildren(this.createInfoElement());
      this.displayInfo(message);
    });
  }

  // A stop with three sample departures, rendered like real ones.
  createPreview() {
    const { container, searchInput, bottomContainer } = this.buildShell();
    searchInput.value = "Leuven Station";
    const inMinutes = (minutes) =>
      new Date(Date.now() + minutes * 60_000).toISOString();
    const departures = [
      {
        lijn: {
          publicNumber: "2",
          colors: {
            background: "#e3007a",
            border: "#e3007a",
            foreground: "#ffffff",
          },
        },
        doorkomst: {
          lijnnummer: "2",
          bestemming: "Kessel-Lo",
          dienstregelingTijdstip: inMinutes(3),
          "real-timeTijdstip": inMinutes(3),
          predictionStatussen: ["REALTIME"],
        },
      },
      {
        lijn: {
          publicNumber: "3",
          colors: {
            background: "#ffdd00",
            border: "#ffdd00",
            foreground: "#000000",
          },
        },
        doorkomst: {
          lijnnummer: "3",
          bestemming: "Gasthuisberg",
          dienstregelingTijdstip: inMinutes(6),
          "real-timeTijdstip": inMinutes(8),
          predictionStatussen: ["REALTIME"],
        },
      },
      {
        lijn: {
          publicNumber: "600",
          colors: {
            background: "#0074bd",
            border: "#0074bd",
            foreground: "#ffffff",
          },
        },
        doorkomst: {
          lijnnummer: "600",
          bestemming: "Heverlee Campus",
          dienstregelingTijdstip: inMinutes(14),
          predictionStatussen: ["GEENREALTIME"],
        },
      },
    ];
    bottomContainer.append(
      ...departures.map(({ lijn, doorkomst }) =>
        renderHalteDoorkomst(doorkomst, lijn, false, null)
      )
    );
    return container;
  }
}

registerWidget(new DelijnWidget());
