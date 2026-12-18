// Image library: import, SVG cleanup, auto-matching by file name, DPI checks.
//
// Asset: { id, name, kind: 'raster' | 'svg', mime, width, height,
//          dataUrl,                      // raster: PNG or JPEG data URL
//          svg: { viewBox, rootAttrs, inner } }   // svg: cleaned, inlinable markup

import { uid } from './store.js';
import { suitsFor } from './suits.js';
import { TICHU_SPECIALS } from './deck.js';

export const MIN_DPI = 300;

// --- Import -----------------------------------------------------------------

export function isImageFile(file) {
  return /^image\//.test(file.type) || /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(file.name);
}

export async function importImageFile(file) {
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  if (isSvg) {
    const svg = sanitizeSvg(await file.text());
    return { id: uid('a'), name: file.name, kind: 'svg', mime: 'image/svg+xml', width: svg.viewBox[2], height: svg.viewBox[3], svg };
  }
  let dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);
  let mime = file.type;
  // jsPDF embeds PNG and JPEG directly; convert anything else to PNG once, here.
  if (!/^image\/(png|jpeg)$/.test(mime)) {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    dataUrl = canvas.toDataURL('image/png');
    mime = 'image/png';
  }
  return { id: uid('a'), name: file.name, kind: 'raster', mime, width: img.naturalWidth, height: img.naturalHeight, dataUrl };
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

// Blob URLs keep the preview DOM light; exports always use the embedded data URL.
const objectUrls = new Map();
export function previewUrl(asset) {
  if (asset.kind !== 'raster') return null;
  let url = objectUrls.get(asset.id);
  if (!url) {
    const [head, b64] = asset.dataUrl.split(',');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    url = URL.createObjectURL(new Blob([bytes], { type: head.slice(5).split(';')[0] }));
    objectUrls.set(asset.id, url);
  }
  return url;
}

export function releasePreviewUrl(id) {
  const url = objectUrls.get(id);
  if (url) URL.revokeObjectURL(url);
  objectUrls.delete(id);
}

// --- SVG cleanup ------------------------------------------------------------
// Removes scripts and external references and folds CSS (<style>, class, style="")
// into presentation attributes so svg2pdf and other tools render it identically.

const STYLE_PROPS = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity',
  'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'opacity'];
const STOP_PROPS = ['stop-color', 'stop-opacity'];
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'use', 'image']);
const CONTAINERS_HIDDEN = new Set(['defs', 'symbol', 'clipPath', 'mask', 'pattern', 'marker', 'linearGradient', 'radialGradient']);
const DROP_TAGS = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'audio', 'video', 'metadata', 'title', 'desc'];

export function sanitizeSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error('Not a valid SVG file');

  for (const tag of DROP_TAGS) root.querySelectorAll(tag).forEach((n) => n.remove());
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) {
      const n = attr.name.toLowerCase();
      if (n.startsWith('on')) el.removeAttribute(attr.name);
      if ((n === 'href' || n === 'xlink:href') && !/^(#|data:image\/(png|jpe?g);)/i.test(attr.value.trim())) el.removeAttribute(attr.name);
    }
  }

  if (root.querySelector('style') || root.querySelector('[class],[style]') || root.hasAttribute('style')) foldStyles(root);

  const viewBox = parseViewBox(root);
  const skip = new Set(['xmlns', 'width', 'height', 'x', 'y', 'viewbox', 'preserveaspectratio', 'version', 'id', 'class', 'style']);
  const rootAttrs = [...root.attributes]
    .filter((a) => !skip.has(a.name.toLowerCase()) && !a.name.startsWith('xmlns') && !a.name.includes(':'))
    .map((a) => `${a.name}="${escapeAttr(a.value)}"`).join(' ');
  const ser = new XMLSerializer();
  const inner = [...root.childNodes].map((n) => (n.nodeType === 1 ? ser.serializeToString(n) : n.nodeType === 3 ? escapeText(n.data) : '')).join('')
    .replace(/ xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')
    .replace(/ xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/g, '');
  return { viewBox, rootAttrs, inner };
}

function foldStyles(root) {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-10000px;top:0;width:100px;height:100px;visibility:hidden;';
  const live = document.importNode(root, true);
  host.appendChild(live);
  document.body.appendChild(host);
  try {
    const src = [root, ...root.querySelectorAll('*')];
    const dst = [live, ...live.querySelectorAll('*')];
    src.forEach((el, i) => {
      const tag = el.localName;
      const cs = getComputedStyle(dst[i]);
      const props = tag === 'stop' ? STOP_PROPS : SHAPES.has(tag) ? STYLE_PROPS : null;
      if (props) {
        for (const p of props) {
          let v = cs.getPropertyValue(p);
          if (!v) continue;
          v = v.replace(/url\("?([^")]+)"?\)/g, 'url($1)').replace(/url\([^#)]*#/, 'url(#');
          el.setAttribute(p, v);
        }
        if (cs.display === 'none' && !insideHidden(el)) el.setAttribute('display', 'none');
      }
    });
  } finally {
    host.remove();
  }
  root.querySelectorAll('style').forEach((n) => n.remove());
  for (const el of [root, ...root.querySelectorAll('*')]) {
    el.removeAttribute('class');
    el.removeAttribute('style');
  }
}

