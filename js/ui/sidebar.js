// Left sidebar: Deck, Layout, Fonts, Images and Export settings.

import { store, update, subscribe, select } from '../store.js';
import { h, field, numberInput, textInput, selectInput, checkbox, range, button, filePicker, section, toast } from './dom.js';
import { CARD_SIZES, LAYOUT_FIELDS, LINKED_INSETS, ART_RATIOS, regions, ratioLabel, defaultLayout } from '../layout.js';
import { showLayoutPreview } from './layoutpreview.js';
import { emit } from '../store.js';
import { TICHU_SUITS, FRENCH_SUITS, suitsFor } from '../suits.js';
import { fontPicker } from './fontpicker.js';
import { ROLES, ensureFamily, variantsForRole, familySource, roleFont, advance, textPathData } from '../fonts.js';
import { usagesOf, removeAsset, assign, effectiveDpi, MIN_DPI } from '../images.js';
import { cardName } from '../deck.js';
import { pageSize } from '../render.js';
import { exportPdf, exportSvgZip, pagePlan, DPI_OPTIONS, exportDpi } from '../export.js';
import { importFiles, applyPreset, setJokerCount, addCard, addRuleSet, lastImport, matchArtBox, assetRatio } from '../actions.js';
import { slotControl, thumb } from './assetwidgets.js';
import { warningsByCard } from './grid.js';
import { openHelp } from './help.js';

const TABS = [
  ['deck', 'Deck'],
  ['layout', 'Layout'],
  ['fonts', 'Fonts'],
  ['images', 'Images'],
  ['export', 'Export'],
];

let active = 'deck';
let root;
let body;

export function initSidebar(el) {
  root = el;
  const tabs = h('nav', { class: 'tabs', role: 'tablist' },
    TABS.map(([id, label]) => h('button', {
      type: 'button', role: 'tab', 'data-tab': id, class: id === active ? 'active' : '',
      onClick: () => showTab(id),
    }, label)));
  body = h('div', { class: 'tab-body' });
  root.replaceChildren(tabs, body);

  subscribe((reason) => {
    if (reason === 'replace') renderTab();
    else if (reason === 'assets' && (active === 'images' || active === 'export')) renderTab();
    else if (reason === 'fonts' && active === 'fonts') renderTab();
    else if (reason === 'cards' && (active === 'deck' || active === 'images')) renderTab();
    else if (reason === 'warnings' && active === 'export') renderWarnings();
  });
  renderTab();
}

export function showTab(id) {
  active = id;
  root.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  renderTab();
  // The Layout tab swaps the card grid for a large preview with guides.
  showLayoutPreview(id === 'layout' || id === 'fonts');
}

function setLayoutFocus(group) {
  if (store.ui.layoutFocus === group) return;
  store.ui.layoutFocus = group;
  emit('layoutFocus');
}

function renderTab() {
  if (!store.state) return;
  const scroll = body.scrollTop;
  const build = { deck: deckTab, layout: layoutTab, fonts: fontsTab, images: imagesTab, export: exportTab }[active];
  body.replaceChildren(...build());
  body.scrollTop = scroll;
}

// --- Deck -------------------------------------------------------------------

