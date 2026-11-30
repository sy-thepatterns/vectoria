# Vectoria project handoff

This archive contains the complete Vectoria source project, promotional print layouts, and reusable design assets.

## Most important handoff locations

| Deliverable | Location | Notes |
| --- | --- | --- |
| A2 poster | `promotional/a2-poster/index.html` | A2 portrait, 420 × 594 mm. Includes a visible trim/safe-area guide and a temporary QR placeholder. |
| A3 tabletop standee | `promotional/standee/index.html` | A3 portrait cutout. Includes the die-cut outline, fold line, stand slots, fold-back base, and temporary QR placeholder. |
| PNG print previews | `promotional/exports/` | Downloadable poster and standee PNGs for the design handoff. |
| Shared print styling | `promotional/shared.css` | Shared colours, QR placeholder, paper-cut styling, and cutting-mat background. |
| Design handoff pack | `assets-for-design/` | Colour palette, typography notes, SHIFT theme notes, and all exported SVG assets. |
| Individual SVG assets | `assets-for-design/svg/` | Blobs, icons, landscape shapes, flag, tape, spark, pencil, cloud, and other motifs. |
| Game website source | `site/` | Svelte/Vite application source, tests, public assets, and project documentation. |

## Preview the poster and standee

The HTML layouts reference shared files using relative paths, so serve the project root instead of opening the HTML files directly.

From this folder, run:

```bash
python3 -m http.server 4174
```

Then open:

- A2 poster: `http://127.0.0.1:4174/promotional/a2-poster/`
- A3 standee: `http://127.0.0.1:4174/promotional/standee/`

For printing, enable background graphics and use no additional browser margins. The printed piece should be checked by the appointed printer before final production, especially the standee fold and slot construction.

## QR-code handoff

Both layouts currently use deliberately non-functional QR placeholders. Replace the element with class `qr-placeholder` in each HTML file with the final QR artwork while retaining roughly the same dimensions.

- Poster QR: `promotional/a2-poster/index.html`
- Standee QR: `promotional/standee/index.html`

## Design asset documentation

- `assets-for-design/README.txt` — asset inventory and usage overview
- `assets-for-design/color-palette.txt` — colour values and their roles
- `assets-for-design/typography.txt` — font families and hierarchy
- `assets-for-design/shift-theme.txt` — Crooked Map / SHIFT visual direction

All custom exported artwork is separated and named in `assets-for-design/svg/`.

## Run the Vectoria game locally

```bash
cd site
npm install
npm run dev
```

The terminal will print the local game URL. For the production build and test commands, see `site/package.json` and `site/ARCHITECTURE.md`.

## Repository

The maintained source repository is:

`https://github.com/sy-thepatterns/vectoria`

