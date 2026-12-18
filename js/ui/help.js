// Help page (full-screen overlay): guide, file-name standard and the AI prompt builder.

import { store, update, subscribe } from '../store.js';
import { h, button, checkbox, toast } from './dom.js';
import { promptItems, promptSheet, CATEGORIES, defaultPrompts } from '../prompts.js';
import { suitsFor } from '../suits.js';
import { importImageFile, assign } from '../images.js';
import { download, fileBase } from '../export.js';
import { thumb } from './assetwidgets.js';
import { regions, ratioLabel } from '../layout.js';

const SECTIONS = [
  ['start', 'Getting started'],
  ['names', 'Image file names'],
  ['ai', 'AI artwork (Nano Banana)'],
  ['layout', 'Layout & art boxes'],
  ['print', 'Printing'],
  ['share', 'Sharing projects'],
  ['markup', 'Rule card text'],
];

let overlay;
let content;
let nav;
let current = 'start';
let rows = []; // prompt rows: { item, textarea, status }

export function initHelp() {
  nav = h('nav', { class: 'help-nav' });
  content = h('div', { class: 'help-content' });
  overlay = h('div', { class: 'help-overlay', hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Help' },
    h('div', { class: 'help-panel' },
      h('header', { class: 'help-header' },
        h('h1', {}, 'Card Creator help'),
        button('Close', closeHelp, { class: 'small', 'aria-label': 'Close help' })),
      h('div', { class: 'help-body' }, nav, content)));
  document.body.appendChild(overlay);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeHelp(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) closeHelp(); });
  subscribe((reason) => {
    if (overlay.hidden) return;
    if (reason === 'prompts') refreshPrompts();
    else if (reason === 'replace' || reason === 'cards' || reason === 'assets') render();
  });
}

export function openHelp(section = current) {
  current = section;
  overlay.hidden = false;
  render();
}

function closeHelp() {
  overlay.hidden = true;
}

function render() {
  nav.replaceChildren(...SECTIONS.map(([id, label]) => h('button', {
    type: 'button', class: id === current ? 'active' : '',
    onClick: () => { current = id; render(); content.scrollTop = 0; },
  }, label)));
  rows = [];
  const build = { start: startSection, names: namesSection, ai: aiSection, layout: layoutSection, print: printSection, share: shareSection, markup: markupSection }[current];
  content.replaceChildren(...build());
}

const p = (...c) => h('p', {}, ...c);
const code = (s) => h('code', {}, s);
const link = (href, label) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
const goto = (id, label) => h('a', { href: '#', onClick: (e) => { e.preventDefault(); current = id; render(); } }, label);

// --- Sections ----------------------------------------------------------------

function startSection() {
  return [
    h('h2', {}, 'Getting started'),
    h('ol', { class: 'steps' },
      h('li', {}, h('b', {}, 'Choose a deck. '), 'In the Deck tab pick Tichu or Regular, the card size, and (Regular) the number of Jokers.'),
      h('li', {}, h('b', {}, 'Add artwork. '), 'Drop images anywhere on the window. Files named after the ', goto('names', 'file-name standard'), ' land on the right card automatically. Need artwork? Generate it with the ', goto('ai', 'AI prompt builder'), '.'),
      h('li', {}, h('b', {}, 'Fine-tune cards. '), 'Click a card to edit it: name, rank, suit, artwork crop, and placement (art box, or full card with corners that fade to white). Drag cards to reorder them.'),
      h('li', {}, h('b', {}, 'Adjust the layout. '), 'The Layout tab changes margins, sizes and positions for every card at once (see ', goto('layout', 'Layout & art boxes'), '). The Fonts tab loads Google Fonts by name.'),
      h('li', {}, h('b', {}, 'Check and export. '), 'The Export tab lists warnings (low resolution, missing art, overflowing text). Export a print-ready PDF or an SVG ZIP.'),
      h('li', {}, h('b', {}, 'Save or share. '), h('b', {}, 'Export project'), ' saves everything in one ZIP that anyone can open with ', h('b', {}, 'Import project…'), '.')),
    h('div', { class: 'help-callout' }, 'Tip: the orange badge on a card shows its warnings. Hover over it, or open the Export tab for the full list.'),
  ];
}