function deckTab() {
  const p = store.state;
  const presets = section('Deck preset',
    field('Preset', selectInput([['tichu', 'Tichu (56 cards)'], ['regular', 'Regular (52 + Jokers)']], p.deckType, (v) => {
      const msg = `Switch to the ${v === 'tichu' ? 'Tichu' : 'Regular'} preset? This replaces the card list. Images, layout and fonts are kept.`;
      if (window.confirm(msg)) applyPreset(v);
      else renderTab();
    })),
    p.deckType === 'regular'
      ? field('Number of Jokers', h('input', {
        type: 'number', min: 0, max: 20, step: 1, value: p.jokerCount,
        onChange: (e) => setJokerCount(Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0))),
      }), `${p.cards.length} cards in deck`)
      : h('p', { class: 'muted' }, `${p.cards.length} cards in deck`),
    button('Reset card list to preset', () => {
      if (window.confirm('Rebuild the card list from the preset? Card edits, rule cards and art assignments are lost; the image library is kept.')) applyPreset(p.deckType);
    }, { class: 'small' }));

  const general = section('Project',
    field('Project name', textInput(p.name, (v) => update((s) => { s.name = v; }))),
    field('Card size', selectInput(Object.entries(CARD_SIZES).map(([k, v]) => [k, v.label]), p.cardSize, (v) => update((s) => { s.cardSize = v; }))));

  const cards = section('Add cards',
    h('div', { class: 'button-row' },
      button('+ Card', () => addCard('card')),
      button('+ Rule card', () => addCard('rule')),
      p.deckType === 'regular' ? button('+ Joker', () => addCard('joker')) : null),
    h('p', { class: 'muted' }, 'Click a card in the preview to edit it. Drag cards to reorder.'),
    p.deckType === 'tichu' ? h('div', { class: 'button-row' },
      button(p.cards.some((c) => c.example === 'tichu') ? 'Re-flow Tichu rule cards' : '+ Tichu rule cards', () => {
        const n = addRuleSet('tichu');
        toast(`${n} Tichu rule card${n > 1 ? 's' : ''}, split to fit this card size and layout`);
      }, { title: 'Adds the Tichu rules, spread over as many rule cards as needed. Press again after changing the card size, layout or body font to re-split them (this replaces earlier example rule cards and any edits to them).' })) : null);

  const suitColors = p.deckType === 'tichu'
    ? section('Tichu suits',
      ...Object.entries(TICHU_SUITS).map(([k, s]) => field(`${s.label} colour`,
        h('input', { type: 'color', value: p.tichu.colors[k], onInput: (e) => update((x) => { x.tichu.colors[k] = e.target.value; }) }))),
      checkbox('Tint uploaded SVG symbols with the suit colour', p.tichu.tintSymbols, (v) => update((x) => { x.tichu.tintSymbols = v; })),
      h('p', { class: 'muted' }, 'Upload suit symbols in the Images tab. PNG symbols keep their own colours.'))
    : section('Suits',
      h('p', { class: 'muted' }, `Standard French suits (${Object.values(FRENCH_SUITS).map((s) => s.label).join(', ')}): spades and clubs black, hearts and diamonds red. Fixed.`));

  const colors = section('Colours',
    field('Card front base', h('input', { type: 'color', value: p.style.frontColor, onInput: (e) => update((x) => { x.style.frontColor = e.target.value; }) }), 'Shown where no front background image covers the card'),
    field('Titles', h('input', { type: 'color', value: p.style.titleColor, onInput: (e) => update((x) => { x.style.titleColor = e.target.value; }) })),
    field('Rule text', h('input', { type: 'color', value: p.style.textColor, onInput: (e) => update((x) => { x.style.textColor = e.target.value; }) })),
    field('Placeholder back', h('input', { type: 'color', value: p.style.backColor, onInput: (e) => update((x) => { x.style.backColor = e.target.value; }) })));

  return [general, presets, cards, suitColors, colors];
}

// --- Layout -----------------------------------------------------------------

