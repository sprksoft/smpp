# AGENTS.md

Smartschool++ (SMPP) is a Manifest V3 browser extension (Chrome + Firefox) that adds themes, widgets, games and quality-of-life features to Smartschool (`*.smartschool.be`), the Belgian school platform. Source is TypeScript + plain CSS in `src/`, bundled with esbuild into `extension/`, which is the folder that gets loaded into the browser.

## Commands

```bash
npm install
npm run build   # esbuild bundles src/ -> extension/, then `tsc` type-checks (noEmit)
```

- There are no tests and no linter. `npm run build` must pass (esbuild + `tsc` with no errors). That is the minimum check after every change.
- To try a change, load `extension/` as an unpacked extension: Chrome via `chrome://extensions` → Load unpacked, or Firefox via `about:debugging#/runtime/this-firefox` → Load Temporary Add-on. Then reload a Smartschool page.
- Format with Prettier using `.prettierrc` (2 spaces, double quotes, semicolons, trailing commas `es5`, width 80). PRs that are not formatted are rejected.
- Release packaging (`build/build.py`, `build/ff_build.sh`) copies `extension/` into `build/smpp` and `build/smpp-lite` and zips both. You don't need it for normal development.

## Build output is committed

`extension/index.js`, `extension/background-scripts/index.js`, `extension/smpp.css` and `extension/classic.css` are generated, but they are **checked in**. After you change anything in `src/`, run `npm run build` and commit the regenerated files with your source change. Never edit these four files by hand.

Everything else in `extension/` is hand-maintained and not generated: `manifest.json`, `inject.js`, `theme_sharing_content.js`, `background-scripts/data/*.json` and `media/`.

The extension version lives in `extension/manifest.json`. The `package.json` version is unused.

## Architecture

There are two bundles, which talk to each other through `browser.runtime.sendMessage`:

| Bundle                    | Entry                                        | Role                                                                                                     |
| ------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Content script            | `src/index.ts` → `src/main-features/main.ts` | Runs in every Smartschool frame. Builds all UI.                                                          |
| Background service worker | `src/background-scripts/index.ts`            | Owns `browser.storage.local`, settings, themes, images, external API calls, and stylesheet registration. |

- **Message bus:** the content script sends `{ action: "...", ...args }`. `handleMessage` in `src/background-scripts/index.ts` is one long `if (message.action === ...)` chain. To add a capability, add a branch there and call `sendResponse`. Actions marked `// for migration, NEVER use this!!!` are only for `src/fixes-utils/migration.ts`.
- **Network requests** to third-party APIs (OpenWeather, De Lijn, iRail, theme sharing) go through the background script, not the content script. Validate URLs that come in through messages (see `fetchIRailData`).
- **`browser` global:** import `browser` from `src/common/utils.ts`. It aliases `chrome` on Chromium. Don't use `chrome.*` directly.
- **`inject.js`** runs in the page context to read `window.SMSC.vars` and `postMessage` it back, because content scripts can't see page globals.
- **Import style:** feature modules are imported for their side effects from `main.ts` (`import "../widgets/clock.ts";`), and they register themselves. Relative imports use `.js` or `.ts` extensions (both appear; `moduleResolution: bundler`).

### Settings

- The schema is `extension/background-scripts/data/settings-template.json`. It is **categorized** (`profile`, `appearance`, `topNav`, `other`, ...).
- The defaults are `extension/background-scripts/data/default-settings.json`. They are **flat**: no categories.
- Settings are stored **flat** under the `settingsData` storage key. `getSettingsData()` turns them into the categorized shape. A setting's key must therefore be unique across all categories.
- The TS type is `Settings` in `src/main-features/settings/main-settings.ts`.
- To add a setting, update all of these: the template, the defaults, the `Settings` type, the UI in `main-settings.ts` (and `quick-settings.ts` if it belongs there), and the place that applies it (`applyAppearance` / `applyTopNav` / `applyOther` / `applyProfile` in `main.ts`).
- Stored data has a version (`currentDataVersion` in `main.ts`, currently 6). If you change the shape of stored data, add a migration step in `src/fixes-utils/migration.ts`.

### Widgets and games

- `src/widgets/widgets.ts` holds the widget system: the drag-and-drop panels, edit mode, dragging and removing, and `WidgetBase`. The UI to add widgets lives in separate modules that hook in through `setWidgetUiHooks` (so `widgets.ts` never imports them):
  - `widget-tray.ts`: the bottom tray, open in edit mode. Tabs per category, a row of preview tiles, collapses to a thin bar (`widgetBag` key, Space), and is the remove zone while a placed widget is dragged.
  - `widget-command-bar.ts`: the search bar (`widgetSearch` key, W), on the homepage also outside edit mode.
  - `widget-catalog.ts`: the list of addable widgets, category labels and search (accent-insensitive; Dutch names, English keywords).
  - `widget-preview.ts`: builds and scales preview frames.