function namesSection() {
  const project = store.state;
  const items = promptItems(project);
  const byCat = groupBy(items, (it) => it.category);
  return [
    h('h2', {}, 'Image file names'),
    p('Name your files like this and drop them all at once: every image is assigned to the right card or slot automatically. Upper or lower case and .png, .jpg or .svg all work.'),
    h('ul', {},
      h('li', {}, 'Picture cards: ', code('<suit>_<rank>'), ', e.g. ', code('jade_K.png'), ', ', code('hearts_Q.jpg'), '. For regular suits, short codes like ', code('QH.png'), ' and ', code('AS.png'), ' also work.'),
      h('li', {}, 'Jokers: ', code('joker_1.png'), ', ', code('joker_2.png'), ' …'),
      project.deckType === 'tichu' ? h('li', {}, 'Tichu special cards start with an underscore: ', code('_mahjong.png'), ', ', code('_dog.png'), ', ', code('_phoenix.png'), ', ', code('_dragon.png'), '. Their corner symbols: ', code('_dragon-symbol.png'), '.') : null,
      h('li', {}, 'Suit backgrounds behind the pips: ', code('<suit>-background.png'), ', e.g. ', code(project.deckType === 'tichu' ? 'jade-background.png' : 'hearts-background.png'), project.deckType === 'tichu' ? [', suit symbols: ', code('<suit>-symbol.svg'), ', e.g. ', code('jade-symbol.png')] : null, '.'),
      h('li', {}, 'Card back: ', code('back.png'), '. Front background: ', code('front.png'), '.')),
    p('Older names such as ', code('bg_jade.png'), ', ', code('symbol_jade.png'), ' and ', code('dragon.png'), ' are still recognised.'),
    p('Pixel sizes below give 300 DPI at the current card size and bleed. Larger is fine: the app scales down and crops to fit.'),
    ...Object.entries(byCat).map(([cat, list]) => h('section', { class: 'names-group' },
      h('h3', {}, CATEGORIES[cat]),
      h('table', { class: 'names' },
        h('thead', {}, h('tr', {}, h('th', {}, 'File name'), h('th', {}, 'Used for'), h('th', {}, 'Min. size'), h('th', {}, 'Status'))),
        h('tbody', {}, list.map((it) => h('tr', {},
          h('td', {}, code(it.filename)),
          h('td', {}, it.label),
          h('td', { class: 'num' }, `${it.info.px[0]} × ${it.info.px[1]} px`),
          h('td', {}, it.assetId ? h('span', { class: 'ok-text' }, '✓ assigned') : h('span', { class: 'muted' }, '—')))))))),
    button('Download file-name list (.txt)', () => {
      const txt = items.map((it) => `${it.filename}\t${it.label}\t${it.info.px[0]}x${it.info.px[1]} px`).join('\n');
      download(new Blob([txt], { type: 'text/plain' }), `${fileBase(project)}-filenames.txt`);
    }, { class: 'small' }),
  ];
}