function layoutTab() {
  const p = store.state;
  const L = p.layout;
  const out = [
    h('p', { class: 'muted intro' }, 'All values in millimetres, measured from the trimmed card edge. Changes apply to every card.'),
    section('Preview',
      field('Corner radius (preview only)', numberInput(L.cornerRadius, { min: 0, max: 10, step: 0.1 }, (v) => update((x) => { x.layout.cornerRadius = v; })))),
  ];
  for (const [group, title, fields] of LAYOUT_FIELDS) {
    const extra = [];
    if (group === 'pictureTitle') {
      extra.push(checkbox('Show card name on picture cards', L.pictureTitle.show, (v) => update((x) => { x.layout.pictureTitle.show = v; })));
    }
    if (group === 'cornerFade') {
      extra.push(h('p', { class: 'muted' }, 'Used on cards whose art is set to "Full card". The fade is solid over the corner index plus this margin, then blends out over the fade distance.'));
      extra.push(field('Fade colour', h('input', { type: 'color', value: L.cornerFade.color, onInput: (e) => update((x) => { x.layout.cornerFade.color = e.target.value; }) })));
    }
    let refreshArt = () => {};
    let sameToggle = null;
    const isArt = group === 'artBox' || group === 'numberArtBox';
    if (isArt) {
      const info = h('p', { class: 'muted small-text' });
      refreshArt = () => {
        const R = regions(store.state);
        const A = store.state.layout[group];
        const box = group === 'artBox' ? R.art : R.numArt;
        info.textContent = `Art box: ${box.w.toFixed(1)} × ${box.h.toFixed(1)} mm · ratio ${ratioLabel(box.w / box.h)}${A.lockAspect ? ' (locked: the insets are the outer bounds, the box is centred inside them)' : ''}`;
      };
      const ratioOptions = () => {
        const A = store.state.layout[group];
        const opts = ART_RATIOS.map(([label, v]) => [String(v), `${label}${label === '2:3' || label === '9:16' || label === '3:4' ? ' (Nano Banana)' : ''}`]);
        if (!ART_RATIOS.some(([, v]) => Math.abs(v - A.ratio) < 0.005)) opts.unshift([String(A.ratio), `Custom ${ratioLabel(A.ratio)}`]);
        return opts;
      };
      const ratioSel = selectInput(ratioOptions(), String(L[group].ratio), (v) => {
        update((x) => { x.layout[group].ratio = parseFloat(v); });
        refreshArt();
      });
      ratioSel.disabled = !L[group].lockAspect;
      extra.push(h('div', { class: 'slot-row' },
        checkbox('Lock aspect ratio', L[group].lockAspect, (v) => {
          update((x) => {
            const A = x.layout[group];
            if (v && !A.lockAspect) {
              // Lock to the current shape.
              const R = regions(x);
              const B = group === 'artBox' ? R.artBounds : R.numArtBounds;
              A.ratio = Math.round((B.w / B.h) * 1000) / 1000;
            }
            A.lockAspect = v;
          });
          ratioSel.replaceChildren(...ratioOptions().map(([val, label]) => h('option', { value: val, selected: Math.abs(parseFloat(val) - store.state.layout[group].ratio) < 1e-6 }, label)));
          ratioSel.disabled = !v;
          refreshArt();
        }),
        ratioSel));
      extra.push(info);
      // Images used in this box, to lock the box to one of their shapes.
      const ids = new Set(group === 'artBox'
        ? store.state.cards.filter((c) => c.art?.assetId && c.art.mode !== 'full').map((c) => c.art.assetId)
        : Object.values(store.state.images.suitArt).filter(Boolean));
      const imgs = [...ids].map((id) => store.state.assets[id]).filter((a) => a && assetRatio(a));
      if (imgs.length) {
        extra.push(selectInput([['', 'Match an image…'], ...imgs.map((a) => [a.id, `${a.name} (${ratioLabel(assetRatio(a))})`])], '', (id) => {
          if (id && matchArtBox(group, id)) toast('Art box locked to the image\'s aspect ratio (Undo to go back)');
        }));
      }
      refreshArt();
      if (group === 'numberArtBox') {
        sameToggle = checkbox('Same as picture cards', L.numberArtBox.same, (v) => {
          update((x) => {
            const N = x.layout.numberArtBox;
            // Start from the picture-card box so the change is gentle.
            if (!v && N.same) Object.assign(N, structuredClone({ ...x.layout.artBox }));
            N.same = v;
          });
          renderTab();
        });
      }
    }
    if (group === 'pipArea') extra.push(h('p', { class: 'muted' }, 'Pips never enter the corner-index columns: the side insets are raised automatically if needed.'));
    // Number inputs; a locked pair (e.g. left/right) changes together.
    const inputs = {};
    const links = LINKED_INSETS.filter(([g]) => g === group);
    const partner = (k) => {
      for (const [, a, bKey, lock] of links) {
        if (L[group][lock] && k === a) return bKey;
        if (L[group][lock] && k === bKey) return a;
      }
      return null;
    };
    const fieldEls = fields.map(([k, label, min, max, step]) => {
      const input = numberInput(L[group][k], { min, max, step }, (v) => {
        const other = partner(k);
        update((x) => {
          x.layout[group][k] = v;
          if (other) x.layout[group][other] = v;
        });
        if (other && inputs[other]) inputs[other].value = v;
        refreshArt();
      });
      inputs[k] = input;
      return field(label, input);
    });
    const lockEls = links.map(([, a, bKey, lock, label]) => checkbox(`${label} (keeps ${group === 'pipArea' ? 'pips' : 'it'} centred)`, L[group][lock], (v) => {
      update((x) => {
        x.layout[group][lock] = v;
        if (v) x.layout[group][bKey] = x.layout[group][a];
      });
      if (v && inputs[bKey]) inputs[bKey].value = store.state.layout[group][a];
      refreshArt();
    }));
    const body = [...extra, ...lockEls, h('div', { class: 'grid2' }, fieldEls)];
    const sec = group === 'numberArtBox'
      ? section(title, sameToggle, ...(L.numberArtBox.same ? [h('p', { class: 'muted small-text' }, 'Number cards use the picture-card art box. Untick to give the suit art on 2–10 its own box.')] : body))
      : section(title, ...body);
    const focusKey = group === 'cornerFade' ? 'index' : group === 'numberArtBox' && L.numberArtBox.same ? 'artBox' : group;
    sec.addEventListener('focusin', () => setLayoutFocus(focusKey));
    sec.addEventListener('focusout', (e) => { if (!sec.contains(e.relatedTarget)) setLayoutFocus(null); });
    sec.addEventListener('mouseenter', () => setLayoutFocus(focusKey));
    sec.addEventListener('mouseleave', () => { if (!sec.contains(document.activeElement)) setLayoutFocus(null); });
    out.push(sec);
  }
  out.push(section('Number card art',
    field('Suit art opacity', range(L.suitArtOpacity, { min: 0, max: 1, step: 0.01 }, (v) => update((x) => { x.layout.suitArtOpacity = v; }), (v) => `${Math.round(v * 100)}%`))));
  out.push(button('Reset layout to defaults', () => {
    if (window.confirm('Reset all layout values to their defaults?')) update((x) => { x.layout = defaultLayout(); }, 'replace');
  }, { class: 'small danger' }));
  return out;
}