function insideHidden(el) {
  for (let p = el.parentElement; p; p = p.parentElement) if (CONTAINERS_HIDDEN.has(p.localName)) return true;
  return false;
}

function parseViewBox(root) {
  const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) return vb;
  const w = parseFloat(root.getAttribute('width')) || 100;
  const h = parseFloat(root.getAttribute('height')) || 100;
  return [0, 0, w, h];
}

export function escapeAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function escapeText(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

// Inline-able markup with ids made unique for this instance, optionally tinted.
export function svgInstance(asset, prefix, tint) {
  const fix = (s) => s
    .replace(/\bid="([^"]+)"/g, `id="${prefix}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}-$1)`)
    .replace(/(xlink:href|href)="#([^"]+)"/g, `$1="#${prefix}-$2"`);
  let attrs = fix(asset.svg.rootAttrs);
  let inner = fix(asset.svg.inner);
  if (tint) {
    const paint = (s) => s.replace(/\b(fill|stroke|stop-color)="(?!none|url)[^"]*"/g, `$1="${tint}"`);
    inner = paint(inner);
    attrs = `${paint(attrs.replace(/\bfill="[^"]*"/, ''))} fill="${tint}"`;
  }
  return { attrs, inner };
}

// --- DPI --------------------------------------------------------------------

// Effective DPI of an image scaled to cover (or fit inside) a box in mm.
export function effectiveDpi(asset, boxW, boxH, { zoom = 1, contain = false } = {}) {
  if (!asset || asset.kind !== 'raster' || !boxW || !boxH) return null;
  const s = contain ? Math.min(boxW / asset.width, boxH / asset.height) : Math.max(boxW / asset.width, boxH / asset.height) * zoom;
  return 25.4 / s; // pixels per inch
}

// --- Auto-matching by file name ---------------------------------------------

const RANK_ALIASES = { a: 'A', ace: 'A', k: 'K', king: 'K', q: 'Q', queen: 'Q', j: 'J', jack: 'J' };
for (let i = 2; i <= 10; i++) RANK_ALIASES[String(i)] = String(i);
RANK_ALIASES.t = '10';

const SUIT_ALIASES = {
  spades: ['spades', 'spade'], hearts: ['hearts', 'heart'], diamonds: ['diamonds', 'diamond'], clubs: ['clubs', 'club'],
  jade: ['jade', 'jades'], sword: ['sword', 'swords'], pagoda: ['pagoda', 'pagodas'], star: ['star', 'stars'],
};
const SUIT_LETTERS = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const SPECIAL_ALIASES = { mahjong: ['mahjong', 'majong', 'mahjongg', 'sparrow'], dog: ['dog', 'hound'], phoenix: ['phoenix', 'phenix'], dragon: ['dragon'] };
const SYMBOL_WORDS = ['symbol', 'icon', 'pip', 'suit', 'sym'];
const BG_WORDS = ['bg', 'background', 'backdrop', 'art', 'artwork'];

