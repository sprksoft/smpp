// @ts-nocheck
import { dmenu, dmenuConfig } from "./dmenu.js";
import { getDMenuOptionsForSettings, dmenuEditConfig } from "./config.js";
import { clearAllData } from "../../fixes-utils/utils.js";
import { openGlobalChat } from "../globalchat.js";
import { resetPlant } from "../../widgets/plant.js";
import { openURL, browser } from "../../common/utils.ts";
import { showPopup } from "../../common/popup.ts";
import { getCourseOptions } from "./course-options.js";
import {
  FREQUENT_LIMIT,
  decayedScore,
  loadUsage,
  placeKeyFor,
  rankFrequent,
  recordUse,
  saveOrder,
} from "./usage.js";

const UNTRACKED_COMMANDS = [
  "unbloat",
  "clearsettings",
  "quick remove",
  "breakdmenu",
  "reset plant",
  "remove current theme",
];

function loadGoogleFont(family: string) {
  const href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

let quicks = [];
let links = [];
let vakken = [];
let goto_items = [];
let favoriteKeys = [];

function normalizeQuick(quick) {
  return {
    name: quick.name.toLowerCase(),
    url: quick.url,
    favorite: quick.favorite ?? false,
  };
}

function makeFavoriteKey(kind, value) {
  return `${kind}:${value.toLowerCase()}`;
}

function isFavoriteKey(favoriteKey) {
  return favoriteKeys.includes(favoriteKey);
}

async function loadFavoriteKeys() {
  const loadedFavoriteKeys = await browser.runtime.sendMessage({
    action: "getSetting",
    name: "other.quickFavorites",
  });
  favoriteKeys = Array.isArray(loadedFavoriteKeys)
    ? loadedFavoriteKeys.map((key) => String(key).toLowerCase())
    : [];
}

async function saveFavoriteKeys() {
  await browser.runtime.sendMessage({
    action: "setSetting",
    name: "other.quickFavorites",
    data: favoriteKeys,
  });
}

function setFavoriteKey(favoriteKey, nextFavorite) {
  const normalizedKey = favoriteKey.toLowerCase();
  const hasKey = favoriteKeys.includes(normalizedKey);

  if (nextFavorite && !hasKey) {
    favoriteKeys.push(normalizedKey);
  }

  if (!nextFavorite && hasKey) {
    favoriteKeys = favoriteKeys.filter((key) => key != normalizedKey);
  }

  void saveFavoriteKeys();
}

function createQuickMenuItem(kind, value, meta, extra = {}) {
  const favoriteKey = makeFavoriteKey(kind, value);
  const favorite = isFavoriteKey(favoriteKey);
  const extraFavoriteToggle = extra.onFavoriteToggle;
  return {
    ...extra,
    kind,
    value,
    meta,
    favorite,
    favoriteKey,
    onFavoriteToggle: (nextFavorite) => {
      setFavoriteKey(favoriteKey, nextFavorite);
      if (typeof extraFavoriteToggle == "function") {
        extraFavoriteToggle(nextFavorite);
      }
    },
  };
}

let linksLoaded = false;
let vakkenLoaded = false;

async function ensureQuickData() {
  scrape_goto();
  const tasks = [];
  if (!linksLoaded) {
    linksLoaded = true;
    tasks.push(
      fetch_links().catch(() => {
        linksLoaded = false;
      })
    );
  }
  if (!vakkenLoaded) {
    vakkenLoaded = true;
    tasks.push(
      fetch_vakken().catch(() => {
        vakkenLoaded = false;
      })
    );
  }
  await Promise.all(tasks);
}

function quick_cmd_list() {
  let cmd_list = [];
  for (let quick of quicks) {
    cmd_list.push(
      createQuickMenuItem("quick", quick.name, quick.url, {
        url: quick.url,
      })
    );
  }
  return cmd_list;
}

function add_quick(name, url, favorite = undefined) {
  let quick = {
    name: name.toLowerCase(),
    url: url,
    favorite: favorite ?? false,
  };
  for (let i = 0; i < quicks.length; i++) {
    if (quicks[i].name == name) {
      quick.favorite = favorite ?? quicks[i].favorite ?? false;
      quicks[i] = quick;
      quick_save();
      return;
    }
  }
  quicks.push(quick);
  quick_save();
}
function set_quick_favorite(name, favorite) {
  for (let i = 0; i < quicks.length; i++) {
    if (quicks[i].name == name) {
      quicks[i].favorite = favorite;
      quick_save();
      return;
    }
  }
}
function remove_quick(name) {
  for (let i = 0; i < quicks.length; i++) {
    if (quicks[i].name == name) {
      quicks.splice(i, 1);
      quick_save();
      return;
    }
  }
}

export async function quickLoad() {
  await loadFavoriteKeys();
  const loadedQuicks = await browser.runtime.sendMessage({
    action: "getSetting",
    name: "other.quicks",
  });
  if (!loadedQuicks || Object.keys(loadedQuicks).length === 0) {
    quicks = [];
    return [];
  }
  quicks = loadedQuicks.map(normalizeQuick);
  const migratedFavoriteKeys = quicks
    .filter((quick) => quick.favorite)
    .map((quick) => makeFavoriteKey("quick", quick.name));
  const mergedFavoriteKeys = [
    ...new Set([...favoriteKeys, ...migratedFavoriteKeys]),
  ];
  if (mergedFavoriteKeys.length !== favoriteKeys.length) {
    favoriteKeys = mergedFavoriteKeys;
    await saveFavoriteKeys();
  }
  quicks = quicks.map((quick) => ({
    ...quick,
    favorite: isFavoriteKey(makeFavoriteKey("quick", quick.name)),
  }));
  return quicks;
}

async function quick_save() {
  await browser.runtime.sendMessage({
    action: "setSetting",
    name: "other.quicks",
    data: quicks,
  });
}

export function getQuicks() {
  return quicks.map((quick) => ({ ...quick }));
}

export async function addQuick(name, url) {
  const cleanName = String(name).trim().toLowerCase();
  let cleanUrl = String(url).trim();
  if (!cleanUrl) {
    return;
  }
  if (!cleanUrl.startsWith("http")) {
    cleanUrl = "https://" + cleanUrl;
  }
  for (let i = 0; i < quicks.length; i++) {
    if (quicks[i].name == cleanName) {
      quicks[i] = {
        name: cleanName,
        url: cleanUrl,
        favorite: quicks[i].favorite ?? false,
      };
      await quick_save();
      return;
    }
  }
  quicks.push({ name: cleanName, url: cleanUrl, favorite: false });
  await quick_save();
}

export async function removeQuick(name) {
  const cleanName = String(name).trim().toLowerCase();
  quicks = quicks.filter((quick) => quick.name != cleanName);
  await quick_save();
}

function add_quick_interactive() {
  let cmd_list = quick_cmd_list();
  dmenu(
    cmd_list,
    function (name, shift) {
      let value_list = [];
      for (let i = 0; i < quicks.length; i++) {
        if (quicks[i].name == name) {
          value_list = [{ value: quicks[i].url }];
          break;
        }
      }
      dmenu(
        value_list,
        function (value, shift) {
          if (!value.startsWith("http")) {
            value = "https://" + value;
          }
          add_quick(name, value);
        },
        "value:"
      );
    },
    "name:"
  );
}

function remove_quick_interactive() {
  let cmd_list = quick_cmd_list();
  dmenu(
    cmd_list,
    function (name, shift) {
      remove_quick(name);
    },
    "name:"
  );
}

async function fetch_links() {
  links = [];
  let response = await fetch("/links/api/v1/");
  const contentType = response.headers.get("content-type");
  if (response.ok && contentType && contentType.includes("application/json")) {
    let response_data = await response.json();
    for (let i = 0; i < response_data.length; i++) {
      links.push({
        url: response_data[i].url,
        value: response_data[i].name.toLowerCase().replace(/\s+/g, " ").trim(),
        meta: response_data[i].url,
      });
    }
  } else {
    console.error("Fetching links failed (" + response.status + " http code)");
    links = [];
  }
}

async function fetch_vakken() {
  vakken = [];
  let response = await fetch("/Topnav/getCourseConfig");
  const contentType = response.headers.get("content-type");
  if (response.ok && contentType && contentType.includes("application/json")) {
    let response_data = await response.json();
    for (let i = 0; i < response_data.own.length; i++) {
      let vak = response_data.own[i];
      vakken.push({
        url: vak.url,
        value: vak.name.toLowerCase().replace(/\s+/g, " ").trim(),
        meta: vak.descr,
      });
    }
  } else {
    console.error("Fetching vakken failed (" + response.status + " http code)");
    vakken = [];
  }
}

function scrape_goto() {
  goto_items = [];
  let goto_items_html = document.querySelectorAll(".js-shortcuts-container a");
  for (let i = 0; i < goto_items_html.length; i++) {
    const item = goto_items_html[i];
    let path = item.href;
    try {
      path = new URL(item.href).pathname || item.href;
    } catch {}
    goto_items.push({
      url: item.href,
      value: item.innerText.toLowerCase().replace(/\s+/g, " ").trim(),
      meta: path,
    });
  }
}

export function unbloat() {
  document.body.innerHTML = "";
}

function applyUsage(items, usage) {
  const now = Date.now();
  const scores = new Map();
  for (const item of items) {
    const key = item.favoriteKey;
    if (!key) continue;
    if (item.kind == "cmd" && UNTRACKED_COMMANDS.includes(item.value)) continue;
    item.onUse = () => recordUse(key);
    let score = decayedScore(usage.entries[key], now);
    if (item.kind == "goto" || item.kind == "vak") {
      const place = placeKeyFor(item.url, location.href);
      if (place) score += decayedScore(usage.entries[place], now);
    }
    item.usage = score;
    if (!item.favorite) {
      scores.set(key, Math.max(score, scores.get(key) ?? 0));
    }
  }
  const order = rankFrequent(scores, usage.order);
  if (order.join("\n") != usage.order.join("\n")) saveOrder(order);
  const top = order.slice(0, FREQUENT_LIMIT);
  for (const item of items) {
    const rank = top.indexOf(item.favoriteKey);
    if (rank != -1 && !item.favorite) item.frequentRank = rank;
  }
}

export async function do_qm(opener = "") {
  const [usage] = await Promise.all([
    loadUsage(),
    loadFavoriteKeys(),
    ensureQuickData(),
  ]);

  let cmd_list = [
    ...quick_cmd_list(),
    ...goto_items.map((item) =>
      createQuickMenuItem("goto", item.value, item.meta, { url: item.url })
    ),
    ...vakken.map((item) =>
      createQuickMenuItem("vak", item.value, item.meta, {
        url: item.url,
        loadChildren: () => getCourseOptions(item.url),
      })
    ),
    ...links.map((item) =>
      createQuickMenuItem("link", item.value, item.meta, { url: item.url })
    ),
    createQuickMenuItem("cmd", "home", "Ga naar de startpagina"),
    createQuickMenuItem("cmd", "quick add", "Voeg een quick toe"),
    createQuickMenuItem("cmd", "quick remove", "Verwijder een quick"),
    createQuickMenuItem("cmd", "unbloat", "Wis de hele pagina"),
    createQuickMenuItem("cmd", "config", "Bewerk de instellingen"),
    createQuickMenuItem("cmd", "clearsettings", "Wis alle SMPP-data"),
    createQuickMenuItem("cmd", "discord", "Open de SMPP-Discord"),
    createQuickMenuItem("cmd", "dizzy", "Laat alles draaien"),
    createQuickMenuItem("cmd", "breakdmenu", "Zet de match-scores uit"),
    createQuickMenuItem("cmd", "glass", "Zet glas-modus aan"),
    createQuickMenuItem("cmd", "ridge", "Zet ridge-modus aan"),
    createQuickMenuItem("cmd", "reset plant", "Herstart de plant"),
    createQuickMenuItem(
      "cmd",
      "remove current theme",
      "Verwijder het huidige thema"
    ),
    createQuickMenuItem("cmd", "posh text", "Chique lettertype aanzetten"),
    createQuickMenuItem("cmd", "funny text", "Grappig lettertype aanzetten"),
  ];

  if (dmenuConfig.toplevelConfig) {
    cmd_list = cmd_list.concat(await getDMenuOptionsForSettings(true));
  }

  applyUsage(cmd_list, usage);

  dmenu(
    cmd_list,
    async function (cmd, _shift, item) {
      if (item?.onAccept) {
        item.onAccept();
        return;
      }
      switch (cmd) {
        case "unbloat":
          unbloat();
          return;
        case "breakdmenu":
          await browser.runtime.sendMessage({
            action: "setSetting",
            name: "other.dmenu",
            data: {
              itemScore: false,
            },
          });
          return;
        case "config":
          dmenu(
            await getDMenuOptionsForSettings(false),
            function (cmd, shift) {
              dmenuEditConfig(cmd);
            },
            "config: "
          );
          return;
        case "quick add":
          add_quick_interactive();
          return;
        case "quick remove":
          remove_quick_interactive();
          return;
        case "discord":
          openURL("https://discord.com/invite/A77xPC9qdW");
          return;
        case "home":
          openURL("/");
          return;
        case "clearsettings":
          showPopup({
            title: "Alle SMPP-data wissen?",
            message:
              "Al je instellingen, thema's, widgets, quicks en andere Smartschool++-gegevens worden verwijderd. Dit kan je niet ongedaan maken.",
            confirmText: "Alles wissen",
            cancelText: "Annuleren",
          }).then((result) => {
            if (result.confirmed) clearAllData();
          });
          return;
        case "ridge":
          document.body.classList.add("ridge");
          return;
        case "glass":
          document.body.classList.add("glass");
          return;
        case "gcbeta":
          openGlobalChat(null, true);
          return;
        case "dizzy":
          const styleEl = document.createElement("style");
          styleEl.innerText = `
                              *{
                                transition: transform 10s !important;
                              }
                              *:hover{
                                transform: rotate(360deg) !important;
                              }`;
          document.body.appendChild(styleEl);
          return;
        case "reset plant":
          resetPlant();
          return;
        case "remove current theme":
          let data = await browser.runtime.sendMessage({
            action: "getSettingsData",
          });
          await browser.runtime.sendMessage({
            action: "removeCustomTheme",
            id: data.appearance.theme,
          });
          break;
        case "posh text":
          loadGoogleFont("Monsieur+La+Doulaise");
          document.body.style.setProperty(
            "--font-family",
            `"Monsieur La Doulaise", "Montserrat", "Trebuchet MS", sans-serif`
          );
          break;
        case "funny text":
          loadGoogleFont(
            "Comic+Neue:ital,wght@0,300;0,400;0,700;1,300;1,400;1,700"
          );
          document.body.style.setProperty(
            "--font-family",
            `"Comic Neue", "Montserrat", "Trebuchet MS", sans-serif`
          );
        default:
          break;
      }
      if (cmd.startsWith("config.")) {
        dmenuEditConfig(cmd);
      }

      for (let i = 0; i < quicks.length; i++) {
        const quick = quicks[i];
        if (quick.name == cmd) {
          openURL(quick.url, true);
          return;
        }
      }
      for (let i = 0; i < links.length; i++) {
        if (links[i].value == cmd) {
          openURL(links[i].url, true);
        }
      }
      for (let i = 0; i < goto_items.length; i++) {
        if (goto_items[i].value == cmd) {
          openURL(goto_items[i].url);
        }
      }
      for (let i = 0; i < vakken.length; i++) {
        if (vakken[i].value == cmd) {
          openURL(vakken[i].url);
        }
      }
    },
    "",
    (opener = opener)
  );
}