function aiSection() {
  const project = store.state;
  const P = project.prompts;
  const set = (fn) => update((x) => fn(x.prompts), 'prompts');
  const area = (value, onInput, rowsN = 3) => h('textarea', { rows: rowsN, value, onInput: (e) => onInput(e.target.value) });
  const suits = suitsFor(project.deckType);

  const intro = [
    h('h2', {}, 'AI artwork with Nano Banana'),
    p(h('b', {}, 'Nano Banana'), ' is Google\'s image generation model in Gemini (currently Nano Banana 2 and Nano Banana Pro). Use it in the ',
      link('https://gemini.google.com', 'Gemini app'), ' (choose "Create images") or in ', link('https://aistudio.google.com', 'Google AI Studio'),
      ', where you can also set the aspect ratio and resolution directly. Model names and options change over time, so check ',
      link('https://ai.google.dev/gemini-api/docs/image-generation', 'Google\'s documentation'), ' for what is current.'),
    h('ol', { class: 'steps' },
      h('li', {}, 'Describe your ', h('b', {}, 'style'), ' below (and, if you like, the theme of each suit). Every prompt updates automatically.'),
      h('li', {}, 'Copy a prompt (or all of them) into Gemini and generate. Pick the aspect ratio shown on each prompt, and use 2K for extra cropping room.'),
      h('li', {}, 'For a consistent deck, generate one card first and keep using the same chat: say "same style as before", or attach your favourite result as a reference image.'),
      h('li', {}, 'Download each image. Then ', h('b', {}, 'drop it on its prompt below'), ' (assigned and renamed for you), or rename it to the file name shown and drop all files at once anywhere on the app.')),
  ];

  const settings = h('section', { class: 'prompt-settings' },
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Style (used in every artwork prompt)'),
      area(P.style, (v) => set((x) => { x.style = v; }), 3)),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Rules (added to every prompt)'),
      area(P.rules, (v) => set((x) => { x.rules = v; }), 2)),
    h('details', { class: 'help' },
      h('summary', {}, 'Suit themes'),
      h('div', { class: 'grid2' }, Object.entries(suits).map(([k, s]) => h('label', { class: 'field' },
        h('span', { class: 'field-label' }, s.label),
        h('input', { type: 'text', value: P.suitThemes[k] ?? '', onInput: (e) => set((x) => { x.suitThemes[k] = e.target.value; }) }))))),
    h('details', { class: 'help' },
      h('summary', {}, 'Templates per image type'),
      h('p', { class: 'muted' }, 'Placeholders: ', code('{suit}'), ' ', code('{suitTheme}'), ' ', code('{rankName}'), ' ', code('{rankRole}'), ' ', code('{color}'), ' ', code('{n}'), ' ', code('{count}'), ' ', code('{name}'), ' ', code('{specialSubject}')),
      ...['picture', 'joker', 'suitArt', 'back', 'front'].map((k) => templateField(CATEGORIES[k], P.templates[k], (v) => set((x) => { x.templates[k] = v; }))),
      ...Object.keys(P.templates.rankRoles).map((r) => templateField(`Role: ${r}`, P.templates.rankRoles[r], (v) => set((x) => { x.templates.rankRoles[r] = v; }))),
      project.deckType === 'tichu' ? [
        templateField(CATEGORIES.suitSymbol, P.templates.suitSymbol, (v) => set((x) => { x.templates.suitSymbol = v; })),
        templateField(CATEGORIES.specialSymbol, P.templates.specialSymbol, (v) => set((x) => { x.templates.specialSymbol = v; })),
        ...Object.keys(P.templates.specials).map((k) => templateField(`Special: ${k}`, P.templates.specials[k], (v) => set((x) => { x.templates.specials[k] = v; }))),
      ] : null,
      templateField('Extra note for full-card art', P.fullCardNote, (v) => set((x) => { x.fullCardNote = v; })),
      button('Reset all prompt settings', () => {
        if (window.confirm('Reset style, rules, themes, templates and all hand-edited prompts to the defaults?')) {
          update((x) => { x.prompts = defaultPrompts(); }, 'prompts');
          render();
        }
      }, { class: 'small danger' })));

  const cats = Object.entries(CATEGORIES).filter(([k]) => project.deckType === 'tichu' || !['special', 'suitSymbol', 'specialSymbol'].includes(k));
  const include = h('div', { class: 'include-row' }, cats.map(([k, label]) => checkbox(label, P.include[k], (v) => {
    set((x) => { x.include[k] = v; });
    render();
  })));

  const items = promptItems(project).filter((it) => P.include[it.category]);
  const fresh = () => promptItems(store.state).filter((it) => store.state.prompts.include[it.category]);
  const asText = (list) => list.map((it, i) => `${i + 1}. ${it.label} → save as ${it.filename}\n\n${it.prompt}`).join('\n\n---\n\n');
  const toolbar = h('div', { class: 'button-row' },
    button(`Copy all ${items.length} prompts`, () => copy(asText(fresh()), `${items.length} prompts copied`), { class: 'primary' }),
    button('Copy prompts for missing artwork', () => {
      const missing = fresh().filter((it) => !it.assetId);
      copy(asText(missing), `${missing.length} prompts copied (images not assigned yet)`);
    }),
    button('Download prompt sheet (.md)', () => download(new Blob([promptSheet(store.state, fresh())], { type: 'text/markdown' }), `${fileBase(store.state)}-prompts.md`)));

  const list = h('div', { class: 'prompt-list' }, items.map(promptRow));
  return [...intro, h('h3', {}, 'Style and templates'), settings, h('h3', {}, `Prompts (${items.length})`), include, toolbar, list];
}

