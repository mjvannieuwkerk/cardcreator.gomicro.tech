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
  const opts = { mode: 'export', cropMarks: project.export.cropMarks };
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
  const opts = { mode: 'export', cropMarks: project.export.cropMarks };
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
