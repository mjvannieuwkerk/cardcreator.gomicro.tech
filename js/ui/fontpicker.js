// Font family picker: a text field with a dropdown that shows every family
// name in its own typeface, so you can see a font before loading it.
//
// Previews use the browser's FontFace API. Loaded fonts (bundled, uploaded or
// fetched earlier) preview from their bytes; catalog fonts are fetched lazily
// from the Fontsource CDN (small WOFF2, only for rows that scroll into view).

import { h } from './dom.js';
import { listFamilies, familyCategory, familySource, familyBytes } from '../fonts.js';

const previews = new Map(); // family (lower case) -> Promise<css family name | null>
let counter = 0;

function woff2Url(family) {
  const id = family.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `https://cdn.jsdelivr.net/fontsource/fonts/${id}@latest/latin-400-normal.woff2`;
}

// Resolve to a CSS font-family that renders `family`, or null if it can't be found.
export function previewFamily(family) {
  const k = family.trim().toLowerCase();
  if (!k) return Promise.resolve(null);
  if (previews.has(k)) return previews.get(k);
  const cssName = `cc-preview-${++counter}`;
  const bytes = familyBytes(family);
  const face = new FontFace(cssName, bytes ? bytes.slice(0) : `url(${woff2Url(family)})`);
  const p = face.load().then((f) => { document.fonts.add(f); return cssName; }).catch(() => null);
  // Remember only successes, so a family uploaded later can still preview.
  p.then((r) => { if (!r) previews.delete(k); });
  previews.set(k, p);
  return p;
}

function applyPreview(el, family) {
  el.classList.add('fp-pending');
  previewFamily(family).then((css) => {
    el.classList.remove('fp-pending');
    if (css) el.style.fontFamily = `"${css}", ui-serif, serif`;
    else el.classList.add('fp-missing');
  });
}

// Load previews only for rows that are (nearly) visible.
const observer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    observer.unobserve(e.target);
    applyPreview(e.target, e.target.dataset.family);
  }
}, { rootMargin: '120px' });

const SOURCE_TAG = { bundled: 'bundled', upload: 'uploaded', google: 'loaded' };

/**
 * fontPicker(current, onPick) -> element
 * onPick(family) is called when a family is chosen (click or Enter).
 */
export function fontPicker(current, onPick) {
  const input = h('input', { type: 'text', value: current, spellcheck: false, autocomplete: 'off', class: 'fp-input', 'aria-autocomplete': 'list' });
  const toggle = h('button', { type: 'button', class: 'fp-toggle', title: 'Show fonts', tabindex: '-1' }, '▾');
  const list = h('div', { class: 'fp-list', role: 'listbox', hidden: true });
  const wrap = h('div', { class: 'fp' }, input, toggle, list);
  applyPreview(input, current);

  let items = [];
  let active = -1;

  const close = () => {
    list.hidden = true;
    document.removeEventListener('pointerdown', outside, true);
  };
  const outside = (e) => { if (!wrap.contains(e.target)) close(); };
  const choose = (family) => {
    family = family.trim();
    if (!family) return;
    input.value = family;
    input.style.fontFamily = '';
    applyPreview(input, family);
    close();
    onPick(family);
  };
  const setActive = (i) => {
    items[active]?.classList.remove('active');
    active = Math.max(-1, Math.min(items.length - 1, i));
    const el = items[active];
    if (el) { el.classList.add('active'); el.scrollIntoView({ block: 'nearest' }); }
  };

  const build = (filterText) => {
    const q = filterText.trim().toLowerCase();
    const fams = listFamilies().filter((f) => !q || f.toLowerCase().includes(q));
    const groups = new Map();
    for (const f of fams) {
      const cat = familySource(f) === 'upload' ? 'Uploaded' : (familyCategory(f) ?? 'Other');
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat).push(f);
    }
    const order = ['Uploaded', 'Serif', 'Sans serif', 'Display', 'Script', 'Other'];
    list.replaceChildren();
    items = [];
    for (const cat of order) {
      const fs = groups.get(cat);
      if (!fs) continue;
      list.append(h('div', { class: 'fp-group' }, cat));
      for (const f of fs) {
        const src = familySource(f);
        const name = h('span', { class: 'fp-name', 'data-family': f }, f);
        const row = h('div', { class: `fp-item ${f.toLowerCase() === input.value.trim().toLowerCase() ? 'current' : ''}`, role: 'option', title: f },
          name, src ? h('span', { class: 'fp-tag' }, SOURCE_TAG[src] ?? src) : null);
        row.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(f); });
        row.addEventListener('pointerenter', () => setActive(items.indexOf(row)));
        list.append(row);
        items.push(row);
        observer.observe(name);
      }
    }
    const typed = filterText.trim();
    if (typed && !fams.some((f) => f.toLowerCase() === typed.toLowerCase())) {
      const name = h('span', { class: 'fp-name', 'data-family': typed }, typed);
      const row = h('div', { class: 'fp-item fp-custom', role: 'option' },
        name, h('span', { class: 'fp-tag' }, 'load from Google Fonts'));
      row.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(typed); });
      if (fams.length) { list.append(row); items.push(row); } else { list.prepend(row); items.unshift(row); }
      observer.observe(name);
    }
    if (!items.length) list.append(h('div', { class: 'fp-empty' }, 'No matches'));
    active = -1;
  };

  const open = (filterText = '') => {
    build(filterText);
    if (list.hidden) {
      list.hidden = false;
      document.addEventListener('pointerdown', outside, true);
    }
    const cur = items.findIndex((el) => el.classList.contains('current'));
    if (cur >= 0 && !filterText) { setActive(cur); items[cur].scrollIntoView({ block: 'center' }); }
  };

  input.addEventListener('focus', () => { input.select(); open(); });
  input.addEventListener('input', () => { open(input.value); if (input.value.trim()) setActive(0); });
  toggle.addEventListener('click', () => { if (list.hidden) { input.focus(); } else close(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) open(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const el = items[active];
      choose(el && !list.hidden ? el.querySelector('.fp-name').dataset.family : input.value);
    } else if (e.key === 'Escape') { close(); input.value = current; }
    else if (e.key === 'Tab') close();
  });
  return wrap;
}