function templateField(label, value, onInput) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label),
    h('textarea', { rows: 2, value, onInput: (e) => onInput(e.target.value) }));
}

function promptRow(it) {
  const project = store.state;
  const textarea = h('textarea', { rows: 6, value: it.prompt, spellcheck: false });
  const editedTag = h('span', { class: 'edited-tag', hidden: !it.edited },
    'edited · ', h('a', { href: '#', onClick: (e) => {
      e.preventDefault();
      update((x) => { delete x.prompts.overrides[it.key]; }, 'prompts');
      const fresh = promptItems(store.state).find((y) => y.key === it.key);
      textarea.value = fresh?.generated ?? textarea.value;
      editedTag.hidden = true;
    } }, 'reset'));
  textarea.addEventListener('input', () => {
    update((x) => { x.prompts.overrides[it.key] = textarea.value; }, 'prompts');
    editedTag.hidden = false;
  });
  const asset = it.assetId ? project.assets[it.assetId] : null;
  const fileInput = h('input', { type: 'file', accept: 'image/*,.svg', hidden: true, onChange: (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) assignToItem(it, f);
  } });
  const drop = h('div', { class: `prompt-drop ${asset ? 'has-image' : ''}`, title: 'Drop the generated image here, or click to choose it', onClick: () => fileInput.click() },
    asset ? thumb(asset, 'drop-thumb') : h('span', {}, 'Drop image', h('br'), 'here'), fileInput);
  drop.addEventListener('dragover', (e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation(); // keep the window-wide drop handler (auto-match) out of it
    drop.classList.remove('over');
    document.getElementById('drop-overlay').hidden = true;
    const f = [...e.dataTransfer.files][0];
    if (f) assignToItem(it, f);
  });
  const row = h('article', { class: 'prompt-row' },
    drop,
    h('div', { class: 'prompt-main' },
      h('div', { class: 'prompt-head' },
        h('b', {}, it.label),
        code(it.filename),
        h('span', { class: 'pill' }, it.info.ratio),
        h('span', { class: 'muted small-text' }, `≥ ${it.info.px[0]} × ${it.info.px[1]} px · ${it.info.tier}`),
        it.full ? h('span', { class: 'pill' }, 'full card') : null,
        editedTag,
        button('Copy', () => copy(textarea.value, `Prompt for ${it.filename} copied`), { class: 'small push' })),
      textarea));
  rows.push({ item: it, textarea, editedTag });
  return row;
}

async function assignToItem(it, file) {
  try {
    const a = await importImageFile(file);
    const ext = a.kind === 'svg' ? 'svg' : a.mime === 'image/jpeg' ? 'jpg' : 'png';
    a.name = it.filename.replace(/\.png$/, `.${ext}`); // store under the standard name
    update((x) => {
      x.assets[a.id] = a;
      assign(x, a.id, it.target);
    }, 'assets');
    toast(`${file.name} → ${it.label} (saved as ${a.name})`);
  } catch (e) {
    toast(`${file.name}: ${e.message}`, 'error');
  }
}

// Style/template edits: refresh generated prompts in place (keeps focus and scroll).
function refreshPrompts() {
  if (!rows.length) return;
  const fresh = new Map(promptItems(store.state).map((it) => [it.key, it]));
  for (const r of rows) {
    const it = fresh.get(r.item.key);
    if (!it) continue;
    r.item = it;
    if (!it.edited && document.activeElement !== r.textarea) r.textarea.value = it.generated;
  }
}

async function copy(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    toast('Copy failed: your browser blocked clipboard access', 'error');
  }
}

