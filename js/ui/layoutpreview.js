// Large live preview with layout guides, shown in the centre while the Layout tab is open.
// Uses the same renderer as everything else; the guides are a separate overlay SVG.

import { store, subscribe, select } from '../store.js';
import { renderCard } from '../render.js';
import { regions } from '../layout.js';
import { indexExtent } from '../render.js';
import { cardName } from '../deck.js';
import { h, checkbox, button, debounce } from './dom.js';

export const GUIDE_COLORS = {
  index: '#e8590c',
  pipArea: '#1c7ed6',
  artBox: '#2f9e44',
  numberArtBox: '#66a80f',
  pictureTitle: '#ae3ec9',
  ruleTitle: '#f08c00',
  ruleText: '#0c8599',
  trim: '#d6336c',
};
const GUIDE_LABELS = {
  index: 'Corner index', pipArea: 'Pip area', artBox: 'Art box', numberArtBox: 'Number art box', pictureTitle: 'Picture title',
  ruleTitle: 'Rule title', ruleText: 'Rule text', trim: 'Cut line',
};
const SAMPLE_KINDS = [
  ['ten', '10 (pips)'],
  ['seven', '7 (pips)'],
  ['picture', 'Picture card'],
  ['ace', 'Ace'],
  ['special', 'Joker / special'],
  ['rule', 'Rule card'],
];

const opts = { guides: true, bleed: false, width: 260, samples: { ten: true, seven: true, picture: true, ace: false, special: false, rule: true } };
let root;
let cardsBox;
let legendBox;
let stripBox;
let stripSig = '';
let visible = false;

export function initLayoutPreview(el) {
  root = el;
  subscribe((reason) => {
    if (!visible || reason === 'prompts' || reason === 'warnings' || reason === 'history') return;
    if (reason === 'layoutFocus') renderCards();
    else if (reason === 'select') { renderCards(); markStrip(); }
    else renderSoon();
  });
}

const renderSoon = debounce(() => { renderCards(); renderStrip(); }, 30);

export function showLayoutPreview(on) {
  visible = on;
  root.hidden = !on;
  document.getElementById('grid').hidden = on;
  document.querySelector('.preview-toolbar').hidden = on;
  if (on) build();
}

function build() {
  const toolbar = h('div', { class: 'lp-toolbar' },
    checkbox('Guides', opts.guides, (v) => { opts.guides = v; renderCards(); }),
    checkbox('Show bleed', opts.bleed, (v) => { opts.bleed = v; renderCards(); }),
    h('span', { class: 'lp-sep' }),
    ...SAMPLE_KINDS.map(([k, label]) => checkbox(label, opts.samples[k], (v) => { opts.samples[k] = v; renderCards(); })),
    h('label', { class: 'zoom lp-size' }, 'Size',
      h('input', { type: 'range', min: 160, max: 520, value: opts.width, onInput: (e) => { opts.width = +e.target.value; root.style.setProperty('--lp-w', `${opts.width}px`); } })));
  legendBox = h('div', { class: 'lp-legend' });
  cardsBox = h('div', { class: 'lp-cards' });
  stripBox = h('div', { class: 'lp-strip-cards' });
  stripSig = '';
  const strip = h('div', { class: 'lp-strip' },
    button('‹', () => step(-1), { class: 'small', title: 'Previous card (←)' }),
    stripBox,
    button('›', () => step(1), { class: 'small', title: 'Next card (→)' }));
  root.style.setProperty('--lp-w', `${opts.width}px`);
  root.replaceChildren(toolbar, legendBox, cardsBox, strip);
  renderCards();
  renderStrip();
}

// Browse the whole deck below the samples; the selected card is shown first, large.
function step(dir) {
  const cards = store.state.cards;
  const i = cards.findIndex((c) => c.id === store.ui.selectedId);
  const next = cards[Math.min(cards.length - 1, Math.max(0, (i < 0 ? 0 : i + dir)))];
  if (next) select(next.id);
}