// --- Fonts ------------------------------------------------------------------

const fontStatus = {};

function fontsTab() {
  const p = store.state;
  const rows = Object.entries(ROLES).map(([role, info]) => {
    const cfg = p.fonts[role];
    const status = h('span', { class: `field-hint ${fontStatus[role]?.error ? 'error' : ''}` },
      fontStatus[role]?.text ?? describeSource(cfg.family));
    const load = async (family) => {
      family = family.trim();
      if (!family) return;
      status.textContent = `Loading ${family}…`;
      status.classList.remove('error');
      try {
        await ensureFamily(family, variantsForRole(role, cfg.weight));
        delete fontStatus[role];
        update((x) => { x.fonts[role].family = family; }, 'fonts');
      } catch (e) {
        fontStatus[role] = { text: e.message, error: true };
        status.textContent = e.message;
        status.classList.add('error');
      }
    };
    const picker = fontPicker(cfg.family, load);
    const weight = info.variants === 'single'
      ? selectInput([['400', 'Regular'], ['700', 'Bold']], String(cfg.weight ?? 400), async (v) => {
        const w = parseInt(v, 10);
        try {
          await ensureFamily(cfg.family, variantsForRole(role, w));
        } catch { /* falls back to nearest weight */ }
        update((x) => { x.fonts[role].weight = w; }, 'fonts');
      })
      : h('span', { class: 'muted small-text' }, 'regular, bold, italic');
    return section(info.label,
      h('div', { class: 'font-row' }, picker, weight),
      status,
      fontSample(p, role));
  });
  return [
    h('p', { class: 'muted intro' }, 'Pick a font from the list (each name is shown in its own typeface) or type any Google Fonts family name and press Enter. TTFs are fetched through the Fontsource CDN (Latin subset). All text is converted to vector outlines, so SVG and PDF look identical everywhere.'),
    ...rows,
    section('Upload font files',
      h('p', { class: 'muted' }, 'If a font won\'t load by name (or you need other scripts), upload its TTF/OTF files. They appear under their family name; upload separate files for bold and italic.'),
      filePicker('Upload TTF / OTF…', { accept: '.ttf,.otf', multiple: true }, (files) => importFiles(files))),
  ];
}