- A new widget is a class that extends `WidgetBase`. Override `name`, `defaultSettings()`, `createContent()` (required, returns an element) and `createPreview()`, plus optionally `onSettingsChange()`, `onThemeChange()` and `onRemove()`. Use `this.settings`, `this.getSetting(path)` and `this.setSetting(path, value)` for per-widget storage. Finish the file with `registerWidget(new MyWidget());` and import it in `main.ts`.
- Catalog metadata, all in Dutch: `displayName` (also used as the widget's own title), `description`, `keywords` (add English and synonyms, search matches them), `icon` (an SVG from `svgs.ts` made with `widgetIcon()`: 24x24, no fill, `stroke="currentColor"`, width 1.8, round caps and joins) and `category` (`"school" | "travel" | "everyday" | "games" | "smartschool"`, or `null` to keep it out of the tray). `frameClasses` adds classes to the widget frame (for example `smpp-widget-transparent`), on the homepage and in previews alike.
- **Previews share the render code.** Split a widget into getting data and rendering data: `createContent()` loads data (network, storage) and calls a render method, and `createPreview()` calls the _same_ render method with fixed sample data. The preview must have no side effects: no network, no storage writes, no timers, no `document` listeners, no `id`s (use classes, a preview and the placed widget can exist at the same time). Pass an `interactive = false` flag to skip event handlers. Sample data is Dutch, uses no real names and dates relative to today (see `planner/sample.ts`). It should render synchronously or nearly so. Previews are shown inert, scaled to fit a tile; set `previewFit` to `"contain"` when the whole widget must stay visible (clock, calendar).
- To swap a placed widget's content after a settings change, use `replaceContent(element)`, not `innerHTML`: it keeps the remove button.
- Per-widget data is stored under `"Game." + constructor.name`. **Renaming a widget class orphans users' saved data.** The saved layout (`widgets` key) refers to widgets by name in the same way.
- Games extend `GameBase` (`src/games/games.ts`), which extends `WidgetBase`. Implement `title`, `options` (`GameOption.slider(...)`), `onGameStart`, `onGameTick`, `onGameDraw(ctx, dt)` and the key/mouse handlers. Score and options are handled by the base class.
- Shared UI helpers: `BaseWindow` / `Dialog` (`main-features/modules/windows.ts`), `showPopup` (`common/popup.ts`), `Toast` (`fixes-utils/utils.ts`), `createButton` and similar (`main-features/appearance/ui.ts`), SVG icons (`fixes-utils/svgs.ts`).
- When content of a container changes size (API results loading in, expanding a row), load everything first, then swap it in inside `animateHeight(container, () => ...)` (`main-features/appearance/height-animation.ts`) so the container animates once to its final height. It is skipped in performance mode (`enableAnimations` class on `<body>`).

### Themes

- Built-in themes: `extension/background-scripts/data/themes.json` (`displayName` and `cssProperties` design tokens), grouped in `theme-categories.json`.
- Each theme can have a background at `extension/media/theme-backgrounds/<name>.jpg`, plus a thumbnail at `.../compressed/<name>.jpg`. Add both when you add a theme.
- Custom themes, theme sharing (`theme.smpp.be`) and import/export live in `background-scripts/themes.ts`, `theme_share_api.ts` and `common/theme-file.ts`.

## Two looks: SMPP look vs Smartschool look

The `appearance.smartschoolLook` setting picks which **one** stylesheet gets injected. Neither stylesheet is listed in the manifest. `background-scripts/style-registration.ts` registers it as a dynamic content script.

- `extension/smpp.css` (entry `src/styles/entry-smpp.css`) contains our features plus a full restyle of Smartschool.
- `extension/classic.css` (entry `src/styles/entry-classic.css`) contains only our features, styled to look native to Smartschool.

In TS, call `isSmartschoolLook()` (`main-features/appearance/style-mode.ts`). In the Smartschool look, **skip cosmetic changes to Smartschool's own UI** (fonts, icons, login page, backgrounds, top nav restyling, ...). Switching looks reloads the page, so this code never needs undo logic.

Where CSS goes in `src/styles/`:

- `core/` styles elements SMPP creates itself (widgets, windows, settings, quick menu, popups). It is used by **both** looks, so for colors use only the design tokens (`var(--color-base01)`, `var(--color-accent)`, ... defaults in `core/tokens.css`). Never hard-code colors here.
- `smpp/` restyles Smartschool's own pages. It is only used in the SMPP look.
- `classic/` contains the token values and overrides that make `core/` match Smartschool. It is only used in the Smartschool look.
- Rule of thumb: if the element also exists without SMPP, the rule goes in `smpp/`. If SMPP created it, the rule goes in `core/`.
- A new `core/` file must be `@import`ed into **both** entry files, at the same relative position (import order is cascade order). Check that new UI works in both looks.

## Lite build

`build/build.py` also produces "Smartschool++ Lite", the same code with a patched manifest name and icons. At runtime, `liteMode` (from `main.ts`) is true when the manifest name contains "Lite". Lite mode hides games, global chat and weather effects. Wrap new game-like or distracting features in `if (!liteMode)`.

## Conventions and gotchas

- Do not add comments to code. No `//` or `/* */` comments in new or changed code.
- Text the user sees is a mix of Dutch and English, with Dutch as the target audience's language. Match the language of the surrounding feature. Code and identifiers are in English, and comments are in either language.
- TypeScript is strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`, so use `import { type X }` for types). About 15 older files (mostly widgets and some UI) begin with `// @ts-nocheck`. Don't add it to new files, and don't remove it from an existing one unless you fix the resulting errors.
- The content script runs with `all_frames: true`, so code can run inside iframes as well. Guard with `window === window.top` where it matters.
- Smartschool's DOM is not ours and changes without notice. Use defensive selectors and null checks.
- Commit messages are short and imperative, e.g. "Assignments widget: open in planner, check off with undo". Recent ones are in English, older ones are often in Dutch.