document.addEventListener('keydown', (e) => {
  if (!visible || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const t = e.target;
  if (t.closest && t.closest('input, textarea, select, [contenteditable]')) return;
  e.preventDefault();
  step(e.key === 'ArrowLeft' ? -1 : 1);
});


function renderStrip() {
  if (!visible || !stripBox) return;
  const p = store.state;
  // Thumbnails only change when the project does; re-render them lazily.
  const sig = JSON.stringify([p.cards, p.layout, p.cardSize, p.style, p.images, p.fonts]);
  if (sig === stripSig) return markStrip();
  stripSig = sig;
  stripBox.replaceChildren(...p.cards.map((card) => h('button', {
    type: 'button', class: 'lp-thumb', 'data-id': card.id, title: cardName(card, p.deckType),
    onClick: () => select(card.id),
    html: renderCard(p, card, { mode: 'preview', idPrefix: `ls${card.id}` }).svg,
  })));
  markStrip();
}

function markStrip() {
  if (!stripBox) return;
  let active = null;
  for (const b of stripBox.children) {
    const on = b.dataset.id === store.ui.selectedId;
    b.classList.toggle('active', on);
    if (on) active = b;
  }
  active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function pickSamples(p) {
  const sel = p.cards.find((c) => c.id === store.ui.selectedId);
  const first = (fn) => p.cards.find(fn);
  const out = [];
  const push = (c) => { if (c && !out.includes(c)) out.push(c); };
  push(sel);
  if (opts.samples.ten) push(first((c) => c.type === 'number' && c.rank === '10'));
  if (opts.samples.seven) push(first((c) => c.type === 'number' && c.rank === '7'));
  // Samples of the selected card's kind are replaced by the selected card itself.
  const kind = (c) => (c.type === 'picture' ? (c.rank === 'A' ? 'ace' : 'picture') : c.type === 'joker' ? 'special' : c.type);
  const has = (k) => sel && kind(sel) === k;
  if (opts.samples.picture && !has('picture')) push(first((c) => kind(c) === 'picture'));
  if (opts.samples.ace && !has('ace')) push(first((c) => kind(c) === 'ace'));
  if (opts.samples.special && !has('special')) push(first((c) => kind(c) === 'special'));
  if (opts.samples.rule && !has('rule')) push(first((c) => c.type === 'rule'));
  return out;
}

function renderCards() {
  if (!visible || !cardsBox) return;
  const p = store.state;
  const samples = pickSamples(p);
  const focus = store.ui.layoutFocus ?? null;
  const used = new Set();
  cardsBox.replaceChildren(...samples.map((card) => {
    const r = renderCard(p, card, { mode: opts.bleed ? 'export' : 'preview', idPrefix: `lp${card.id}` });
    const box = h('div', { class: 'lp-card', html: r.svg });
    if (opts.guides) {
      const g = guideSvg(p, card, focus, used);
      box.insertAdjacentHTML('beforeend', g);
    }
    return h('figure', { class: `lp-figure ${card.id === store.ui.selectedId ? 'selected' : ''}`, onClick: () => select(card.id), title: 'Click to edit this card' },
      box, h('figcaption', {}, cardName(card, p.deckType)));
  }));
  if (!samples.length) cardsBox.replaceChildren(h('p', { class: 'muted' }, p.cards.some((c) => c.type === 'rule') || !opts.samples.rule ? 'Select at least one sample above.' : 'No matching cards in this deck (add a rule card in the Deck tab).'));
  if (opts.bleed) used.add('trim');
  legendBox.replaceChildren(...(opts.guides ? [...used] : []).map((k) => h('span', { class: `lp-key ${focus === k ? 'focus' : ''}` },
    h('i', { style: `background:${GUIDE_COLORS[k]}` }), GUIDE_LABELS[k])));
}

const f = (n) => (Math.round(n * 1000) / 1000).toString();

function guideSvg(p, card, focus, used) {
  const R = regions(p);
  const { W, H } = R;
  const b = opts.bleed ? Math.max(0, Number(p.export.bleed) || 0) : 0;
  const shapes = [];
  const rect = (key, x, y, w, hh) => {
    used.add(key);
    const c = GUIDE_COLORS[key];
    const on = focus === key;
    shapes.push(`<rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, hh))}" fill="${c}" fill-opacity="${on ? 0.22 : 0.07}" stroke="${c}" stroke-width="${on ? 0.55 : 0.25}"${on ? '' : ' stroke-dasharray="1 0.6"'}/>`);
  };
  if (card.type !== 'rule') {
    const e = indexExtent(p);
    const w = e.x1 - e.x0;
    const hh = e.y1 - e.y0;
    rect('index', e.x0, e.y0, w, hh);
    rect('index', W - e.x1, e.y0, w, hh);
    rect('index', e.x0, H - e.y1, w, hh);
    rect('index', W - e.x1, H - e.y1, w, hh);
  }
  const numOwn = p.layout.numberArtBox && !p.layout.numberArtBox.same;
  const bounds = (key, A, B) => {
    if (!A.lockAspect) return;
    shapes.push(`<rect x="${f(B.x)}" y="${f(B.y)}" width="${f(B.w)}" height="${f(B.h)}" fill="none" stroke="${GUIDE_COLORS[key]}" stroke-opacity="0.5" stroke-width="0.2" stroke-dasharray="0.4 0.8"/>`);
  };
  if (card.type === 'number') {
    if (numOwn) {
      bounds('numberArtBox', p.layout.numberArtBox, R.numArtBounds);
      rect('numberArtBox', R.numArt.x, R.numArt.y, R.numArt.w, R.numArt.h);
    } else {
      bounds('artBox', p.layout.artBox, R.artBounds);
      rect('artBox', R.art.x, R.art.y, R.art.w, R.art.h);
    }
    rect('pipArea', R.pip.x, R.pip.y, R.pip.w, R.pip.h);
  }
  if (card.type === 'picture' || card.type === 'joker' || card.type === 'special') {
    bounds('artBox', p.layout.artBox, R.artBounds);
    rect('artBox', R.art.x, R.art.y, R.art.w, R.art.h);
    if (p.layout.pictureTitle.show) rect('pictureTitle', R.pictureTitle.x, R.pictureTitle.y, R.pictureTitle.w, R.pictureTitle.h);
  }
  if (card.type === 'rule') {
    rect('ruleTitle', R.ruleTitle.x, R.ruleTitle.y, R.ruleTitle.w, R.ruleTitle.h);
    rect('ruleText', R.ruleText.x, R.ruleText.y, R.ruleText.w, R.ruleText.h);
  }
  if (b > 0) shapes.push(`<rect x="0" y="0" width="${f(W)}" height="${f(H)}" fill="none" stroke="${GUIDE_COLORS.trim}" stroke-width="0.3" stroke-dasharray="1.5 1"/>`);
  const vb = b > 0 ? `${f(-b)} ${f(-b)} ${f(W + 2 * b)} ${f(H + 2 * b)}` : `0 0 ${f(W)} ${f(H)}`;
  return `<svg class="lp-guides" xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" aria-hidden="true">${shapes.join('')}</svg>`;
}
