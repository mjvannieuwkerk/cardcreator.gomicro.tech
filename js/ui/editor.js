// Right-hand panel: large preview + editor for the selected card (or the back).

import { store, update, subscribe, selectedCard } from '../store.js';
import { h, field, textInput, selectInput, range, button, section, debounce, toast } from './dom.js';
import { renderCard, renderBack, artBoxFor } from '../render.js';
import { RANKS, typeForRank, cardName, hasArt } from '../deck.js';
import { suitsFor } from '../suits.js';
import { regions, ratioLabel } from '../layout.js';
import { effectiveDpi, MIN_DPI } from '../images.js';
import { duplicateCard, deleteCard, moveCard, matchArtBox, assetRatio } from '../actions.js';
import { slotControl } from './assetwidgets.js';
import { warningsByCard } from './grid.js';

let root;
let previewBox;
let formBox;
let notesBox;
let cropInputs = null;

export function initEditor(el) {
  root = el;
  previewBox = h('div', { class: 'editor-preview' });
  notesBox = h('div', { class: 'editor-notes' });
  formBox = h('div', { class: 'editor-form' });
  root.replaceChildren(previewBox, notesBox, formBox);
  attachCropDrag();
  subscribe((reason) => {
    if (reason === 'prompts' || reason === 'history' || reason === 'layoutFocus') return;
    if (reason === 'warnings') renderNotes();
    else if (reason === 'change') previewSoon();
    else {
      renderPreview();
      renderForm();
    }
  });
}

const previewSoon = debounce(() => renderPreview(), 40);

function current() {
  return store.ui.selectedId === 'back' ? 'back' : selectedCard();
}

function renderPreview() {
  const c = current();
  const p = store.state;
  if (!c || !p) {
    previewBox.innerHTML = '';
    return;
  }
  const r = c === 'back' ? renderBack(p, { idPrefix: 'edback' }) : renderCard(p, c, { idPrefix: 'ed' });
  previewBox.innerHTML = r.svg;
  previewBox.classList.toggle('can-pan', c !== 'back' && hasArt(c) && !!c.art?.assetId);
  renderNotes(r.info);
}

let lastInfo = null;
function renderNotes(info) {
  if (info !== undefined) lastInfo = info;
  const id = store.ui.selectedId;
  const ws = warningsByCard.get(id) ?? [];
  const notes = ws.map((w) => h('div', { class: 'note warn' }, w));
  if (lastInfo) notes.push(h('div', { class: 'note info' }, lastInfo));
  notesBox.replaceChildren(...notes);
}

