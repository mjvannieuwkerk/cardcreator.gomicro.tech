// Card rendering: one function builds the SVG for every output.
//   mode 'preview' – viewBox = trim box (bleed hidden), rounded corners, blob image URLs
//   mode 'export'  – viewBox = trim + bleed, rectangular, embedded data URLs, optional crop marks
// Geometry is identical in both modes (backgrounds always cover the bleed box), so the
// preview shows exactly what gets printed inside the trim line.

import { regions } from './layout.js';
import { ICONS, suitColor } from './suits.js';
import { pipPositions } from './pips.js';
import { cardName } from './deck.js';
import { roleFont, advance, capHeight, textPathData } from './fonts.js';
import { fitRich } from './richtext.js';
import { previewUrl, svgInstance, effectiveDpi, MIN_DPI } from './images.js';
import { cornerFade } from './fade.js';

let renderCounter = 0;
const f = (n) => (Math.round(n * 1000) / 1000).toString();

// idPrefix keeps element ids unique when several cards are inline in one page
// (the preview grid); a stable prefix also makes identical renders identical strings.
// images (export only): Map asset id -> data URL that replaces the original
// (resampled to the export DPI). onImage(asset, wMm, hMm) reports every raster
// placement, so the exporter can work out the print size of each image.
function makeCtx(project, mode, idPrefix, { images = null, onImage = null } = {}) {
  const R = regions(project);
  const prefix = idPrefix ?? `r${(++renderCounter).toString(36)}`;
  let n = 0;
  return {
    project,
    mode,
    R,
    W: R.W,
    H: R.H,
    b: Math.max(0, Number(project.export.bleed) || 0),
    defs: [],
    warnings: [],
    id: (s) => `${prefix}${s}${(++n).toString(36)}`,
    href: (asset) => (mode === 'preview' ? previewUrl(asset) : images?.get(asset.id) ?? asset.dataUrl),
    onImage,
  };
}

function asset(ctx, id) {
  return id ? ctx.project.assets[id] ?? null : null;
}

function warnDpi(ctx, a, w, h, label, opts) {
  const dpi = effectiveDpi(a, w, h, opts);
  if (dpi !== null && dpi < MIN_DPI - 0.5) ctx.warnings.push(`${label}: ${Math.round(dpi)} DPI at print size (needs ${MIN_DPI})`);
}

function wrap(ctx, body, { cropMarks = false } = {}) {
  const { W, H, b, mode } = ctx;
  let open;
  let content = body;
  if (mode === 'preview') {
    const r = Math.min(ctx.project.layout.cornerRadius, W / 2, H / 2);
    const cid = ctx.id('round');
    ctx.defs.push(`<clipPath id="${cid}"><rect x="0" y="0" width="${f(W)}" height="${f(H)}" rx="${f(r)}" ry="${f(r)}"/></clipPath>`);
    open = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${f(W)} ${f(H)}">`;
    content = `<g clip-path="url(#${cid})">${body}</g>`;
  } else {
    const PW = W + 2 * b;
    const PH = H + 2 * b;
    open = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="${f(PW)}mm" height="${f(PH)}mm" viewBox="${f(-b)} ${f(-b)} ${f(PW)} ${f(PH)}">`;
    if (cropMarks) content += cropMarkMarkup(ctx);
  }
  const defs = ctx.defs.length ? `<defs>${ctx.defs.join('')}</defs>` : '';
  return `${open}${defs}${content}</svg>`;
}

function cropMarkMarkup({ W, H, b }) {
  if (b <= 0.2) return '';
  const gap = Math.min(1, b * 0.3);
  const lines = [];
  for (const x of [0, W]) {
    for (const y of [0, H]) {
      const sx = x === 0 ? -1 : 1;
      const sy = y === 0 ? -1 : 1;
      lines.push(`M${f(x + sx * gap)} ${f(y)} L${f(x + sx * b)} ${f(y)}`);
      lines.push(`M${f(x)} ${f(y + sy * gap)} L${f(x)} ${f(y + sy * b)}`);
    }
  }
  const d = lines.join(' ');
  return `<g fill="none"><path d="${d}" stroke="#ffffff" stroke-width="0.4"/><path d="${d}" stroke="#000000" stroke-width="0.12"/></g>`;
}

// --- Primitives -------------------------------------------------------------

function assetDims(a) {
  return a.kind === 'svg' ? [a.svg.viewBox[2], a.svg.viewBox[3]] : [a.width, a.height];
}

function placeAsset(ctx, a, x, y, w, h, tint = null) {
  if (a.kind === 'svg') {
    const inst = svgInstance(a, ctx.id('s'), tint);
    return `<svg x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" viewBox="${a.svg.viewBox.join(' ')}" preserveAspectRatio="none" overflow="hidden" ${inst.attrs}>${inst.inner}</svg>`;
  }
  ctx.onImage?.(a, w, h);
  return `<image x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="none" xlink:href="${ctx.href(a)}"/>`;
}

