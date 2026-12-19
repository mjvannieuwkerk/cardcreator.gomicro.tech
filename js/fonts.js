// Font loading and text-to-outline conversion (opentype.js, loaded as a global).
//
// All text on cards is converted to vector paths, so preview, SVG and PDF are
// identical and nothing depends on fonts installed on the viewing machine.
//
// Sources:
//   bundled – Lora, shipped in ./fonts (works offline, the fallback for everything)
//   google  – Google Fonts by family name, fetched as TTF via the Fontsource CDN
//   upload  – a TTF/OTF file the user uploaded

const opentype = window.opentype;

export const DEFAULT_FAMILY = 'Lora';
export const ROLES = {
  title: { label: 'Titles', variants: 'single' },
  index: { label: 'Corner indices', variants: 'single' },
  body: { label: 'Body text (rule cards)', variants: 'all' },
};
// Google Fonts offered in the font picker, by category. Any other Google Fonts
// family can still be typed by name.
export const FONT_CATALOG = {
  Serif: ['Lora', 'Playfair Display', 'EB Garamond', 'Cormorant Garamond', 'Libre Baskerville', 'Merriweather',
    'Source Serif 4', 'Crimson Text', 'Noto Serif', 'Alegreya', 'Spectral', 'Vollkorn', 'Cardo', 'Old Standard TT',
    'Bitter', 'Arvo', 'Roboto Slab', 'Zilla Slab'],
  'Sans serif': ['Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Inter', 'Nunito', 'Raleway', 'Work Sans',
    'Josefin Sans', 'Fira Sans', 'Oswald', 'Barlow Condensed'],
  Display: ['Cinzel', 'Cinzel Decorative', 'Marcellus', 'Bebas Neue', 'Abril Fatface', 'Alfa Slab One', 'Righteous',
    'Uncial Antiqua', 'MedievalSharp', 'IM Fell English', 'Pirata One', 'Almendra', 'Metamorphous',
    'Grenze Gotisch', 'UnifrakturMaguntia', 'Bungee', 'Luckiest Guy'],
  Script: ['Dancing Script', 'Great Vibes', 'Lobster', 'Pacifico', 'Satisfy', 'Caveat', 'Kalam'],
};
export const SUGGESTED_FAMILIES = Object.values(FONT_CATALOG).flat();

export function familyCategory(family) {
  const f = family.toLowerCase();
  for (const [cat, list] of Object.entries(FONT_CATALOG)) if (list.some((x) => x.toLowerCase() === f)) return cat;
  return null;
}

const registry = new Map(); // key -> { family, weight, style, font, bytes, source }
const key = (family, weight, style) => `${family.toLowerCase()}|${weight}|${style}`;

function register(entry) {
  registry.set(key(entry.family, entry.weight, entry.style), entry);
  return entry;
}

export async function initFonts() {
  const variants = [[400, 'normal'], [700, 'normal'], [400, 'italic'], [700, 'italic']];
  await Promise.all(variants.map(async ([w, s]) => {
    const res = await fetch(`./fonts/lora-latin-${w}-${s}.ttf`);
    if (!res.ok) throw new Error(`Bundled font missing: lora-latin-${w}-${s}.ttf`);
    const bytes = await res.arrayBuffer();
    register({ family: DEFAULT_FAMILY, weight: w, style: s, font: opentype.parse(bytes), bytes, source: 'bundled' });
  }));
}

export function fontsourceUrl(family, weight, style) {
  const id = family.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `https://cdn.jsdelivr.net/fontsource/fonts/${id}@latest/latin-${weight}-${style}.ttf`;
}

export function hasFamily(family) {
  const f = family.toLowerCase();
  for (const e of registry.values()) if (e.family.toLowerCase() === f) return true;
  return false;
}

// Load the variants a role needs. Missing variants are fine (fallbacks apply);
// failing to load *any* variant of a family is an error.
export async function ensureFamily(family, variants = [[400, 'normal']]) {
  family = family.trim();
  if (!family) throw new Error('Empty font name');
  const missing = variants.filter(([w, s]) => !registry.has(key(family, w, s)));
  if (!missing.length) return { loaded: 0 };
  // An uploaded family is never fetched; its fallbacks cover missing variants.
  if ([...registry.values()].some((e) => e.family.toLowerCase() === family.toLowerCase() && e.source !== 'google')) {
    return { loaded: 0 };
  }
  const results = await Promise.allSettled(missing.map(async ([w, s]) => {
    const res = await fetch(fontsourceUrl(family, w, s));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    register({ family, weight: w, style: s, font: opentype.parse(bytes), bytes, source: 'google' });
  }));
  const loaded = results.filter((r) => r.status === 'fulfilled').length;
  if (!loaded && !hasFamily(family)) {
    throw new Error(`Couldn't load "${family}" from Google Fonts (via the Fontsource CDN). Check the spelling, or upload the TTF file instead.`);
  }
  return { loaded };
}

