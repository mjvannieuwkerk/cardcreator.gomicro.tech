// Live preview grid of all cards (+ the back). Click to select, drag to reorder.

import { store, subscribe, select, emit } from '../store.js';
import { renderCard, renderBack } from '../render.js';
import { cardName } from '../deck.js';
import { moveCard } from '../actions.js';
import { h, debounce } from './dom.js';

export const warningsByCard = new Map();

const tiles = new Map(); // id -> { el, svgBox, label, badge, svg }
let gridEl;
let dragId = null;

export function initGrid(el) {
  gridEl = el;
  subscribe((reason) => {
    if (reason === 'select') markSelection(true);
    else if (reason === 'warnings' || reason === 'prompts' || reason === 'history' || reason === 'layoutFocus') return;
    else if (reason === 'replace' || reason === 'cards') renderAll();
    else renderSoon();
  });
}

const renderSoon = debounce(() => renderAll(), 60);

function makeTile(id) {
  const svgBox = h('div', { class: 'tile-card' });
  const num = h('span', { class: 'tile-num' });
  const label = h('span', { class: 'tile-name' });
  const badge = h('span', { class: 'tile-badge', hidden: true }, '!');
  const el = h('div', {
    class: 'tile', 'data-id': id, tabindex: 0, draggable: id !== 'back',
    onClick: () => select(id),
    onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); } },
  }, svgBox, h('div', { class: 'tile-meta' }, num, label, badge));

  if (id !== 'back') {
    el.addEventListener('dragstart', (e) => {
      dragId = id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/x-card', id);
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', () => {
      dragId = null;
      el.classList.remove('dragging');
      clearDropMarks();
    });
  }
  el.addEventListener('dragover', (e) => {
    if (!dragId || dragId === id) return;
    e.preventDefault();
    e.stopPropagation();
    const after = isAfter(e, el) || id === 'back';
    clearDropMarks();
    el.classList.add(after ? 'drop-after' : 'drop-before');
  });
  el.addEventListener('drop', (e) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    const cards = store.state.cards;
    let to = id === 'back' ? cards.length : cards.findIndex((c) => c.id === id);
    const from = cards.findIndex((c) => c.id === dragId);
    if (id !== 'back' && isAfter(e, el)) to += 1;
    if (from < to) to -= 1;
    const moved = dragId;
    dragId = null;
    clearDropMarks();
    moveCard(moved, to);
    select(moved);
  });
  return { el, svgBox, num, label, badge, svg: null };
}

function isAfter(e, el) {
  const r = el.getBoundingClientRect();
  return e.clientX > r.left + r.width / 2;
}

function clearDropMarks() {
  gridEl.querySelectorAll('.drop-before, .drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
}

export function renderAll() {
  const p = store.state;
  if (!p) return;
  const ids = [...p.cards.map((c) => c.id), 'back'];
  for (const id of [...tiles.keys()]) {
    if (!ids.includes(id)) {
      tiles.get(id).el.remove();
      tiles.delete(id);
      warningsByCard.delete(id);
    }
  }
  let prev = null;
  ids.forEach((id, i) => {
    let t = tiles.get(id);
    if (!t) {
      t = makeTile(id);
      tiles.set(id, t);
    }
    // Keep DOM order in step with the card list without re-creating tiles.
    const expected = prev ? prev.nextSibling : gridEl.firstChild;
    if (expected !== t.el) gridEl.insertBefore(t.el, expected);
    prev = t.el;

    const card = id === 'back' ? null : p.cards[i];
    const r = card ? renderCard(p, card, { mode: 'preview', idPrefix: `t${id}` }) : renderBack(p, { mode: 'preview', idPrefix: 'tback' });
    if (r.svg !== t.svg) {
      t.svgBox.innerHTML = r.svg;
      t.svg = r.svg;
    }
    t.num.textContent = card ? String(i + 1) : '';
    t.label.textContent = card ? cardName(card, p.deckType) : 'Card back';
    t.el.classList.toggle('is-back', !card);
    warningsByCard.set(id, r.warnings);
    t.badge.hidden = !r.warnings.length;
    t.badge.title = r.warnings.join('\n');
  });
  markSelection();
  emit('warnings');
}

function markSelection(scroll = false) {
  for (const [id, t] of tiles) t.el.classList.toggle('selected', id === store.ui.selectedId);
  const sel = tiles.get(store.ui.selectedId);
  if (sel && scroll) sel.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
