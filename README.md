# Card Creator

A browser-based playing-card generator that exports print-ready **PDF** (one card per page) and **SVG** (ZIP).
It's a static web app (HTML, CSS, JavaScript ES modules) with no backend and no build step.

**Live app:** <https://cardcreator.gomicro.tech/> (hosted on GitHub Pages)

## Run it locally

ES modules and font loading need http, so a `file://` page won't work. From this folder:

```sh
python3 serve.py
```

`serve.py` is a plain Python server that tells the browser to check for updated files on every reload. With `python3 -m http.server` (or `npx serve .`) the app also runs, but Chrome may keep using old cached files after you update the app.

Then open <http://localhost:8000>.

To host it, upload the folder as-is (e.g. GitHub Pages). Every library is vendored in `vendor/`, so it also works offline. The exception is loading Google Fonts by name, which needs a network connection.

**Patched vendor file:** in `vendor/svg2pdf.umd.min.js`, the data-URL pattern `((?:.|\s)*)$` was changed to the equivalent `([\s\S]*)$`. The original recurses once per character in Chrome and throws "Maximum call stack size exceeded" on images of several MB. Re-apply this when updating svg2pdf.

## Using it

1. **Deck tab:** pick the Tichu or Regular preset, the card size (Bridge 55 × 85 or 57 × 89, Poker 62 × 88 or 63 × 88), the number of Jokers, and the Tichu suit colours. Add cards and rule cards here.
2. **Images tab:** upload images (multi-select or drag-and-drop anywhere). Files are matched to slots by name:
   - `back.png` → card back · `front.png` (or `background.png`) → shared front background
   - `jade-background.png`, `hearts-background.jpg` → suit art behind the pips of 2–10 (full strength by default; opacity adjustable)
   - `jade-symbol.svg`, `star-symbol.png` → Tichu suit symbol (SVGs can be tinted with the suit colour)
   - `jade_K.png`, `queen_hearts.jpg`, `AS.png`, `QH.png` → picture-card art (J, Q, K, A)
   - `_dragon.png`, `_mahjong.jpg` → Tichu special art (special cards start with an underscore) · `_dragon-symbol.svg` → its corner symbol
   - `joker_2.png` → second Joker

   Anything unmatched stays in the library: assign it there or in the card editor. Images below 300 DPI at print size are flagged.
3. **Click a card** to edit its name, rank, suit, corner label, art and crop. For picture cards, Jokers and Tichu specials, set **Placement** to "Full card, corners fade out" to make the art cover the whole card (including bleed), fading to white around the four corner indices. Fade margin, distance and colour are in Layout → Corner fades. One button applies the placement to all picture cards. To adjust the crop, drag the large preview and scroll on it to zoom. Rule cards support `**bold**`, `*italic*`, `- bullets` and `1. numbered` lists. Text shrinks automatically to fit, with a warning if it still overflows. Drag cards in the grid to reorder them.
4. **Rule cards:** a Tichu deck has **+ Tichu rule cards** on the Deck tab. It adds the rules, split over as many rule cards as needed at the normal text size for the current card size, layout and body font. After changing those, press **Re-flow Tichu rule cards** to split them again (this replaces the example cards, including edits to them).
5. **Layout tab:** every margin, size and position, in mm, applied to all cards. While this tab is open, the middle area shows large sample cards with colour guides for every region (optionally with the bleed and cut line). The region you're editing is highlighted. With **All suits** on, every suit gets its own row, and **Fit** sizes the cards so all rows fit on screen. A strip of the whole deck runs below the samples: click a card (or use ← / →) and it is shown first, large. Number cards (2–10, suit art) can have their own art box, separate from picture cards (J Q K A, Jokers, specials): untick "Same as picture cards". The left/right and top/bottom insets of the pip area and the art boxes can be locked together to keep them centred. The art boxes are locked to 2:3 by default (a Nano Banana ratio, so generated art fits without cropping). The insets act as outer bounds (default 5 mm at the sides, 3 mm at top and bottom), and the box keeps that exact ratio on every card size. Pick another ratio or untick the lock to set the insets freely. To fit an art box to an uploaded image, use **Match an image…** in the art box section, or **Match art box to this image** in the card editor (shown when the image's shape differs from the box). This locks the box to the image's aspect ratio so the whole image shows.
6. **Fonts tab:** open the font dropdown for titles, indices or body text. Each family name is shown in its own typeface, grouped as Serif, Sans serif, Display and Script. Type to filter, then click a font or press Enter. You can also type any other Google Fonts family name and press Enter to load it. If that fails, upload the TTF/OTF. Each font shows a live sample, and the large card preview shows it on real cards.
7. **Undo and versions:** **Undo** / **Redo** in the top bar (or Cmd+Z / Cmd+Shift+Z, Ctrl+Z / Ctrl+Y on Windows) step back through every change. Rapid edits such as dragging a slider count as one step. **Versions** saves named snapshots of the whole setup (images excluded) so you can switch between them to compare. Switching is undoable, and versions are included when you export the project.
8. **Export tab:** set the bleed (default 3 mm), crop marks, page order (all fronts + one back, or front/back pairs for duplex) and image resolution (default 300 DPI; also 150, 450, 600 or Original). On export, each raster image is scaled down to that DPI at the largest size it prints anywhere in the deck, including the part cropped off and the bleed. It is never upscaled. Text, pips and SVG art stay vector. The pre-flight list shows every warning.

