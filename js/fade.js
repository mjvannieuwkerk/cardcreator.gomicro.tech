// Corner fades for full-card art: a transparent PNG overlay that is solid (white by
// default) over the four corner indices and fades out softly around them.
//
// It is an image rather than an SVG gradient because svg2pdf.js ignores gradient
// transparency. PNG alpha becomes a PDF soft mask, so preview, SVG and PDF all match.
// The overlay is identical on every card, so the PDF embeds it only once.

const DPI = 300;
const cache = new Map(); // key -> { dataUrl, objectUrl }

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// geom: { W, H, b, ix: {x0, y0, x1, y1} = top-left index box in mm }
// cfg: { padding, distance, color }
export function cornerFade(geom, cfg) {
  const key = JSON.stringify([geom, cfg]);
  let entry = cache.get(key);
  if (entry) return entry;

  const { W, H, b, ix } = geom;
  const pxPerMm = DPI / 25.4;
  const PW = W + 2 * b;
  const PH = H + 2 * b;
  const w = Math.max(1, Math.round(PW * pxPerMm));
  const h = Math.max(1, Math.round(PH * pxPerMm));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const [r, g, bl] = hexToRgb(cfg.color);

  // Solid region per corner: from the card edge (through the bleed) to the index box + padding.
  const sx = ix.x1 + cfg.padding; // solid extent from the left/right trim edge (mm)
  const sy = ix.y1 + cfg.padding; // solid extent from the top/bottom trim edge (mm)
  const d = Math.max(0.01, cfg.distance);
  const smooth = (t) => t * t * (3 - 2 * t);

  for (let py = 0; py < h; py++) {
    const y = (py + 0.5) / pxPerMm - b; // mm, trim coordinates
    const dy = Math.max(0, Math.min(y, H - y) - sy); // distance beyond the solid band, vertically
    if (dy >= d) continue;
    for (let px = 0; px < w; px++) {
      const x = (px + 0.5) / pxPerMm - b;
      const dx = Math.max(0, Math.min(x, W - x) - sx);
      const dist = Math.hypot(dx, dy); // Euclidean distance → rounded fade outline
      if (dist >= d) continue;
      const a = 1 - smooth(dist / d);
      const i = (py * w + px) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = bl;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const dataUrl = canvas.toDataURL('image/png');
  entry = { dataUrl, objectUrl: null };
  canvas.toBlob((blob) => { entry.objectUrl = URL.createObjectURL(blob); });
  if (cache.size > 12) {
    const [oldKey, old] = cache.entries().next().value;
    if (old.objectUrl) URL.revokeObjectURL(old.objectUrl);
    cache.delete(oldKey);
  }
  cache.set(key, entry);
  return entry;
}
