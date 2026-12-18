// Thumbnails and "image slot" controls (pick from library or upload).

import { h, selectInput, filePicker } from './dom.js';
import { previewUrl, importImageFile } from '../images.js';
import { store, update } from '../store.js';
import { toast } from './dom.js';

export function assetSrc(a) {
  if (!a) return '';
  if (a.kind === 'raster') return previewUrl(a);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${a.svg.viewBox.join(' ')}" ${a.svg.rootAttrs}>${a.svg.inner}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function thumb(a, cls = 'thumb') {
  return a ? h('img', { class: cls, src: assetSrc(a), alt: a.name, title: a.name }) : h('span', { class: `${cls} empty` }, '—');
}

export function assetOptions() {
  const list = Object.values(store.state.assets).sort((x, y) => x.name.localeCompare(y.name));
  return [['', '— none —'], ...list.map((a) => [a.id, a.name])];
}

// A slot: thumbnail + library select + upload button.
// get(): current asset id; set(project, id): store the new id.
export function slotControl({ label, get, set, hint, accept = 'image/*,.svg' }) {
  const current = store.state.assets[get()] ?? null;
  const onPick = (id) => update((p) => set(p, id || null), 'assets');
  const upload = filePicker('Upload…', { accept }, async ([file]) => {
    try {
      const a = await importImageFile(file);
      update((p) => {
        p.assets[a.id] = a;
        set(p, a.id);
      }, 'assets');
    } catch (e) {
      toast(`${file.name}: ${e.message}`, 'error');
    }
  }, { class: 'small' });
  return h('div', { class: 'slot' },
    thumb(current),
    h('div', { class: 'slot-body' },
      h('span', { class: 'field-label' }, label),
      h('div', { class: 'slot-row' }, selectInput(assetOptions(), get(), onPick), upload),
      hint ? h('span', { class: 'field-hint' }, hint) : null));
}