function renderForm() {
  cropInputs = null;
  const c = current();
  const p = store.state;
  if (!p || !c) {
    formBox.replaceChildren(h('p', { class: 'muted' }, 'Select a card in the preview to edit it.'));
    return;
  }
  if (c === 'back') {
    formBox.replaceChildren(
      h('h2', {}, 'Card back'),
      slotControl({ label: 'Back image (full bleed, shared by all cards)', get: () => p.images.back, set: (x, id) => { x.images.back = id; } }),
      h('p', { class: 'muted' }, 'One back is used for every card. With "each front followed by a back" page order, it is repeated after every front for duplex printing.'));
    return;
  }

  const idx = p.cards.indexOf(c);
  const set = (fn, reason = 'change') => update(() => fn(c), reason);
  const parts = [h('h2', {}, cardName(c, p.deckType), h('span', { class: 'type-pill' }, typeLabel(c)))];

  parts.push(field('Name', textInput(c.name, (v) => set((x) => { x.name = v; }), { placeholder: cardName({ ...c, name: '' }, p.deckType) }),
    'Shown in this app, in file names and (optionally) on picture cards'));

  if (c.type === 'number' || c.type === 'picture') {
    parts.push(h('div', { class: 'grid2' },
      field('Rank', selectInput(RANKS.map((r) => [r, r]), c.rank, (v) => set((x) => {
        x.rank = v;
        x.type = typeForRank(v);
      }, 'cards'))),
      field('Suit', selectInput(Object.entries(suitsFor(p.deckType)).map(([k, s]) => [k, s.label]), c.suit, (v) => set((x) => { x.suit = v; }, 'cards')))));
  }

  if (c.type === 'joker' || c.type === 'special') {
    parts.push(section('Corner index',
      h('div', { class: 'grid2' },
        field('Label', textInput(c.label, (v) => set((x) => { x.label = v; }))),
        field('Colour', h('input', { type: 'color', value: c.color, onInput: (e) => set((x) => { x.color = e.target.value; }) }))),
      slotControl({ label: 'Corner symbol (replaces the label)', get: () => c.symbolAssetId, set: (x, id) => { cardIn(x).symbolAssetId = id; } })));
  }

  if (hasArt(c)) parts.push(artSection(c));

  if (c.type === 'number') {
    parts.push(section('Pips & suit art',
      h('p', { class: 'muted' }, `Shows ${c.rank} fixed-position pips. The suit art below is shared by all 2–10 cards of this suit.`),
      slotControl({ label: `Suit art: ${suitsFor(p.deckType)[c.suit]?.label}`, get: () => p.images.suitArt[c.suit], set: (x, id) => { x.images.suitArt[c.suit] = id; } }),
      shapeNote(p.assets[p.images.suitArt[c.suit]], regions(p).numArt, 'numberArtBox', 'all 2–10 cards')));
  }

  if (c.type === 'rule') {
    parts.push(section('Rule card text',
      field('Title', textInput(c.title, (v) => set((x) => { x.title = v; }))),
      field('Body', h('textarea', { rows: 12, value: c.body, spellcheck: true, onInput: (e) => set((x) => { x.body = e.target.value; }) }),
        h('span', {}, h('code', {}, '**bold**'), ' ', h('code', {}, '*italic*'), ' ', h('code', {}, '- bullet'), ' ', h('code', {}, '1. numbered'), ' · blank line = new paragraph · text shrinks automatically to fit'))));
  }

  parts.push(section('Card',
    h('div', { class: 'button-row' },
      button('← Move', () => moveCard(c.id, idx - 1), { disabled: idx <= 0, title: 'Move earlier' }),
      button('Move →', () => moveCard(c.id, idx + 1), { disabled: idx >= p.cards.length - 1, title: 'Move later' }),
      button('Duplicate', () => duplicateCard(c.id)),
      button('Delete', () => {
        if (window.confirm(`Delete "${cardName(c, p.deckType)}"?`)) deleteCard(c.id);
      }, { class: 'danger' })),
    h('p', { class: 'muted small-text' }, `Card ${idx + 1} of ${p.cards.length}`)));

  formBox.replaceChildren(...parts);
}

function cardIn(project) {
  return project.cards.find((x) => x.id === store.ui.selectedId);
}

function typeLabel(c) {
  return { number: 'Number', picture: 'Picture', joker: 'Joker', special: 'Special', rule: 'Rule card' }[c.type] ?? c.type;
}

function artSection(c) {
  const p = store.state;
  const a = p.assets[c.art.assetId];
  const box = artBoxFor(p, c);
  const full = c.art.mode === 'full';
  const setCrop = (k) => (v) => update(() => { c.art[k] = v; });
  const zoom = range(c.art.zoom, { min: 1, max: 4, step: 0.01 }, setCrop('zoom'), (v) => `${v.toFixed(2)}×`);
  const x = range(c.art.x, { min: -1, max: 1, step: 0.01 }, setCrop('x'), (v) => v.toFixed(2));
  const y = range(c.art.y, { min: -1, max: 1, step: 0.01 }, setCrop('y'), (v) => v.toFixed(2));
  cropInputs = { zoom, x, y };
  const dpi = a ? effectiveDpi(a, box.w, box.h, { zoom: c.art.zoom }) : null;
  const artTypes = new Set(['picture', 'joker', 'special']);
  const placement = selectInput([
    ['box', 'Art box'],
    ['full', 'Full card, corners fade out'],
  ], c.art.mode ?? 'box', (v) => update(() => { c.art.mode = v; }, 'cards'));
  return section('Artwork',
    slotControl({
      label: `${full ? 'Full card' : 'Art box'} ${box.w.toFixed(1)} × ${box.h.toFixed(1)} mm${full ? ' incl. bleed' : ''}`,
      get: () => c.art.assetId,
      set: (proj, id) => { const t = cardIn(proj); t.art = { assetId: id, zoom: 1, x: 0, y: 0, mode: t.art?.mode ?? 'box' }; },
    }),
    field('Placement', placement, full ? 'Fade size and colour: Layout tab → Corner fades' : null),
    full ? null : shapeNote(a, box, 'artBox', 'all picture cards, Jokers and specials'),
    h('div', { class: 'button-row' }, button(`Use "${full ? 'Full card' : 'Art box'}" for all picture cards`, () => update((proj) => {
      for (const x of proj.cards) if (artTypes.has(x.type)) x.art.mode = c.art.mode ?? 'box';
    }, 'cards'), { class: 'small' })),
    a ? h('div', {},
      field('Zoom', zoom),
      field('Horizontal position', x),
      field('Vertical position', y),
      h('div', { class: 'button-row' }, button('Reset crop', () => update(() => { Object.assign(c.art, { zoom: 1, x: 0, y: 0 }); }, 'cards'), { class: 'small' })),
      h('p', { class: 'muted small-text' }, 'Tip: drag the large preview to reposition, scroll on it to zoom.'),
      dpi !== null ? h('p', { class: dpi < MIN_DPI ? 'warn-text' : 'muted small-text' }, `${Math.round(dpi)} DPI at print size${dpi < MIN_DPI ? ` (below ${MIN_DPI})` : ''}`) : null)
      : h('p', { class: 'muted' }, 'A placeholder is printed until artwork is assigned.'));
}

