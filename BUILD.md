# Required tools

- npm 11.10.1 (Most versions will work)

# How to build the extension for Firefox

1. Run `npm install` in the root directory to install all required packages.
2. Run `npm run build` in the root directory.
3. Go to firefox about:debugging#/runtime/this-firefox
4. Click on `Load Temporary Addon` and pick the `extension` folder in the root directory.
5. Done

# Stylesheets

The build produces two stylesheets, and only one of them is injected into Smartschool:

- `extension/smpp.css` (entry `src/styles/entry-smpp.css`): the normal Smartschool++ look, meaning our features plus the full Smartschool restyle.
- `extension/classic.css` (entry `src/styles/entry-classic.css`): the "Smartschool look", meaning only our features, styled to match Smartschool.

They are not listed in `manifest.json`. The background script registers the right one as a dynamic content script (`src/background-scripts/style-registration.ts`), based on the `appearance.smartschoolLook` setting.

Where CSS goes, in `src/styles/`:

- `core/`: styles for elements Smartschool++ creates itself (widgets, windows, settings, quick menu, popups, ...). Used by both looks, so only use the design tokens (`var(--color-base01)`, ...) for colors.
- `smpp/`: everything that restyles Smartschool's own pages. Only used in the normal look.
- `classic/`: token values and overrides that make `core/` match Smartschool. Only used in the Smartschool look.

Rule of thumb: if the element also exists without Smartschool++, the rule belongs in `smpp/`. If Smartschool++ created it, the rule belongs in `core/`.