// Scale to cover the box, then zoom and pan (crop.x / crop.y in -1..1), clipped to the box.
function coverAsset(ctx, a, box, crop = { zoom: 1, x: 0, y: 0 }) {
  const [iw, ih] = assetDims(a);
  const s = Math.max(box.w / iw, box.h / ih) * Math.max(1, crop.zoom || 1);
  const dw = iw * s;
  const dh = ih * s;
  const dx = box.x - ((dw - box.w) / 2) * (1 + (crop.x || 0));
  const dy = box.y - ((dh - box.h) / 2) * (1 + (crop.y || 0));
  const cid = ctx.id('c');
  ctx.defs.push(`<clipPath id="${cid}"><rect x="${f(box.x)}" y="${f(box.y)}" width="${f(box.w)}" height="${f(box.h)}"/></clipPath>`);
  return `<g clip-path="url(#${cid})">${placeAsset(ctx, a, dx, dy, dw, dh)}</g>`;
}

// Fit inside a size × size square centred on (cx, cy).
function containAsset(ctx, a, cx, cy, size, tint) {
  const [iw, ih] = assetDims(a);
  const s = Math.min(size / iw, size / ih);
  return placeAsset(ctx, a, cx - (iw * s) / 2, cy - (ih * s) / 2, iw * s, ih * s, tint);
}

function iconPath(icon, cx, cy, size, color) {
  const k = size / 100;
  return `<path transform="translate(${f(cx - size / 2)} ${f(cy - size / 2)}) scale(${f(k)})" d="${icon.d}" fill="${color}"${icon.fillRule ? ` fill-rule="${icon.fillRule}"` : ''}/>`;
}

function suitSymbol(ctx, suit, cx, cy, size) {
  const p = ctx.project;
  const color = suitColor(p, suit);
  if (p.deckType === 'tichu') {
    const a = asset(ctx, p.images.suitSymbol[suit]);
    if (a) return containAsset(ctx, a, cx, cy, size, p.tichu.tintSymbols ? color : null);
  }
  const icon = ICONS[suit];
  return icon ? iconPath(icon, cx, cy, size, color) : '';
}

function rotated(markup, cx, cy) {
  return `<g transform="rotate(180 ${f(cx)} ${f(cy)})">${markup}</g>`;
}

// Single line of outlined text. align: 'left' | 'center'. Shrinks to maxWidth.
function textLine(font, text, x, baseline, size, color, { align = 'left', maxWidth = Infinity } = {}) {
  if (!text) return { markup: '', size };
  let w = advance(font, text, size);
  if (w > maxWidth && w > 0) {
    size *= maxWidth / w;
    w = maxWidth;
  }
  const x0 = align === 'center' ? x - w / 2 : x;
  const d = textPathData(font, text, x0, baseline, size);
  return { markup: d ? `<path d="${d}" fill="${color}"/>` : '', size };
}

// --- Card parts -------------------------------------------------------------

function background(ctx) {
  const { W, H, b, project } = ctx;
  const bleedBox = { x: -b, y: -b, w: W + 2 * b, h: H + 2 * b };
  let out = `<rect x="${f(bleedBox.x)}" y="${f(bleedBox.y)}" width="${f(bleedBox.w)}" height="${f(bleedBox.h)}" fill="${project.style.frontColor}"/>`;
  const a = asset(ctx, project.images.frontBg);
  if (a) {
    out += coverAsset(ctx, a, bleedBox);
    warnDpi(ctx, a, bleedBox.w, bleedBox.h, 'Front background');
  }
  return out;
}

function corner(ctx, card, cx) {
  const p = ctx.project;
  const ix = p.layout.index;
  const font = roleFont(p, 'index');
  const baseline = ix.y + capHeight(font, ix.rankSize);
  if (card.type === 'number' || card.type === 'picture') {
    const color = suitColor(p, card.suit);
    const t = textLine(font, card.rank ?? '', cx, baseline, ix.rankSize, color, { align: 'center', maxWidth: ix.width });
    const sy = baseline + ix.gap + ix.suitSize / 2;
    return t.markup + suitSymbol(ctx, card.suit, cx, sy, ix.suitSize);
  }
  // Jokers and Tichu specials: uploaded corner symbol, else their label.
  const sym = asset(ctx, card.symbolAssetId);
  if (sym) {
    const tint = p.tichu.tintSymbols ? card.color : null;
    return containAsset(ctx, sym, cx, ix.y + ix.symbolSize / 2, ix.symbolSize, tint);
  }
  return textLine(font, card.label ?? '', cx, baseline, ix.rankSize, card.color, { align: 'center', maxWidth: ix.width }).markup;
}

