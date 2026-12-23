// @ts-nocheck
import { keybinds } from "./main.js";
import { do_qm } from "./quick-menu/quick.js";
import { openSettingsWindow } from "./settings/main-settings.js";
import { openGlobalChat } from "./globalchat.js";
import {
  widgetEditMode,
  widgetEditModeInit,
  setEditMode,
} from "../widgets/widgets.js";
import { toggleTray } from "../widgets/widget-tray.js";
import {
  consumeEscapeKeyup,
  isCommandBarOpen,
  openCommandBar,
} from "../widgets/widget-command-bar.js";

export type Keybind = Uppercase<string> | symbol | "None" | "Space";

document.addEventListener("keyup", async (e) => {
  // The command bar closed on this Escape's keydown: that was the top layer,
  // don't also leave edit mode.
  if (e.key === "Escape" && consumeEscapeKeyup()) return;
  if (isCommandBarOpen()) return;
  if (e.target?.tagName === "INPUT") return;
  if (e.target?.tagName === "TEXTAREA") return;
  if (e.target?.isContentEditable) return;
  if (document.getElementById("tinymce")) return;

  const key =
    e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key; // this is so readable i love it

  if (
    (typeof keybinds === "undefined" ||
      !keybinds ||
      Object.keys(keybinds).length === 0) &&
    key === ":"
  ) {
    do_qm("dmenu");
    return;
  }

  // General
  let handled = true;
  switch (key) {
    case keybinds.dmenu:
      do_qm(keybinds.dmenu);
      break;
    case keybinds.settings:
      openSettingsWindow(e);
      break;
    case keybinds.gc:
      openGlobalChat(e);
      break;
    default:
      handled = false;
  }

  // Widget keys: only on the homepage, never with a modifier.
  if (!widgetEditModeInit) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;

  if (key === "Escape" && widgetEditMode) {
    await setEditMode(false);
    return;
  }
  // A key that is also bound above keeps doing only that.
  if (handled) return;

  switch (key) {
    case keybinds.widgetEditMode:
      await setEditMode(true);
      break;
    case keybinds.widgetBag:
      // Space on a focused button presses that button instead.
      if (key === "Space" && e.target?.closest?.("button")) break;
      if (widgetEditMode) toggleTray();
      break;
    case keybinds.widgetSearch:
      openCommandBar();
      break;
  }
});
