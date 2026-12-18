// Card sizes, the editable layout settings, and the geometry derived from them.
// All values are millimetres in the trim box (0,0 = top-left of the trimmed card).

// Keys are stored in saved projects: keep existing keys stable when adding sizes.
export const CARD_SIZES = {
  bridge55: { label: 'Bridge 55 × 85 mm', w: 55, h: 85 },
  bridge: { label: 'Bridge 57 × 89 mm', w: 57, h: 89 },
  poker62: { label: 'Poker 62 × 88 mm', w: 62, h: 88 },
  poker: { label: 'Poker 63 × 88 mm', w: 63, h: 88 },
};

export function defaultLayout() {
  return {
    cornerRadius: 3, // preview only
    index: { x: 2.4, y: 3.0, width: 6.4, rankSize: 6.2, suitSize: 4.4, gap: 0.9, symbolSize: 5.5 },
    pipArea: { left: 12, right: 12, top: 12, bottom: 12, pipSize: 12, lockX: true, lockY: true },
    // 2:3 matches a Nano Banana ratio. The insets are the outer bounds: as large as possible
    // while the box stays clear of the corner indices (index inset + width + 0.5 mm = 9.3 mm).
    artBox: { left: 9.3, right: 9.3, top: 3, bottom: 3, lockX: true, lockY: true, lockAspect: true, ratio: 2 / 3 },
    // Number cards (2–10, suit art) can use their own box; `same` follows the picture-card box.
    numberArtBox: { same: true, left: 9.3, right: 9.3, top: 3, bottom: 3, lockX: true, lockY: true, lockAspect: true, ratio: 2 / 3 },
    pictureTitle: { show: false, height: 6, size: 3.4 },
    ruleTitle: { left: 5, right: 5, top: 5.5, height: 9, size: 5.2 },
    ruleText: { left: 5.5, right: 5.5, top: 17, bottom: 6, size: 3.3, lineHeight: 1.3, minSize: 1.6 },
    cornerFade: { padding: 1.5, distance: 7, color: '#ffffff' },
    suitArtOpacity: 1,
  };
}

// Descriptions for the layout settings panel: [group, key, label, min, max, step]
export const LAYOUT_FIELDS = [
  ['index', 'Corner index', [
    ['x', 'Inset from side', 0, 10, 0.1],
    ['y', 'Inset from top', 0, 10, 0.1],
    ['width', 'Index width', 3, 15, 0.1],
    ['rankSize', 'Rank font size', 2, 14, 0.1],
    ['suitSize', 'Suit symbol size', 1, 12, 0.1],
    ['gap', 'Gap rank → symbol', 0, 5, 0.1],
    ['symbolSize', 'Special symbol size', 1, 14, 0.1],
  ]],
  ['pipArea', 'Pip area (2–10)', [
    ['left', 'Left inset', 0, 30, 0.1],
    ['right', 'Right inset', 0, 30, 0.1],
    ['top', 'Top inset', 0, 40, 0.1],
    ['bottom', 'Bottom inset', 0, 40, 0.1],
    ['pipSize', 'Pip size', 2, 20, 0.1],
  ]],
  ['artBox', 'Art box: picture cards (J Q K A, Jokers, specials)', [
    ['left', 'Left inset', 0, 30, 0.1],
    ['right', 'Right inset', 0, 30, 0.1],
    ['top', 'Top inset', 0, 40, 0.1],
    ['bottom', 'Bottom inset', 0, 40, 0.1],
  ]],
  ['numberArtBox', 'Art box: number cards 2–10 (suit art)', [
    ['left', 'Left inset', 0, 30, 0.1],
    ['right', 'Right inset', 0, 30, 0.1],
    ['top', 'Top inset', 0, 40, 0.1],
    ['bottom', 'Bottom inset', 0, 40, 0.1],
  ]],
  ['pictureTitle', 'Picture card title (inside art box, bottom)', [
    ['height', 'Band height', 2, 20, 0.1],
    ['size', 'Font size', 1, 10, 0.1],
  ]],
  ['cornerFade', 'Corner fades (full-card art)', [
    ['padding', 'Solid area around index', 0, 15, 0.1],
    ['distance', 'Fade distance', 0.5, 40, 0.1],
  ]],
  ['ruleTitle', 'Rule card title area', [
    ['left', 'Left inset', 0, 20, 0.1],
    ['right', 'Right inset', 0, 20, 0.1],
    ['top', 'Top inset', 0, 30, 0.1],
    ['height', 'Height', 2, 30, 0.1],
    ['size', 'Font size', 1, 14, 0.1],
  ]],
  ['ruleText', 'Rule card text area', [
    ['left', 'Left inset', 0, 20, 0.1],
    ['right', 'Right inset', 0, 20, 0.1],
    ['top', 'Top inset', 0, 60, 0.1],
    ['bottom', 'Bottom inset', 0, 30, 0.1],
    ['size', 'Font size (max)', 1, 8, 0.05],
    ['minSize', 'Font size (min, auto-shrink)', 0.8, 8, 0.05],
    ['lineHeight', 'Line height ×', 0.9, 2.5, 0.05],
  ]],
];

