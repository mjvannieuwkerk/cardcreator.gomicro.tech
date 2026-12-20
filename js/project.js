// Project model: creation, save to JSON (images + fonts embedded), load.

import { defaultLayout, mergeDefaults } from './layout.js';
import { buildDeck } from './deck.js';
import { TICHU_SUITS, FRENCH_SUITS } from './suits.js';
import { serializeFonts, loadSerializedFonts, DEFAULT_FAMILY } from './fonts.js';
import { download, fileBase } from './export.js';
import { sanitizeSvg } from './images.js';
import { defaultPrompts } from './prompts.js';
import { exportVersions } from './history.js';

export const FORMAT = 'cardcreator-project';
export const VERSION = 1;

function emptySlots(suits) {
  return Object.fromEntries(Object.keys(suits).map((k) => [k, null]));
}

export function defaultSettings(deckType) {
  const suits = deckType === 'tichu' ? TICHU_SUITS : FRENCH_SUITS;
  return {
    name: deckType === 'tichu' ? 'My Tichu deck' : 'My card deck',
    deckType,
    cardSize: 'bridge',
    jokerCount: 3,
    layout: defaultLayout(),
    fonts: {
      title: { family: DEFAULT_FAMILY, weight: 700 },
      index: { family: DEFAULT_FAMILY, weight: 700 },
      body: { family: DEFAULT_FAMILY },
    },
    tichu: {
      colors: Object.fromEntries(Object.entries(TICHU_SUITS).map(([k, v]) => [k, v.color])),
      tintSymbols: true,
    },
    style: { frontColor: '#ffffff', backColor: '#1d3557', titleColor: '#1f1f1f', textColor: '#1f1f1f' },
    export: { bleed: 3, cropMarks: true, pageOrder: 'frontsThenBack', dpi: 300 },
    images: { frontBg: null, back: null, suitArt: emptySlots(suits), suitSymbol: emptySlots(suits) },
    prompts: defaultPrompts(),
    assets: {},
    cards: [],
  };
}

export function newProject(deckType = 'tichu', keep = null) {
  const p = defaultSettings(deckType);
  if (keep) {
    // Switching preset: keep size, layout, fonts, export settings, library and shared images.
    Object.assign(p, {
      name: keep.name, cardSize: keep.cardSize, jokerCount: keep.jokerCount, layout: keep.layout,
      fonts: keep.fonts, style: keep.style, export: keep.export, assets: keep.assets, prompts: keep.prompts ?? p.prompts,
    });
    p.tichu = keep.tichu;
    p.images.frontBg = keep.images.frontBg;
    p.images.back = keep.images.back;
    for (const s of Object.keys(p.images.suitArt)) p.images.suitArt[s] = keep.images.suitArt?.[s] ?? null;
    for (const s of Object.keys(p.images.suitSymbol)) p.images.suitSymbol[s] = keep.images.suitSymbol?.[s] ?? null;
  }
  p.cards = buildDeck(deckType, p.jokerCount);
  return p;
}

// --- Export / import ---------------------------------------------------------
// Export: a ZIP package for sharing —
//   project.json       settings + card list (images and fonts referenced by path)
//   images/<file>      every library image as its original PNG/JPEG/SVG
//   fonts/<file>.ttf   every non-bundled font the project uses
// Import: that ZIP, or a single .json file (older saves, with everything embedded).

function safeName(s) {
  return String(s).replace(/\.[a-z0-9]+$/i, '').replace(/[^\w-]+/g, '_').slice(0, 40) || 'image';
}

function svgFileText(a) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${a.svg.viewBox.join(' ')}" ${a.svg.rootAttrs}>${a.svg.inner}</svg>`;
}

