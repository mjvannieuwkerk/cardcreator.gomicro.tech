// PDF export (jsPDF + svg2pdf.js, exact millimetres, one card per page) and
// SVG export (one file per card + the back, zipped with JSZip).
// Both use the same SVG that renderCard / renderBack produce for the preview.

import { renderCard, renderBack, pageSize } from './render.js';
import { cardName } from './deck.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

function slug(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 40) || 'card';
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function fileBase(project) {
  return slug(project.name || 'cards');
}

// Page sequence: fronts then one back, or front/back pairs for duplex printing.
export function pagePlan(project) {
  const fronts = project.cards.map((c) => ({ kind: 'front', card: c }));
  if (project.export.pageOrder === 'interleaved') return fronts.flatMap((p) => [p, { kind: 'back' }]);
  return [...fronts, { kind: 'back' }];
}

// --- Image resolution -------------------------------------------------------

export const DPI_OPTIONS = [
  [150, '150 DPI (draft, small file)'],
  [300, '300 DPI (print, recommended)'],
  [450, '450 DPI'],
  [600, '600 DPI (fine art)'],
  [0, 'Original (no resampling)'],
];

export function exportDpi(project) {
  const d = project.export.dpi;
  return d === 0 ? 0 : Number(d) > 0 ? Number(d) : 300;
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

// Scale down in steps of at most 2× for smooth, alias-free results.
async function resample(asset, w, h) {
  let src = await loadImg(asset.dataUrl);
  let cw = asset.width;
  let ch = asset.height;
  let canvas;
  do {
    cw = Math.max(w, Math.round(cw / 2));
    ch = Math.max(h, Math.round(ch / 2));
    canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, cw, ch);
    src = canvas;
  } while (cw > w || ch > h);
  return asset.mime === 'image/jpeg' ? canvas.toDataURL('image/jpeg', 0.92) : canvas.toDataURL('image/png');
}

// Pages to render: identical back pages are rendered once.
function uniquePages(project) {
  return [...project.cards.map((c) => ({ kind: 'front', card: c })), { kind: 'back' }];
}

function renderPage(project, page, opts) {
  return page.kind === 'back' ? renderBack(project, opts) : renderCard(project, page.card, opts);
}

/**
 * Resample raster images that are sharper than the export DPI needs.
 * Each image is sized for the largest size it prints at anywhere in the deck
 * (including the part cropped off by the art box and the bleed), so nothing
 * prints below the chosen DPI. Images that are already at or below it are
 * left untouched (never upscaled). Returns Map id -> data URL, or null.
 */
export async function prepareImages(project, onProgress = () => {}) {
  const dpi = exportDpi(project);
  if (!dpi) return null;
  const need = new Map(); // asset id -> required scale (target px / original px)
  const onImage = (a, w, h) => {
    if (a.kind !== 'raster' || !a.width || !a.height) return;
    const scale = Math.max((w / 25.4) * dpi / a.width, (h / 25.4) * dpi / a.height);
    need.set(a.id, Math.max(need.get(a.id) ?? 0, scale));
  };
  for (const page of uniquePages(project)) renderPage(project, page, { mode: 'export', onImage });
  const todo = [...need].filter(([, s]) => s < 0.97);
  const out = new Map();
  for (let i = 0; i < todo.length; i++) {
    const [id, scale] = todo[i];
    onProgress(i, todo.length);
    await tick();
    const a = project.assets[id];
    const w = Math.max(1, Math.ceil(a.width * scale));
    const h = Math.max(1, Math.ceil(a.height * scale));
    try {
      out.set(id, await resample(a, w, h));
    } catch (e) {
      console.warn(`Keeping ${a.name} at full resolution:`, e);
    }
  }
  return out;
}

export async function exportPdf(project, onProgress = () => {}) {
  const { jsPDF } = window.jspdf;
  const { w, h } = pageSize(project);
  const orientation = w > h ? 'landscape' : 'portrait';
  const doc = new jsPDF({ unit: 'mm', format: [w, h], orientation, compress: true, putOnlyUsedFonts: true });
  doc.setProperties({ title: project.name || 'Cards', creator: 'Card Creator' });

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-20000px;top:0;width:400px;height:600px;overflow:hidden;';
  document.body.appendChild(host);
  const plan = pagePlan(project);
  const images = await prepareImages(project, (i, n) => onProgress(0, plan.length, `Resampling images ${i + 1} / ${n}`));
  const opts = { mode: 'export', cropMarks: project.export.cropMarks, images };
  let backSvg = null;
  try {
    for (let i = 0; i < plan.length; i++) {
      onProgress(i, plan.length);
      await tick();
      const page = plan[i];
      const svg = page.kind === 'back' ? (backSvg ??= renderBack(project, opts).svg) : renderCard(project, page.card, opts).svg;
      const el = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
      host.replaceChildren(el);
      if (i > 0) doc.addPage([w, h], orientation);
      await doc.svg(el, { x: 0, y: 0, width: w, height: h });
    }
    onProgress(plan.length, plan.length);
    download(doc.output('blob'), `${fileBase(project)}.pdf`);
  } finally {
    host.remove();
  }
}

export async function exportSvgZip(project, onProgress = () => {}) {
  const zip = new window.JSZip();
  const images = await prepareImages(project, (i, n) => onProgress(0, project.cards.length + 1, `Resampling images ${i + 1} / ${n}`));
  const opts = { mode: 'export', cropMarks: project.export.cropMarks, images };
  const n = project.cards.length;
  const pad = String(n).length;
  for (let i = 0; i < n; i++) {
    onProgress(i, n + 1);
    if (i % 8 === 0) await tick();
    const c = project.cards[i];
    const name = `${String(i + 1).padStart(pad, '0')}-${slug(cardName(c, project.deckType))}.svg`;
    zip.file(name, `<?xml version="1.0" encoding="UTF-8"?>\n${renderCard(project, c, opts).svg}`);
  }
  zip.file('back.svg', `<?xml version="1.0" encoding="UTF-8"?>\n${renderBack(project, opts).svg}`);
  onProgress(n + 1, n + 1);
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  download(blob, `${fileBase(project)}-svg.zip`);
}

export { download };