## Sharing a project

- **Export project** (top bar) downloads `<name>.cardproject.zip`: `project.json` (settings + cards) plus `images/` and `fonts/` with the original files. Send that one file to share or back up the whole project.
- **Import project…** (or drop the file on the window) opens it, replacing the current project after asking. Older single-file `.json` saves still import.
- Missing images in a damaged package are reported, and their slots are left empty.
- A ZIP without `project.json` is treated as a bundle of images: they go into the library and are auto-matched by file name.

## How output stays identical

- Each card is rendered once, as SVG in millimetre units (`js/render.js`). The preview, the SVG export and the PDF export all use that SVG. The preview only hides the bleed and rounds the corners.
- All text is converted to vector outlines with opentype.js, so fonts are effectively embedded and render identically everywhere. Text in the PDF is not selectable.
- The PDF is built with jsPDF + svg2pdf.js at exact page size (card + 2 × bleed). The browser print dialog is not involved.
- Crop marks are drawn inside the bleed area, so they are trimmed off with it.

## Code map

| File | Purpose |
| --- | --- |
| `js/main.js` | Boot, top bar, drag-and-drop, status bar |
| `js/store.js` | Central state + change events |
| `js/deck.js` | Deck presets, card model, Jokers |
| `js/suits.js` | Built-in suit icons and colours |
| `js/pips.js` | Classic pip layouts for 2–10 |
| `js/layout.js` | Card sizes, layout settings, derived regions |
| `js/render.js` | SVG rendering of fronts and back |
| `js/fonts.js` | Font loading (bundled / Google via Fontsource / upload), font catalog, text to outlines |
| `js/ui/fontpicker.js` | Font dropdown that previews each family (lazy WOFF2 from Fontsource) |
| `js/richtext.js` | Rule-card markup, word wrap, auto-shrink |
| `js/images.js` | Image import, SVG cleanup, file-name matching, DPI |
| `js/fade.js` | Corner-fade overlay for full-card art (a transparent PNG, since svg2pdf ignores gradient transparency) |
| `js/export.js` | PDF and SVG-ZIP export |
| `js/project.js` | New project, export/import (ZIP package or legacy JSON) |
| `js/actions.js` | Shared user actions (import, add/move/delete cards) |
| `js/history.js` | Undo/redo history and named versions |
| `js/rulesets.js` | Example rule texts (Tichu) for rule cards |
| `js/ui/*` | Sidebar tabs, preview grid, layout preview with guides, card editor, help page, widgets |

To add a deck preset, extend `buildDeck` in `deck.js` (plus its suits in `suits.js`). To add a new card element, add a layout group in `layout.js` (it appears in the Layout tab automatically) and draw it in `render.js`.

## Notes

- Google Fonts are fetched as TTF from the Fontsource CDN (`cdn.jsdelivr.net/fontsource`), Latin subset only. For other scripts, upload the TTF.
- Uploaded SVGs are cleaned up: scripts and external links are removed, and CSS is folded into attributes. Non-PNG/JPEG rasters (WebP, GIF…) are converted to PNG on import.
- Exported projects contain every image in the library, so many high-resolution images make a large ZIP.