export async function exportProject(project) {
  const zip = new window.JSZip();
  const assets = {};
  const used = new Set();
  for (const a of Object.values(project.assets)) {
    const ext = a.kind === 'svg' ? 'svg' : a.mime === 'image/jpeg' ? 'jpg' : 'png';
    let path = `images/${safeName(a.name)}.${ext}`;
    for (let n = 2; used.has(path); n++) path = `images/${safeName(a.name)}-${n}.${ext}`;
    used.add(path);
    const { dataUrl, ...meta } = a;
    if (a.kind === 'svg') zip.file(path, svgFileText(a));
    else zip.file(path, dataUrl.slice(dataUrl.indexOf(',') + 1), { base64: true });
    assets[a.id] = { ...meta, file: path };
  }
  const fonts = serializeFonts(project).map((f) => {
    const path = `fonts/${safeName(f.family)}-${f.weight}-${f.style}.ttf`;
    zip.file(path, f.data, { base64: true });
    const { data, ...meta } = f;
    return { ...meta, file: path };
  });
  const json = { format: FORMAT, version: VERSION, savedAt: new Date().toISOString(), ...project, assets, embeddedFonts: fonts, versions: exportVersions() };
  zip.file('project.json', JSON.stringify(json, null, 1));
  zip.file('README.txt', 'Card Creator project. Import this ZIP in Card Creator (Import project…) to open it.\nimages/ and fonts/ hold the original files used by the project.\n');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  download(blob, `${fileBase(project)}.cardproject.zip`);
}

async function isZip(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
}

async function readZip(file) {
  let zip;
  try {
    zip = await window.JSZip.loadAsync(file);
  } catch {
    throw new Error(`${file.name} is not a readable ZIP file`);
  }
  // Accept project.json at the root or inside one folder (re-zipped by hand).
  const entry = zip.file(/(^|\/)project\.json$/)[0];
  if (!entry) throw new Error(`${file.name} does not contain a Card Creator project (project.json missing)`);
  const root = entry.name.slice(0, entry.name.length - 'project.json'.length);
  let data;
  try {
    data = JSON.parse(await entry.async('string'));
  } catch {
    throw new Error(`project.json in ${file.name} is not valid JSON`);
  }
  const read = async (path, type) => {
    const f = zip.file(root + path);
    if (!f) throw new Error(`${file.name} is missing ${path}`);
    return f.async(type);
  };
  const missing = [];
  for (const [id, a] of Object.entries(data.assets ?? {})) {
    if (!a.file) continue;
    try {
      if (a.kind === 'raster') a.dataUrl = `data:${a.mime};base64,${await read(a.file, 'base64')}`;
      else if (!a.svg) a.svg = sanitizeSvg(await read(a.file, 'string'));
    } catch {
      missing.push(a.file);
      delete data.assets[id];
    }
    delete a.file;
  }
  for (const f of data.embeddedFonts ?? []) {
    if (!f.file) continue;
    try {
      f.data = await read(f.file, 'base64');
    } catch {
      missing.push(f.file);
    }
    delete f.file;
  }
  data.embeddedFonts = (data.embeddedFonts ?? []).filter((f) => f.data);
  return { data, missing };
}

export async function loadProjectFile(file) {
  let data;
  let missing = [];
  if (await isZip(file)) {
    ({ data, missing } = await readZip(file));
  } else {
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error(`${file.name} is not a Card Creator project (expected .zip or .json)`);
    }
  }
  if (data.format !== FORMAT) throw new Error(`${file.name} is not a Card Creator project`);
  if (data.version > VERSION) throw new Error(`${file.name} was made by a newer version of Card Creator`);
  loadSerializedFonts(data.embeddedFonts);
  const deckType = data.deckType === 'regular' ? 'regular' : 'tichu';
  const base = defaultSettings(deckType);
  const project = mergeDefaults(base, data);
  delete project.format;
  delete project.version;
  delete project.savedAt;
  delete project.embeddedFonts;
  delete project.versions;
  project.cards = (data.cards ?? []).map((c) => ({ ...c, art: { assetId: null, zoom: 1, x: 0, y: 0, mode: 'box', ...(c.art ?? {}) } }));
  project.assets = data.assets ?? {};
  // References to images that could not be restored become empty slots.
  const ids = new Set(Object.keys(project.assets));
  const im = project.images;
  if (im.frontBg && !ids.has(im.frontBg)) im.frontBg = null;
  if (im.back && !ids.has(im.back)) im.back = null;
  for (const slot of [im.suitArt, im.suitSymbol]) for (const k of Object.keys(slot)) if (slot[k] && !ids.has(slot[k])) slot[k] = null;
  for (const c of project.cards) {
    if (c.art.assetId && !ids.has(c.art.assetId)) c.art.assetId = null;
    if (c.symbolAssetId && !ids.has(c.symbolAssetId)) c.symbolAssetId = null;
  }
  return { project, missing, versions: data.versions ?? [] };
}