function layoutSection() {
  const R = regions(store.state);
  const A = store.state.layout.artBox;
  const mm = (b) => `${b.w.toFixed(1)} × ${b.h.toFixed(1)} mm`;
  return [
    h('h2', {}, 'Layout & art boxes'),
    p('Everything in the Layout tab applies to every card at once. While the tab is open, the middle area shows large sample cards (one row per suit) with coloured guides; the region you are editing is highlighted. Click a card in the strip below, or use ← / →, to see any card large.'),
    h('h3', {}, 'Art boxes'),
    p('The art box is where artwork goes. There are two:'),
    h('ul', {},
      h('li', {}, h('b', {}, 'Picture cards'), ' (J, Q, K, A, Jokers, Tichu specials): the card art.'),
      h('li', {}, h('b', {}, 'Number cards 2–10'), ': the suit background behind the pips. By default this is the same box as the picture cards; untick "Same as picture cards" to give it its own.')),
    p('By default both are ', h('b', {}, 'locked to 2:3'), ', an aspect ratio Nano Banana generates directly. So a generated image fits exactly, without cropping. With the lock on, the four insets are the ', h('i', {}, 'outer bounds'), ': the art box is the largest 2:3 box that fits inside them, centred. By default the side insets are 5 mm, so the box is wide and reaches between the corner indices; the top and bottom insets (3 mm) leave room for the full 2:3 height.'),
    p(`Current picture-card art box: ${mm(R.art)}${A.lockAspect ? ` (locked to ${ratioLabel(A.ratio)})` : ''}. Number cards: ${mm(R.numArt)}.`),
    h('div', { class: 'help-callout' }, 'Using images of another shape? Pick "Match an image…" in the art box section, or press "Match art box to this image" in the card editor (shown when the shapes differ). The box then takes the image\'s shape. Untick "Lock aspect ratio" to set all four insets freely.'),
    h('h3', {}, 'Suit backgrounds'),
    p('The suit background is drawn behind the pips of 2–10 at full strength (100%) by default. The AI prompts therefore ask for a light, calm, low-contrast image so the pips stay readable. If your background is busier, lower "Suit art opacity" in the Layout tab (or Images tab) to fade it.'),
    h('h3', {}, 'Pips'),
    p('Pip size and the pip area insets (default 12 mm at the sides, 14 mm at top and bottom) set where the pips sit. Lock left/right and top/bottom to keep the pips centred. The pip area never enters the corner-index columns.'),
  ];
}

function printSection() {
  return [
    h('h2', {}, 'Printing'),
    h('ul', {},
      h('li', {}, h('b', {}, 'Bleed: '), 'backgrounds and full-card art extend past the cut line (default 3 mm) so no white edge shows after cutting. Ask your printer which bleed they want.'),
      h('li', {}, h('b', {}, 'Crop marks '), 'are drawn inside the bleed, at the corners of the cut line. Turn them off if your printer adds their own.'),
      h('li', {}, h('b', {}, 'Page order: '), '"All fronts, then one back" suits most print services. "Each front followed by a back" is for printing double-sided yourself.'),
      h('li', {}, h('b', {}, 'Resolution: '), 'images should be at least 300 DPI at their printed size. Cards with lower-resolution images get a warning badge.'),
      h('li', {}, h('b', {}, 'Rounded corners '), 'appear in the preview only. Exports stay rectangular, because corners are rounded when the cards are cut.'),
      h('li', {}, h('b', {}, 'Fonts '), 'are converted to vector outlines, so the PDF looks identical on every computer and at every print shop.')),
  ];
}

function shareSection() {
  return [
    h('h2', {}, 'Sharing projects'),
    p(h('b', {}, 'Export project'), ' (top bar) downloads ', code('<name>.cardproject.zip'), '. It contains the settings, the card list, all images, the fonts and your prompt settings, so whoever opens it with ', h('b', {}, 'Import project…'), ' sees exactly what you see.'),
    p('Inside the ZIP, ', code('images/'), ' holds your original files. A ZIP that holds only images (no project) can be dropped on the app to import and auto-match them.'),
  ];
}

function markupSection() {
  return [
    h('h2', {}, 'Rule card text'),
    h('table', { class: 'names' },
      h('tbody', {},
        h('tr', {}, h('td', {}, code('**bold**')), h('td', {}, h('b', {}, 'bold'))),
        h('tr', {}, h('td', {}, code('*italic*')), h('td', {}, h('i', {}, 'italic'))),
        h('tr', {}, h('td', {}, code('- item')), h('td', {}, 'bullet list')),
        h('tr', {}, h('td', {}, code('1. item')), h('td', {}, 'numbered list')),
        h('tr', {}, h('td', {}, 'blank line'), h('td', {}, 'new paragraph')))),
    p('Text shrinks automatically to fit the text area. If it still doesn\'t fit at the minimum size (Layout tab), the card gets a warning.'),
  ];
}

function groupBy(list, fn) {
  const out = {};
  for (const x of list) (out[fn(x)] ??= []).push(x);
  return out;
}