// Sample text drawn as outlines with the role's font, exactly as it prints on cards.
const FONT_SAMPLES = {
  title: [[{ text: 'Queen of Jade' }], [{ text: 'Rules · How to play' }]],
  index: [[{ text: '2 3 4 5 6 7 8 9 10' }], [{ text: 'J Q K A  1 Dog Phx Drg' }]],
  body: [
    [{ text: 'Deal all cards. Players take turns' }],
    [{ text: 'Regular, ' }, { text: 'bold', bold: true }, { text: ', ' }, { text: 'italic', italic: true }, { text: ' and ' }, { text: 'both', bold: true, italic: true }, { text: '.' }],
  ],
};

function fontSample(project, role) {
  const size = role === 'body' ? 15 : 22;
  const lh = size * 1.3;
  const pad = 4;
  let maxW = 0;
  const paths = [];
  FONT_SAMPLES[role].forEach((runs, i) => {
    let x = pad;
    const y = pad + size * 0.95 + i * lh;
    for (const r of runs) {
      const font = roleFont(project, role, { bold: !!r.bold, italic: !!r.italic });
      paths.push(textPathData(font, r.text, x, y, size));
      x += advance(font, r.text, size);
    }
    maxW = Math.max(maxW, x + pad);
  });
  const hgt = pad * 2 + size * 0.95 + (FONT_SAMPLES[role].length - 1) * lh + size * 0.3;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maxW.toFixed(1)} ${hgt.toFixed(1)}" preserveAspectRatio="xMinYMin meet"><path d="${paths.join(' ')}" fill="#22211e"/></svg>`;
  return h('div', { class: 'font-sample', html: svg, title: 'Preview: drawn as outlines, exactly as printed' });
}

function describeSource(family) {
  const src = familySource(family);
  if (src === 'bundled') return 'Bundled font (works offline)';
  if (src === 'google') return 'Loaded from Google Fonts · embedded when you save the project';
  if (src === 'upload') return 'Uploaded font file · embedded when you save the project';
  return 'Not loaded yet: press Load (falls back to Lora meanwhile)';
}

// --- Images -----------------------------------------------------------------