function corners(ctx, card) {
  const { W, H, project } = ctx;
  const ix = project.layout.index;
  const left = ix.x + ix.width / 2;
  const right = W - ix.x - ix.width / 2;
  const top = corner(ctx, card, left) + corner(ctx, card, right);
  // Bottom corners are the top corners rotated 180° about the card centre.
  const bottom = rotated(corner(ctx, card, left) + corner(ctx, card, right), W / 2, H / 2);
  return `<g>${top}</g>${bottom}`;
}

function placeholder(ctx, box, label) {
  const p = ctx.project;
  const font = roleFont(p, 'title');
  const size = Math.min(4, box.w / 8);
  const cy = box.y + box.h / 2;
  const t1 = textLine(font, label, box.x + box.w / 2, cy, size, '#8a8476', { align: 'center', maxWidth: box.w - 4 });
  const t2 = textLine(roleFont(p, 'body', { italic: true }), 'no artwork yet', box.x + box.w / 2, cy + size * 1.3, size * 0.6, '#a39d90', { align: 'center', maxWidth: box.w - 4 });
  return `<rect x="${f(box.x)}" y="${f(box.y)}" width="${f(box.w)}" height="${f(box.h)}" fill="#f2efe8" stroke="#bdb6a6" stroke-width="0.3" stroke-dasharray="1.2 0.8"/>${t1.markup}${t2.markup}`;
}

function numberCard(ctx, card) {
  const p = ctx.project;
  const { R } = ctx;
  let out = '';
  const art = asset(ctx, p.images.suitArt[card.suit]);
  if (art) {
    out += `<g opacity="${f(p.layout.suitArtOpacity)}">${coverAsset(ctx, art, R.numArt)}</g>`;
    warnDpi(ctx, art, R.numArt.w, R.numArt.h, 'Suit art');
  }
  const value = parseInt(card.rank, 10);
  const { pips, size } = pipPositions(value, R.pip, p.layout.pipArea.pipSize);
  for (const pip of pips) {
    const m = suitSymbol(ctx, card.suit, pip.x, pip.y, size);
    out += pip.rotate ? rotated(m, pip.x, pip.y) : m;
  }
  if (p.deckType === 'tichu') {
    const sym = asset(ctx, p.images.suitSymbol[card.suit]);
    if (sym) warnDpi(ctx, sym, size, size, 'Suit symbol', { contain: true });
  }
  return out;
}

// Box the card's own artwork covers: the fixed art box, or the whole card incl. bleed.
export function artBoxFor(project, card) {
  if (card.art?.mode === 'full') {
    const R = regions(project);
    const b = Math.max(0, Number(project.export.bleed) || 0);
    return { x: -b, y: -b, w: R.W + 2 * b, h: R.H + 2 * b };
  }
  return regions(project).art;
}

// Extent of the top-left corner index (mm), used to size the corner fades.
export function indexExtent(project) {
  const ix = project.layout.index;
  const font = roleFont(project, 'index');
  const suited = capHeight(font, ix.rankSize) + ix.gap + ix.suitSize;
  return { x0: ix.x, y0: ix.y, x1: ix.x + ix.width, y1: ix.y + Math.max(suited, ix.symbolSize) };
}

function fadeOverlay(ctx) {
  const { W, H, b, project } = ctx;
  const cf = project.layout.cornerFade;
  const fade = cornerFade({ W, H, b, ix: indexExtent(project) }, { padding: cf.padding, distance: cf.distance, color: cf.color });
  const href = ctx.mode === 'preview' ? fade.objectUrl ?? fade.dataUrl : fade.dataUrl;
  return `<image x="${f(-b)}" y="${f(-b)}" width="${f(W + 2 * b)}" height="${f(H + 2 * b)}" preserveAspectRatio="none" xlink:href="${href}"/>`;
}