// When an image's shape differs from its box, say so and offer to match the box to it.
function shapeNote(asset, box, group, scope) {
  const ir = assetRatio(asset);
  if (!ir || !box.w || !box.h) return null;
  const br = box.w / box.h;
  if (Math.abs(ir / br - 1) < 0.02) return h('p', { class: 'muted small-text' }, `Image and art box have the same shape (${ratioLabel(ir)}).`);
  return h('div', { class: 'shape-note' },
    h('p', { class: 'small-text' }, `The image is ${ratioLabel(ir)}, the art box ${ratioLabel(br)}: part of the image is cropped.`),
    button('Match art box to this image', () => {
      matchArtBox(group, asset.id);
      toast(`Art box locked to ${ratioLabel(ir)} for ${scope} (Layout tab; Undo to go back)`);
    }, { class: 'small', title: `Locks the shared art box to the image's aspect ratio. Applies to ${scope}.` }));
}

function setRange(wrapper, v, fmt) {
  if (!wrapper) return;
  wrapper.querySelector('input').value = v;
  wrapper.querySelector('output').textContent = fmt(v);
}

// Drag on the large preview to pan the art; wheel to zoom.
function attachCropDrag() {
  let drag = null;
  const artCard = () => {
    const c = current();
    return c && c !== 'back' && hasArt(c) && c.art?.assetId ? c : null;
  };
  const overflow = (c) => {
    const p = store.state;
    const a = p.assets[c.art.assetId];
    const box = artBoxFor(p, c);
    const [iw, ih] = a.kind === 'svg' ? [a.svg.viewBox[2], a.svg.viewBox[3]] : [a.width, a.height];
    const s = Math.max(box.w / iw, box.h / ih) * c.art.zoom;
    return { ox: iw * s - box.w, oy: ih * s - box.h };
  };
  const syncInputs = (c) => {
    if (!cropInputs) return;
    setRange(cropInputs.zoom, c.art.zoom, (v) => `${v.toFixed(2)}×`);
    setRange(cropInputs.x, c.art.x, (v) => v.toFixed(2));
    setRange(cropInputs.y, c.art.y, (v) => v.toFixed(2));
  };
  previewBox.addEventListener('pointerdown', (e) => {
    const c = artCard();
    if (!c) return;
    previewBox.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, start: { ...c.art }, mmPerPx: regions(store.state).W / previewBox.clientWidth };
  });
  previewBox.addEventListener('pointermove', (e) => {
    const c = artCard();
    if (!drag || !c) return;
    const { ox, oy } = overflow(c);
    const dx = (e.clientX - drag.x) * drag.mmPerPx;
    const dy = (e.clientY - drag.y) * drag.mmPerPx;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    update(() => {
      if (ox > 0.01) c.art.x = clamp(drag.start.x - (2 * dx) / ox);
      if (oy > 0.01) c.art.y = clamp(drag.start.y - (2 * dy) / oy);
    });
    syncInputs(c);
  });
  const end = () => { drag = null; };
  previewBox.addEventListener('pointerup', end);
  previewBox.addEventListener('pointercancel', end);
  previewBox.addEventListener('wheel', (e) => {
    const c = artCard();
    if (!c) return;
    e.preventDefault();
    update(() => { c.art.zoom = Math.max(1, Math.min(4, c.art.zoom * (e.deltaY < 0 ? 1.04 : 1 / 1.04))); });
    syncInputs(c);
  }, { passive: false });
}