function imagesTab() {
  const p = store.state;
  const { w: W, h: H } = CARD_SIZES[p.cardSize];
  const b = p.export.bleed;
  const suits = suitsFor(p.deckType);

  const upload = section('Upload',
    h('div', { class: 'dropzone' },
      filePicker('Choose images…', { accept: 'image/*,.svg', multiple: true }, (files) => importFiles(files), { class: 'primary' }),
      h('p', { class: 'muted' }, 'Or drop files anywhere in the window.')),
    h('div', { class: 'button-row' },
      button('AI artwork prompts (Nano Banana)…', () => openHelp('ai'), { class: 'small' }),
      button('File-name guide…', () => openHelp('names'), { class: 'small' })),
    h('details', { class: 'help' }, h('summary', {}, 'File names that auto-match'),
      h('ul', {},
        h('li', {}, h('code', {}, 'back.png'), ' → card back'),
        h('li', {}, h('code', {}, 'background.png'), ', ', h('code', {}, 'bg_front.png'), ' → front background'),
        h('li', {}, h('code', {}, p.deckType === 'tichu' ? 'jade-background.png' : 'hearts-background.png'), ' → suit art (2–10)'),
        p.deckType === 'tichu' ? h('li', {}, h('code', {}, 'jade-symbol.svg'), ', ', h('code', {}, 'star-symbol.png'), ' → Tichu suit symbol') : null,
        h('li', {}, h('code', {}, 'jade_K.png'), ', ', h('code', {}, 'queen_hearts.jpg'), ', ', h('code', {}, 'AS.png'), ' → picture card art'),
        p.deckType === 'tichu' ? h('li', {}, h('code', {}, '_dragon.png'), ', ', h('code', {}, '_mahjong.jpg'), ' → special card art; ', h('code', {}, '_dragon-symbol.svg'), ' → its corner symbol') : null,
        p.deckType === 'regular' ? h('li', {}, h('code', {}, 'joker_2.png'), ' → second Joker') : null)),
    lastImport.unmatched.length
      ? h('div', { class: 'notice' }, `Not matched: ${lastImport.unmatched.map((x) => x.name).join(', ')}. Assign them below or in the card editor.`)
      : null);

  const shared = section('Shared images',
    slotControl({ label: 'Front background (behind everything)', get: () => p.images.frontBg, set: (x, id) => { x.images.frontBg = id; }, hint: `Covers ${W + 2 * b} × ${H + 2 * b} mm incl. bleed` }),
    slotControl({ label: 'Card back (full bleed)', get: () => p.images.back, set: (x, id) => { x.images.back = id; }, hint: `Covers ${W + 2 * b} × ${H + 2 * b} mm incl. bleed` }));

  const suitArt = section('Suit art (behind pips on 2–10)',
    field('Opacity', range(p.layout.suitArtOpacity, { min: 0, max: 1, step: 0.01 }, (v) => update((x) => { x.layout.suitArtOpacity = v; }), (v) => `${Math.round(v * 100)}%`)),
    ...Object.entries(suits).map(([k, s]) => slotControl({ label: s.label, get: () => p.images.suitArt[k], set: (x, id) => { x.images.suitArt[k] = id; } })));

  const symbols = p.deckType === 'tichu'
    ? section('Tichu suit symbols (pips + corners)',
      checkbox('Tint SVG symbols with the suit colour', p.tichu.tintSymbols, (v) => update((x) => { x.tichu.tintSymbols = v; })),
      ...Object.entries(suits).map(([k, s]) => slotControl({ label: s.label, get: () => p.images.suitSymbol[k], set: (x, id) => { x.images.suitSymbol[k] = id; }, hint: 'SVG recommended; built-in placeholder until uploaded' })))
    : null;

  return [upload, shared, suitArt, symbols, librarySection()];
}

function assignTargets() {
  const p = store.state;
  const t = [['', 'Assign to…'], ['frontBg', 'Front background'], ['back', 'Card back']];
  for (const [k, s] of Object.entries(suitsFor(p.deckType))) t.push([`suitArt:${k}`, `Suit art: ${s.label}`]);
  if (p.deckType === 'tichu') for (const [k, s] of Object.entries(suitsFor(p.deckType))) t.push([`suitSymbol:${k}`, `Suit symbol: ${s.label}`]);
  for (const c of p.cards) {
    if (c.type === 'picture' || c.type === 'joker' || c.type === 'special') t.push([`cardArt:${c.id}`, `Art: ${cardName(c, p.deckType)}`]);
    if (c.type === 'joker' || c.type === 'special') t.push([`cardSymbol:${c.id}`, `Corner symbol: ${cardName(c, p.deckType)}`]);
  }
  return t;
}

function parseTarget(v) {
  const [target, rest] = v.split(':');
  if (target === 'suitArt' || target === 'suitSymbol') return { target, suit: rest };
  if (target === 'cardArt' || target === 'cardSymbol') return { target, cardId: rest };
  return { target };
}