function pictureCard(ctx, card) {
  const p = ctx.project;
  const { R } = ctx;
  const name = cardName(card, p.deckType);
  let out;
  const a = asset(ctx, card.art?.assetId);
  if (a) {
    const box = artBoxFor(p, card);
    out = coverAsset(ctx, a, box, card.art);
    warnDpi(ctx, a, box.w, box.h, 'Artwork', { zoom: card.art.zoom });
    if (card.art.mode === 'full') out += fadeOverlay(ctx);
  } else {
    out = placeholder(ctx, R.art, name);
    ctx.warnings.push('No artwork assigned (placeholder shown)');
  }
  if (p.layout.pictureTitle.show) {
    const band = R.pictureTitle;
    const font = roleFont(p, 'title');
    const size = Math.min(p.layout.pictureTitle.size, band.h * 0.8);
    const baseline = band.y + band.h / 2 + capHeight(font, size) / 2;
    out += `<rect x="${f(band.x)}" y="${f(band.y)}" width="${f(band.w)}" height="${f(band.h)}" fill="#ffffff" fill-opacity="0.82"/>`;
    out += textLine(font, name, band.x + band.w / 2, baseline, size, p.style.titleColor, { align: 'center', maxWidth: band.w - 2 }).markup;
  }
  if (card.type === 'special' && card.symbolAssetId) {
    const s = asset(ctx, card.symbolAssetId);
    if (s) warnDpi(ctx, s, p.layout.index.symbolSize, p.layout.index.symbolSize, 'Corner symbol', { contain: true });
  }
  return out;
}

function ruleCard(ctx, card) {
  const p = ctx.project;
  const { R } = ctx;
  const L = p.layout;
  let out = '';
  const tFont = roleFont(p, 'title');
  if (card.title) {
    const size = Math.min(L.ruleTitle.size, R.ruleTitle.h);
    const baseline = R.ruleTitle.y + R.ruleTitle.h / 2 + capHeight(tFont, size) / 2;
    out += textLine(tFont, card.title, R.ruleTitle.x + R.ruleTitle.w / 2, baseline, size, p.style.titleColor, { align: 'center', maxWidth: R.ruleTitle.w }).markup;
  }
  const fontFor = ({ bold, italic }) => roleFont(p, 'body', { bold, italic });
  const box = R.ruleText;
  const res = fitRich(card.body ?? '', fontFor, box, L.ruleText.size, Math.min(L.ruleText.minSize, L.ruleText.size), L.ruleText.lineHeight);
  const color = p.style.textColor;
  const ds = [];
  for (const line of res.lines) {
    const baseline = box.y + line.y + res.size * 0.8;
    if (line.marker) ds.push(textPathData(fontFor({}), line.marker, box.x, baseline, res.size));
    for (const pc of line.pieces) ds.push(textPathData(pc.font, pc.text, box.x + line.indent + pc.x, baseline, res.size));
  }
  if (ds.length) out += `<path d="${ds.join(' ')}" fill="${color}"/>`;
  if (res.overflow) ctx.warnings.push(`Text does not fit, even at the minimum size (${L.ruleText.minSize} mm). Shorten it or enlarge the text area.`);
  else if (res.size < L.ruleText.size - 1e-6) ctx.info = `Text shrunk to ${res.size.toFixed(2)} mm to fit`;
  return out;
}

// --- Public API -------------------------------------------------------------

export function renderCard(project, card, { mode = 'preview', cropMarks = false, idPrefix, images, onImage } = {}) {
  const ctx = makeCtx(project, mode, idPrefix, { images, onImage });
  let body = background(ctx);
  switch (card.type) {
    case 'number': body += numberCard(ctx, card); break;
    case 'picture':
    case 'joker':
    case 'special': body += pictureCard(ctx, card); break;
    case 'rule': body += ruleCard(ctx, card); break;
    default: break;
  }
  if (card.type !== 'rule') body += corners(ctx, card);
  return { svg: wrap(ctx, body, { cropMarks }), warnings: ctx.warnings, info: ctx.info ?? null };
}

export function renderBack(project, { mode = 'preview', cropMarks = false, idPrefix, images, onImage } = {}) {
  const ctx = makeCtx(project, mode, idPrefix, { images, onImage });
  const { W, H, b } = ctx;
  const box = { x: -b, y: -b, w: W + 2 * b, h: H + 2 * b };
  const a = asset(ctx, project.images.back);
  let body;
  if (a) {
    body = coverAsset(ctx, a, box);
    warnDpi(ctx, a, box.w, box.h, 'Card back');
  } else {
    const c = project.style.backColor;
    const inset = 4;
    body = `<rect x="${f(box.x)}" y="${f(box.y)}" width="${f(box.w)}" height="${f(box.h)}" fill="${c}"/>`
      + `<rect x="${inset}" y="${inset}" width="${f(W - 2 * inset)}" height="${f(H - 2 * inset)}" rx="2" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.5"/>`
      + iconPath(ICONS.star, W / 2, H / 2, Math.min(W, H) * 0.3, '#ffffff');
    ctx.warnings.push('No card back image assigned (placeholder shown)');
  }
  return { svg: wrap(ctx, body, { cropMarks }), warnings: ctx.warnings, info: null };
}

export function pageSize(project) {
  const R = regions(project);
  const b = Math.max(0, Number(project.export.bleed) || 0);
  return { w: R.W + 2 * b, h: R.H + 2 * b };
}
