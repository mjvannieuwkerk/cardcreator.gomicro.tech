// User actions shared by several panels.

import { store, update, setProject, select, uid } from './store.js';
import { importImageFile, isImageFile, matchFileName, assign } from './images.js';
import { registerUploadedFont, ensureFamily, variantsForRole, ROLES } from './fonts.js';
import { loadProjectFile, newProject } from './project.js';
import { importVersions } from './history.js';
import { RULESETS } from './rulesets.js';
import { regions } from './layout.js';
import { roleFont } from './fonts.js';
import { fitRich } from './richtext.js';
import { makeCard, makeRuleCard, makeJoker, syncJokers } from './deck.js';
import { suitsFor } from './suits.js';
import { toast } from './ui/dom.js';

export const lastImport = { matched: [], unmatched: [] };

// Route dropped / picked files: images → library (+ auto-match), fonts → registry, JSON → project.
export async function importFiles(files, { autoMatch = true } = {}) {
  // A ZIP without project.json is treated as a bundle of images/fonts.
  const expanded = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      try {
        const zip = await window.JSZip.loadAsync(f);
        if (!zip.file(/(^|\/)project\.json$/).length) {
          for (const entry of Object.values(zip.files)) {
            const base = entry.name.split('/').pop();
            if (entry.dir || base.startsWith('.') || entry.name.startsWith('__MACOSX')) continue;
            const type = /\.svg$/i.test(base) ? 'image/svg+xml' : /\.png$/i.test(base) ? 'image/png' : /\.jpe?g$/i.test(base) ? 'image/jpeg' : '';
            expanded.push(new File([await entry.async('blob')], base, { type }));
          }
          continue;
        }
      } catch {
        toast(`${f.name} is not a readable ZIP file`, 'error');
        continue;
      }
    }
    expanded.push(f);
  }
  files = expanded;
  const images = files.filter(isImageFile);
  const fonts = files.filter((f) => /\.(ttf|otf)$/i.test(f.name));
  const projects = files.filter((f) => /\.(json|zip)$/i.test(f.name));
  const other = files.filter((f) => !images.includes(f) && !fonts.includes(f) && !projects.includes(f));

  if (projects.length) {
    await openProject(projects[0]);
    return [];
  }
  const messages = [];
  const added = [];
  if (images.length) {
    lastImport.matched = [];
    lastImport.unmatched = [];
    const errors = [];
    for (const file of images) {
      try {
        const a = await importImageFile(file);
        added.push(a);
        const m = autoMatch ? matchFileName(file.name, store.state) : null;
        update((p) => {
          p.assets[a.id] = a;
          if (m) assign(p, a.id, m);
        }, 'assets');
        (m ? lastImport.matched : lastImport.unmatched).push({ name: file.name, label: m?.label });
      } catch (e) {
        errors.push(`${file.name}: ${e.message}`);
      }
    }
    let msg = `Imported ${added.length} image${added.length === 1 ? '' : 's'}`;
    if (autoMatch) msg += ` · ${lastImport.matched.length} auto-assigned`;
    if (autoMatch && lastImport.unmatched.length) msg += ` · ${lastImport.unmatched.length} to assign manually (Images tab)`;
    if (errors.length) msg += ` · failed: ${errors.join('; ')}`;
    messages.push(msg);
  }
  for (const file of fonts) {
    try {
      const e = await registerUploadedFont(file);
      messages.push(`Font added: ${e.family} ${e.weight}${e.style === 'italic' ? ' italic' : ''}`);
    } catch (err) {
      messages.push(err.message);
    }
  }
  if (fonts.length) update(() => {}, 'fonts');
  if (other.length) messages.push(`Ignored: ${other.map((f) => f.name).join(', ')}`);
  if (messages.length) toast(messages.join('\n'), 'info', 7000);
  return added;
}

export async function openProject(file, { confirmReplace = true } = {}) {
  if (confirmReplace && !window.confirm(`Import "${file.name}"? It replaces the project that is open now (export it first if you want to keep it).`)) return;
  try {
    const { project, missing, versions } = await loadProjectFile(file);
    setProject(project);
    importVersions(versions);
    await loadProjectFonts();
    toast(missing.length
      ? `Imported ${file.name}, but these files were missing: ${missing.join(', ')}`
      : `Imported ${file.name}: ${project.cards.length} cards, ${Object.keys(project.assets).length} images`, missing.length ? 'error' : 'info', 7000);
  } catch (e) {
    toast(e.message, 'error');
  }
}

// Make sure every font the project uses is loaded (fetching from Google Fonts if needed).
export async function loadProjectFonts() {
  const p = store.state;
  const failures = [];
  for (const role of Object.keys(ROLES)) {
    const cfg = p.fonts[role];
    try {
      await ensureFamily(cfg.family, variantsForRole(role, cfg.weight));
    } catch (e) {
      failures.push(e.message);
    }
  }
  update(() => {}, 'fonts');
  if (failures.length) toast(`${[...new Set(failures)].join('\n')}\nUsing the bundled font (Lora) meanwhile.`, 'error', 9000);
}

export function applyPreset(deckType) {
  const current = store.state;
  const project = newProject(deckType, current);
  if (!current || current.deckType !== deckType) project.name = newProject(deckType).name;
  setProject(project);
}

export function setJokerCount(n) {
  update((p) => {
    p.jokerCount = n;
    p.cards = syncJokers(p.cards, n);
  }, 'cards');
}