export function variantsForRole(role, weight) {
  if (ROLES[role].variants === 'all') return [[400, 'normal'], [700, 'normal'], [400, 'italic'], [700, 'italic']];
  return [[weight ?? 400, 'normal']];
}

// Best available font for a family/variant, falling back to the bundled family.
export function getFont(family, weight = 400, style = 'normal') {
  const exact = registry.get(key(family, weight, style));
  if (exact) return exact.font;
  const fam = [...registry.values()].filter((e) => e.family.toLowerCase() === family.toLowerCase());
  const pick = (list) => list.sort((a, b) => Math.abs(a.weight - weight) - Math.abs(b.weight - weight))[0]?.font;
  if (fam.length) return pick(fam.filter((e) => e.style === style)) ?? pick(fam);
  if (family !== DEFAULT_FAMILY) return getFont(DEFAULT_FAMILY, weight, style);
  return registry.values().next().value?.font ?? null;
}

export function roleFont(project, role, { bold = false, italic = false } = {}) {
  const cfg = project.fonts[role];
  const weight = ROLES[role].variants === 'all' ? (bold ? 700 : 400) : cfg.weight ?? 400;
  return getFont(cfg.family, weight, italic ? 'italic' : 'normal');
}

export async function registerUploadedFont(file) {
  const bytes = await file.arrayBuffer();
  let font;
  try {
    font = opentype.parse(bytes);
  } catch (e) {
    throw new Error(`${file.name}: not a readable TTF/OTF font (${e.message})`);
  }
  if (!font.supported) throw new Error(`${file.name}: font format not supported (use TTF or OTF, not WOFF2)`);
  const names = font.names;
  const family = (names.preferredFamily?.en || names.fontFamily?.en || file.name.replace(/\.[^.]+$/, '')).trim();
  const os2 = font.tables.os2 ?? {};
  const weight = os2.usWeightClass >= 600 ? 700 : 400;
  const italic = (os2.fsSelection & 1) === 1 || ((font.tables.head?.macStyle ?? 0) & 2) === 2;
  return register({ family, weight, style: italic ? 'italic' : 'normal', font, bytes, source: 'upload' });
}

export function listFamilies() {
  const set = new Set(SUGGESTED_FAMILIES);
  for (const e of registry.values()) set.add(e.family);
  return [...set].sort((a, b) => a.localeCompare(b));
}

// Bytes of a loaded variant (regular preferred), for previewing it in the UI.
export function familyBytes(family) {
  const f = family.toLowerCase();
  let best = null;
  for (const e of registry.values()) {
    if (e.family.toLowerCase() !== f) continue;
    if (!best || (e.weight === 400 && e.style === 'normal')) best = e;
  }
  return best?.bytes ?? null;
}

export function familySource(family) {
  for (const e of registry.values()) if (e.family.toLowerCase() === family.toLowerCase()) return e.source;
  return null;
}

// --- Save / load -----------------------------------------------------------

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64) {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes.buffer;
}

// Embed every non-bundled font of the families the project uses.
export function serializeFonts(project) {
  const used = new Set(Object.values(project.fonts).map((f) => f.family.toLowerCase()));
  return [...registry.values()]
    .filter((e) => e.source !== 'bundled' && used.has(e.family.toLowerCase()))
    .map((e) => ({ family: e.family, weight: e.weight, style: e.style, source: e.source, data: toBase64(e.bytes) }));
}

export function loadSerializedFonts(list = []) {
  for (const f of list) {
    try {
      const bytes = fromBase64(f.data);
      register({ family: f.family, weight: f.weight, style: f.style, font: opentype.parse(bytes), bytes, source: f.source });
    } catch (e) {
      console.warn('Could not restore font', f.family, e);
    }
  }
}

// --- Measuring and outlines -------------------------------------------------

export function advance(font, text, size) {
  return font ? font.getAdvanceWidth(text, size, { kerning: true }) : text.length * size * 0.5;
}

export function capHeight(font, size) {
  const units = font?.tables.os2?.sCapHeight || (font ? font.unitsPerEm * 0.7 : 700);
  return (units / (font?.unitsPerEm ?? 1000)) * size;
}

// Path data for text with its baseline-left at (x, y). Sizes are in mm.
export function textPathData(font, text, x, y, size) {
  if (!font || !text) return '';
  return font.getPath(text, x, y, size, { kerning: true }).toPathData(3);
}