function librarySection() {
  const p = store.state;
  const assets = Object.values(p.assets).sort((a, b) => a.name.localeCompare(b.name));
  const { w, h: hh } = CARD_SIZES[p.cardSize];
  const targets = assignTargets();
  return section(`Library (${assets.length})`,
    assets.length ? null : h('p', { class: 'muted' }, 'No images yet.'),
    h('div', { class: 'library' }, assets.map((a) => {
      const used = usagesOf(p, a.id);
      const fullDpi = effectiveDpi(a, w + 2 * p.export.bleed, hh + 2 * p.export.bleed);
      return h('div', { class: 'lib-item' },
        thumb(a),
        h('div', { class: 'lib-body' },
          h('div', { class: 'lib-name', title: a.name }, a.name),
          h('div', { class: 'muted small-text' },
            a.kind === 'svg' ? 'SVG (vector)' : `${a.width} × ${a.height} px`,
            fullDpi !== null ? h('span', { class: fullDpi < MIN_DPI ? 'dpi-low' : '' }, ` · ${Math.round(fullDpi)} DPI full-card`) : null),
          h('div', { class: 'small-text lib-used' }, used.length ? used.join(', ') : h('span', { class: 'warn-text' }, 'Unassigned')),
          h('div', { class: 'slot-row' },
            selectInput(targets, '', (v) => {
              if (v) update((x) => assign(x, a.id, parseTarget(v)), 'assets');
            }),
            button('Delete', () => {
              if (window.confirm(`Delete ${a.name}${used.length ? ` (used ${used.length}×)` : ''}?`)) update((x) => removeAsset(x, a.id), 'assets');
            }, { class: 'small danger' }))));
    })));
}

// --- Export -----------------------------------------------------------------

let warningsBox;

function exportTab() {
  const p = store.state;
  const ps = pageSize(p);
  const plan = pagePlan(p);
  const status = h('div', { class: 'progress', hidden: true });
  const run = (fn, label) => async (e) => {
    const btns = body.querySelectorAll('button.export-btn');
    btns.forEach((x) => { x.disabled = true; });
    status.hidden = false;
    try {
      await fn(store.state, (i, n, msg) => { status.textContent = `${label}: ${msg ?? `${i} / ${n}`}`; });
      status.textContent = `${label}: done`;
    } catch (err) {
      console.error(err);
      status.textContent = `${label} failed: ${err.message}`;
      toast(`${label} failed: ${err.message}`, 'error');
    } finally {
      btns.forEach((x) => { x.disabled = false; });
    }
  };
  warningsBox = h('div', {});
  renderWarnings();
  return [
    section('Print settings',
      field('Bleed (mm)', numberInput(p.export.bleed, { min: 0, max: 10, step: 0.5 }, (v) => update((x) => { x.export.bleed = Math.max(0, v); }))),
      checkbox('Crop marks (drawn inside the bleed)', p.export.cropMarks, (v) => update((x) => { x.export.cropMarks = v; })),
      field('Page order', selectInput([
        ['frontsThenBack', 'All fronts, then one back page'],
        ['interleaved', 'Each front followed by a back (duplex)'],
      ], p.export.pageOrder, (v) => update((x) => { x.export.pageOrder = v; }, 'assets'))),
      field('Image resolution', selectInput(DPI_OPTIONS.map(([v, l]) => [String(v), l]), String(exportDpi(p)),
        (v) => update((x) => { x.export.dpi = parseInt(v, 10); })),
      'Photos and other raster images are scaled down to this resolution at the size they print, which keeps files small. Images that are already lower are never upscaled. Text, pips and SVG artwork are vector and always sharp.'),
      h('p', { class: 'muted' }, `Page size ${ps.w} × ${ps.h} mm · ${plan.length} pages`)),
    section('Export',
      h('div', { class: 'button-row' },
        button('Export PDF', run(exportPdf, 'PDF'), { class: 'primary export-btn' }),
        button('Export SVG (ZIP)', run(exportSvgZip, 'SVG'), { class: 'export-btn' })),
      status),
    section('Pre-flight checks', warningsBox),
  ];
}

function renderWarnings() {
  if (!warningsBox || !store.state) return;
  const p = store.state;
  const items = [];
  for (const c of p.cards) {
    const w = warningsByCard.get(c.id);
    if (w?.length) items.push([c.id, cardName(c, p.deckType), w]);
  }
  const bw = warningsByCard.get('back');
  if (bw?.length) items.push(['back', 'Card back', bw]);
  warningsBox.replaceChildren(items.length
    ? h('ul', { class: 'warnings' }, items.map(([id, name, ws]) => h('li', {},
      h('a', { href: '#', onClick: (e) => { e.preventDefault(); select(id); } }, name),
      h('ul', {}, ws.map((x) => h('li', {}, x))))))
    : h('p', { class: 'ok-text' }, 'No warnings.'));
}