function insertAfterSelected(p, card) {
  const i = p.cards.findIndex((c) => c.id === store.ui.selectedId);
  p.cards.splice(i < 0 ? p.cards.length : i + 1, 0, card);
}

export function addCard(kind) {
  const p = store.state;
  let card;
  if (kind === 'rule') card = makeRuleCard(p.cards.filter((c) => c.type === 'rule').length + 1);
  else if (kind === 'joker') card = makeJoker(p.cards.filter((c) => c.type === 'joker').length + 1);
  else card = makeCard({ rank: 'A', suit: Object.keys(suitsFor(p.deckType))[0] });
  update((proj) => {
    insertAfterSelected(proj, card);
    if (kind === 'joker' && proj.deckType === 'regular') proj.jokerCount = proj.cards.filter((c) => c.type === 'joker').length;
  }, 'cards');
  select(card.id);
}

// Pack a rule set onto as few rule cards as fit at the normal text size, given the
// current card size, layout and body font. Each section stays whole when possible.
export function packRules(project, key) {
  const set = RULESETS[key];
  const L = project.layout;
  const box = regions(project).ruleText;
  const fontFor = ({ bold, italic }) => roleFont(project, 'body', { bold, italic });
  const fits = (text) => fitRich(text, fontFor, box, L.ruleText.size, L.ruleText.size, L.ruleText.lineHeight).fits;
  // A section too long for one card is split into its lines; the heading stays with what follows.
  const units = [];
  for (const sec of set.sections) {
    if (fits(sec)) { units.push(sec); continue; }
    const lines = sec.split('\n');
    let cur = '';
    for (const line of lines) {
      const next = cur ? `${cur}\n${line}` : line;
      if (cur && !fits(next) && !/^\*\*[^*]+\*\*$/.test(cur.split('\n').at(-1))) { units.push(cur); cur = line; } else cur = next;
    }
    if (cur) units.push(cur);
  }
  const pages = [];
  let cur = '';
  for (const u of units) {
    const next = cur ? `${cur}\n\n${u}` : u;
    if (cur && !fits(next)) { pages.push(cur); cur = u; } else cur = next;
  }
  if (cur) pages.push(cur);
  return pages;
}

// Add (or re-flow) the example rule cards for a rule set. Earlier example cards of the
// same set are replaced in place; otherwise they go at the end of the deck.
export function addRuleSet(key) {
  const set = RULESETS[key];
  const pages = packRules(store.state, key);
  const n = pages.length;
  const cards = pages.map((body, i) => ({ ...makeRuleCard(i + 1), name: `${set.label} ${i + 1}/${n}`, title: n > 1 ? `${set.title} ${i + 1}/${n}` : set.title, body, example: key }));
  update((p) => {
    const at = p.cards.findIndex((c) => c.example === key);
    p.cards = p.cards.filter((c) => c.example !== key);
    p.cards.splice(at < 0 ? p.cards.length : at, 0, ...cards);
  }, 'cards');
  select(cards[0].id);
  return n;
}

// Shape of an image (width / height).
export function assetRatio(asset) {
  if (!asset) return null;
  const [w, h] = asset.kind === 'svg' ? [asset.svg.viewBox[2], asset.svg.viewBox[3]] : [asset.width, asset.height];
  return w > 0 && h > 0 ? w / h : null;
}

// Lock an art box ('artBox' = picture cards, 'numberArtBox' = 2–10) to an image's aspect
// ratio, so the whole image shows without cropping. The insets become the outer bounds.
export function matchArtBox(group, assetId) {
  const ratio = assetRatio(store.state.assets[assetId]);
  if (!ratio) return false;
  update((p) => {
    const L = p.layout;
    if (group === 'numberArtBox' && L.numberArtBox.same) Object.assign(L.numberArtBox, structuredClone(L.artBox), { same: false });
    Object.assign(L[group], { lockAspect: true, ratio: Math.round(ratio * 10000) / 10000 });
    // Reset the crop of cards using this image so it shows whole.
    for (const c of p.cards) if (c.art?.assetId === assetId) Object.assign(c.art, { zoom: 1, x: 0, y: 0 });
  }, 'replace');
  return true;
}

export function duplicateCard(id) {
  const src = store.state.cards.find((c) => c.id === id);
  if (!src) return;
  const copy = { ...structuredClone(src), id: uid('c') };
  if (copy.name) copy.name = `${copy.name} (copy)`;
  delete copy.example;
  update((p) => insertAfterSelected(p, copy), 'cards');
  select(copy.id);
}

export function deleteCard(id) {
  const p = store.state;
  const i = p.cards.findIndex((c) => c.id === id);
  if (i < 0) return;
  update((proj) => {
    proj.cards.splice(i, 1);
    if (proj.deckType === 'regular') proj.jokerCount = proj.cards.filter((c) => c.type === 'joker').length;
  }, 'cards');
  select(p.cards[Math.min(i, p.cards.length - 1)]?.id ?? null);
}

export function moveCard(id, toIndex) {
  update((p) => {
    const i = p.cards.findIndex((c) => c.id === id);
    if (i < 0) return;
    const [c] = p.cards.splice(i, 1);
    p.cards.splice(Math.max(0, Math.min(toIndex, p.cards.length)), 0, c);
  }, 'cards');
}