// Returns { target, suit?, cardId?, label } or null.
export function matchFileName(fileName, project) {
  const base = fileName.toLowerCase().replace(/\.[a-z0-9]+$/, '');
  const t = base.split(/[^a-z0-9]+/).filter(Boolean);
  // Split tokens like "jadek" / "k_jade" stay as they are; also split letter+digit runs ("jade10").
  const tokens = t.flatMap((x) => x.match(/[a-z]+|\d+/g) ?? []);
  const flat = tokens.join('');
  const has = (list) => list.some((w) => tokens.includes(w));
  const deckSuits = Object.keys(suitsFor(project.deckType));

  let suit = deckSuits.find((s) => has(SUIT_ALIASES[s] ?? [s]));
  const rankTok = tokens.find((x) => RANK_ALIASES[x] && (x.length > 1 || /\d/.test(x) || tokens.length <= 3));
  let rank = rankTok ? RANK_ALIASES[rankTok] : null;
  // Short codes for the regular deck: "AS", "QH", "10D", "KC" (also "SA", "HQ"…).
  if (!suit && project.deckType === 'regular') {
    for (const x of t) {
      const rankFirst = x.match(/^(10|[2-9ajqkt])([shdc])$/);
      const suitFirst = x.match(/^([shdc])(10|[2-9ajqkt])$/);
      if (rankFirst || suitFirst) {
        rank = RANK_ALIASES[rankFirst ? rankFirst[1] : suitFirst[2]];
        suit = SUIT_LETTERS[rankFirst ? rankFirst[2] : suitFirst[1]];
        break;
      }
    }
  }
  if (!suit && rank && project.deckType === 'regular') {
    const letter = tokens.find((x) => SUIT_LETTERS[x] && x !== rankTok);
    if (letter) suit = SUIT_LETTERS[letter];
  }
  const isSymbol = has(SYMBOL_WORDS);
  const isBg = has(BG_WORDS);

  if ((has(['back', 'cardback', 'reverse']) || flat === 'cardback') && !suit) return { target: 'back', label: 'Card back' };

  if (suit) {
    if (rank) {
      const card = project.cards.find((c) => c.suit === suit && c.rank === rank);
      if (card && card.type === 'picture') return { target: 'cardArt', cardId: card.id, label: `Art: ${card.rank} ${suit}` };
      if (card && isBg) return { target: 'suitArt', suit, label: `Suit art: ${suit}` };
      return null;
    }
    if (isSymbol && project.deckType === 'tichu') return { target: 'suitSymbol', suit, label: `Suit symbol: ${suit}` };
    if (isBg) return { target: 'suitArt', suit, label: `Suit art: ${suit}` };
    if (project.deckType === 'tichu') return { target: 'suitSymbol', suit, label: `Suit symbol: ${suit}` };
    return { target: 'suitArt', suit, label: `Suit art: ${suit}` };
  }

  if (project.deckType === 'tichu') {
    const special = Object.keys(TICHU_SPECIALS).find((k) => has(SPECIAL_ALIASES[k]) || flat.includes(k));
    if (special) {
      const card = project.cards.find((c) => c.type === 'special' && c.special === special);
      if (card) {
        return isSymbol
          ? { target: 'cardSymbol', cardId: card.id, label: `Corner symbol: ${TICHU_SPECIALS[special].name}` }
          : { target: 'cardArt', cardId: card.id, label: `Art: ${TICHU_SPECIALS[special].name}` };
      }
    }
  }

  if (has(['joker', 'jokers', 'jkr']) || flat.startsWith('joker')) {
    const jokers = project.cards.filter((c) => c.type === 'joker');
    const n = parseInt(tokens.find((x) => /^\d+$/.test(x)) ?? '', 10);
    const card = Number.isFinite(n) ? jokers[n - 1] : jokers.find((c) => !c.art.assetId) ?? jokers[0];
    if (card) return { target: isSymbol ? 'cardSymbol' : 'cardArt', cardId: card.id, label: `${isSymbol ? 'Corner symbol' : 'Art'}: ${card.name || 'Joker'}` };
  }

  // Named after a suit of the other deck (e.g. hearts_bg.png in a Tichu deck): leave unassigned.
  if (Object.values(SUIT_ALIASES).some((list) => has(list))) return null;
  if (isBg || has(['front', 'base', 'face'])) return { target: 'frontBg', label: 'Front background' };
  return null;
}

// Apply a match (or a manual assignment with the same shape) to the project.
export function assign(project, assetId, m) {
  switch (m.target) {
    case 'frontBg': project.images.frontBg = assetId; break;
    case 'back': project.images.back = assetId; break;
    case 'suitArt': project.images.suitArt[m.suit] = assetId; break;
    case 'suitSymbol': project.images.suitSymbol[m.suit] = assetId; break;
    case 'cardArt': {
      const c = project.cards.find((x) => x.id === m.cardId);
      if (c) c.art = { assetId, zoom: 1, x: 0, y: 0, mode: c.art?.mode ?? 'box' };
      break;
    }
    case 'cardSymbol': {
      const c = project.cards.find((x) => x.id === m.cardId);
      if (c) c.symbolAssetId = assetId;
      break;
    }
    default: break;
  }
}

// Where an asset is currently used (for the library list).
export function usagesOf(project, assetId) {
  const out = [];
  const im = project.images;
  if (im.frontBg === assetId) out.push('Front background');
  if (im.back === assetId) out.push('Card back');
  for (const [s, id] of Object.entries(im.suitArt)) if (id === assetId) out.push(`Suit art: ${s}`);
  for (const [s, id] of Object.entries(im.suitSymbol)) if (id === assetId) out.push(`Symbol: ${s}`);
  for (const c of project.cards) {
    if (c.art?.assetId === assetId) out.push(`Art: ${c.name || `${c.rank ?? ''} ${c.suit ?? c.special ?? c.type}`}`);
    if (c.symbolAssetId === assetId) out.push(`Corner: ${c.name || c.special || c.type}`);
  }
  return out;
}

export function removeAsset(project, assetId) {
  delete project.assets[assetId];
  releasePreviewUrl(assetId);
  const im = project.images;
  if (im.frontBg === assetId) im.frontBg = null;
  if (im.back === assetId) im.back = null;
  for (const s of Object.keys(im.suitArt)) if (im.suitArt[s] === assetId) im.suitArt[s] = null;
  for (const s of Object.keys(im.suitSymbol)) if (im.suitSymbol[s] === assetId) im.suitSymbol[s] = null;
  for (const c of project.cards) {
    if (c.art?.assetId === assetId) c.art.assetId = null;
    if (c.symbolAssetId === assetId) c.symbolAssetId = null;
  }
}