// Inset pairs that can be locked together (kept equal): [group, a, b, lockKey, label]
export const LINKED_INSETS = [
  ['pipArea', 'left', 'right', 'lockX', 'Lock left and right'],
  ['pipArea', 'top', 'bottom', 'lockY', 'Lock top and bottom'],
  ['artBox', 'left', 'right', 'lockX', 'Lock left and right'],
  ['artBox', 'top', 'bottom', 'lockY', 'Lock top and bottom'],
  ['numberArtBox', 'left', 'right', 'lockX', 'Lock left and right'],
  ['numberArtBox', 'top', 'bottom', 'lockY', 'Lock top and bottom'],
];

// Aspect ratios offered for locking the art box (width / height).
export const ART_RATIOS = [['2:3', 2 / 3], ['3:4', 3 / 4], ['4:5', 4 / 5], ['9:16', 9 / 16], ['1:2', 1 / 2], ['1:1', 1]];

// Largest box of the given ratio (w/h) centred inside `bounds`.
export function fitRatio(bounds, ratio) {
  if (!(ratio > 0) || !bounds.w || !bounds.h) return bounds;
  let w = bounds.w;
  let h = w / ratio;
  if (h > bounds.h) {
    h = bounds.h;
    w = h * ratio;
  }
  return { x: bounds.x + (bounds.w - w) / 2, y: bounds.y + (bounds.h - h) / 2, w, h };
}

export function ratioLabel(r) {
  const named = ART_RATIOS.find(([, v]) => Math.abs(v - r) < 0.005);
  return named ? named[0] : `${r.toFixed(3)} : 1`;
}

export function cardSize(project) {
  return CARD_SIZES[project.cardSize] ?? CARD_SIZES.bridge;
}

const rect = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h) });

// All fixed regions of a card, derived from size + layout.
export function regions(project) {
  const { w: W, h: H } = cardSize(project);
  const L = project.layout;
  const ix = L.index;

  // The pip area never reaches into the corner index columns.
  const indexClear = ix.x + ix.width + 0.5;
  const pl = Math.max(L.pipArea.left, indexClear);
  const pr = Math.max(L.pipArea.right, indexClear);
  const pip = rect(pl, L.pipArea.top, W - pl - pr, H - L.pipArea.top - L.pipArea.bottom);

  // With the aspect ratio locked, the insets are the bounds and the box keeps its exact ratio.
  const box = (A) => {
    const bounds = rect(A.left, A.top, W - A.left - A.right, H - A.top - A.bottom);
    return { bounds, art: A.lockAspect ? fitRatio(bounds, A.ratio) : bounds };
  };
  const { bounds: artBounds, art } = box(L.artBox);
  const num = L.numberArtBox && !L.numberArtBox.same ? box(L.numberArtBox) : { bounds: artBounds, art };
  const ptH = Math.min(L.pictureTitle.height, art.h);
  const pictureTitle = rect(art.x, art.y + art.h - ptH, art.w, ptH);
  const ruleTitle = rect(L.ruleTitle.left, L.ruleTitle.top, W - L.ruleTitle.left - L.ruleTitle.right, L.ruleTitle.height);
  const ruleText = rect(L.ruleText.left, L.ruleText.top, W - L.ruleText.left - L.ruleText.right, H - L.ruleText.top - L.ruleText.bottom);

  return { W, H, pip, art, artBounds, numArt: num.art, numArtBounds: num.bounds, pictureTitle, ruleTitle, ruleText, index: ix };
}

// Recursively fill in missing keys (for projects saved by older versions).
export function mergeDefaults(defaults, value) {
  if (value === undefined || value === null) return structuredClone(defaults);
  if (defaults === null || typeof defaults !== 'object' || Array.isArray(defaults)) return value;
  if (typeof value !== 'object' || Array.isArray(value)) return structuredClone(defaults);
  const out = { ...value };
  for (const k of Object.keys(defaults)) out[k] = mergeDefaults(defaults[k], value[k]);
  return out;
}
