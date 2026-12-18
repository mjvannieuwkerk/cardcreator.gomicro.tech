// AI artwork prompts (for Nano Banana / Gemini image models) and the file-name standard.
//
// Every image the deck can use is an "item" with:
//   - a standard file name that auto-matching recognises (images.js → matchFileName),
//   - the box it fills on the card (mm) → aspect ratio + minimum pixels for 300 DPI,
//   - a prompt built from the editable style, rules, suit themes and templates.
// The prompt settings live in project.prompts, so they are saved and shared with the project.

import { suitsFor, suitColor } from './suits.js';
import { TICHU_SPECIALS, cardName, rankName } from './deck.js';
import { regions } from './layout.js';
import { artBoxFor } from './render.js';

// Aspect ratios offered by Nano Banana 2 and Nano Banana Pro.
export const AI_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const MIN_DPI = 300;

export function defaultPrompts() {
  return {
    style: 'Elegant hand-painted illustration inspired by classic Art Nouveau playing cards: fine ink linework, rich jewel tones, subtle gold accents, clean flat colours that print well.',
    rules: 'No text, letters, numbers, card borders, frames or rank/suit symbols. Do not draw a playing card: draw only the artwork itself, filling the image edge to edge. High detail, sharp, print quality.',
    suitThemes: {
      jade: 'jade green, carved jade, harmony and wealth',
      sword: 'black and steel, blades and martial discipline',
      pagoda: 'deep blue, temples and pagodas, wisdom',
      star: 'red and gold, stars and celestial fire',
      spades: 'black, night sky and silver, determination',
      hearts: 'red, love and warmth, roses',
      diamonds: 'red and gold, riches and gemstones',
      clubs: 'black and green, nature, oak leaves and growth',
    },
    templates: {
      picture: 'The {rankName} of {suit}. {rankRole} The theme of the {suit} suit: {suitTheme}.',
      rankRoles: {
        J: 'A young knight or squire, confident, shown from the waist up, centred and facing the viewer.',
        Q: 'A regal queen, graceful and wise, shown from the waist up, centred and facing the viewer.',
        K: 'A powerful king, crowned and dignified, shown from the waist up, centred and facing the viewer.',
        A: 'A single iconic emblem that represents the whole suit, large and centred, no people.',
      },
      joker: 'A playful Joker character (court jester), Joker {n} of {count}: give each Joker a distinct pose and colour accent.',
      special: '{specialSubject}',
      specials: {
        mahjong: 'The Mah Jong card: a small sparrow perched on a branch, symbol of the number one and of beginnings.',
        dog: 'A loyal, alert dog sitting proudly, calm and friendly.',
        phoenix: 'A majestic phoenix rising from flames, wings spread wide.',
        dragon: 'A powerful Chinese dragon coiling through clouds, full of energy.',
      },
      suitArt: 'A subtle background for the {suit} suit, theme: {suitTheme}. Very light, soft and low in contrast, mostly calm open space with no focal objects, so symbols printed on top stay clearly readable.',
      suitSymbol: 'A single bold icon that symbolises {suit} ({suitTheme}), like a playing-card suit symbol: one simple flat silhouette in solid {color} on a plain pure white background, centred, no shading, no outline, no texture.',
      specialSymbol: 'A small, bold, simple flat icon of the {name}: one solid dark silhouette on a plain pure white background, centred, no shading.',
      back: 'A card back design: an ornate decorative pattern with 180° rotational symmetry (identical when turned upside down), evenly filling the whole image to every edge, no central text or logo.',
      front: 'A very subtle, light paper or parchment texture for the face of a playing card: almost white, even, no objects, no vignette.',
    },
    fullCardNote: 'The artwork fills the whole card: keep the four corners (about the outer 20% of width and height) calm and light, because they fade to white behind the card values.',
    include: { picture: true, joker: true, special: true, suitArt: true, suitSymbol: true, specialSymbol: false, back: true, front: false },
    overrides: {},
  };
}

export const CATEGORIES = {
  picture: 'Picture cards (J, Q, K, A)',
  joker: 'Jokers',
  special: 'Tichu special cards',
  suitArt: 'Suit backgrounds (behind pips 2–10)',
  suitSymbol: 'Tichu suit symbols',
  specialSymbol: 'Special card corner symbols',
  back: 'Card back',
  front: 'Front background',
};

function nearestRatio(w, h) {
  const r = Math.log(w / h);
  let best = AI_RATIOS[0];
  let diff = Infinity;
  for (const s of AI_RATIOS) {
    const [a, b] = s.split(':').map(Number);
    const d = Math.abs(Math.log(a / b) - r);
    if (d < diff) {
      diff = d;
      best = s;
    }
  }
  return best;
}

function sizeInfo(wMm, hMm) {
  const px = [Math.ceil((wMm / 25.4) * MIN_DPI), Math.ceil((hMm / 25.4) * MIN_DPI)];
  const longSide = Math.max(...px);
  // Approximate long side of a portrait/landscape image per Nano Banana resolution tier.
  const tier = longSide <= 1200 ? '1K' : longSide <= 2400 ? '2K' : '4K';
  return { mm: [wMm, hMm], px, ratio: nearestRatio(wMm, hMm), tier };
}

function fill(template, vars) {
  return String(template ?? '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m)).replace(/\s+/g, ' ').trim();
}

// Standard file names. Every one of these is recognised by matchFileName.
export function standardName(item) {
  switch (item.category) {
    case 'picture': return `${item.suit}_${item.rank}.png`;
    case 'joker': return `joker_${item.n}.png`;
    case 'special': return `_${item.special}.png`;
    case 'specialSymbol': return `_${item.special}-symbol.png`;
    case 'suitArt': return `${item.suit}-background.png`;
    case 'suitSymbol': return `${item.suit}-symbol.png`;
    case 'back': return 'back.png';
    case 'front': return 'front.png';
    default: return 'image.png';
  }
}

// All images this deck can use, in a sensible order.
export function promptItems(project) {
  const P = project.prompts;
  const R = regions(project);
  const b = Math.max(0, Number(project.export.bleed) || 0);
  const suits = suitsFor(project.deckType);
  const items = [];
  const jokers = project.cards.filter((c) => c.type === 'joker');

  const add = (it) => {
    it.filename = standardName(it);
    it.key = it.filename.replace(/\.png$/, '');
    items.push(it);
  };

  for (const c of project.cards) {
    if (c.type === 'picture') {
      add({ category: 'picture', suit: c.suit, rank: c.rank, cardId: c.id, label: cardName(c, project.deckType), target: { target: 'cardArt', cardId: c.id }, assetId: c.art.assetId, full: c.art.mode === 'full', size: artBoxFor(project, c) });
    } else if (c.type === 'joker') {
      add({ category: 'joker', n: jokers.indexOf(c) + 1, cardId: c.id, label: cardName(c, project.deckType), target: { target: 'cardArt', cardId: c.id }, assetId: c.art.assetId, full: c.art.mode === 'full', size: artBoxFor(project, c) });
    } else if (c.type === 'special') {
      add({ category: 'special', special: c.special, cardId: c.id, label: cardName(c, project.deckType), target: { target: 'cardArt', cardId: c.id }, assetId: c.art.assetId, full: c.art.mode === 'full', size: artBoxFor(project, c) });
    }
  }
  // De-duplicate keys (e.g. a duplicated King) so every item stays addressable.
  const seen = new Map();
  for (const it of items) {
    const n = (seen.get(it.key) ?? 0) + 1;
    seen.set(it.key, n);
    if (n > 1) {
      it.key = `${it.key}_${n}`;
      it.filename = `${it.key}.png`;
      it.duplicate = true;
    }
  }
  for (const k of Object.keys(suits)) {
    add({ category: 'suitArt', suit: k, label: `${suits[k].label} background`, target: { target: 'suitArt', suit: k }, assetId: project.images.suitArt[k], size: R.numArt });
  }
  if (project.deckType === 'tichu') {
    for (const k of Object.keys(suits)) {
      add({ category: 'suitSymbol', suit: k, label: `${suits[k].label} symbol`, target: { target: 'suitSymbol', suit: k }, assetId: project.images.suitSymbol[k], size: { w: 20, h: 20 } });
    }
    for (const c of project.cards.filter((x) => x.type === 'special')) {
      add({ category: 'specialSymbol', special: c.special, cardId: c.id, label: `${cardName(c, project.deckType)} corner symbol`, target: { target: 'cardSymbol', cardId: c.id }, assetId: c.symbolAssetId, size: { w: 20, h: 20 } });
    }
  }
  const bleedBox = { w: R.W + 2 * b, h: R.H + 2 * b };
  add({ category: 'back', label: 'Card back', target: { target: 'back' }, assetId: project.images.back, size: bleedBox });
  add({ category: 'front', label: 'Front background', target: { target: 'frontBg' }, assetId: project.images.frontBg, size: bleedBox });

  for (const it of items) {
    it.info = sizeInfo(it.size.w, it.size.h);
    it.generated = buildPrompt(project, P, it);
    it.prompt = P.overrides[it.key] ?? it.generated;
    it.edited = P.overrides[it.key] !== undefined;
  }
  return items;
}

function buildPrompt(project, P, it) {
  const suits = suitsFor(project.deckType);
  const t = P.templates;
  const vars = {
    suit: it.suit ? suits[it.suit]?.label : '',
    suitTheme: it.suit ? P.suitThemes[it.suit] ?? '' : '',
    color: it.suit ? suitColor(project, it.suit) : '',
    rank: it.rank ?? '',
    rankName: it.rank ? rankName(it.rank) : '',
    rankRole: it.rank ? t.rankRoles[it.rank] ?? '' : '',
    n: it.n ?? '',
    count: project.cards.filter((c) => c.type === 'joker').length,
    specialSubject: it.special ? t.specials[it.special] ?? '' : '',
    name: it.special ? TICHU_SPECIALS[it.special]?.name ?? '' : it.label,
  };
  const subject = fill(t[it.category], vars);
  const parts = [subject];
  if (it.full) parts.push(P.fullCardNote);
  if (it.category === 'suitSymbol' || it.category === 'specialSymbol') {
    parts.push('Simple flat vector-like style; it must stay recognisable when printed very small.');
  } else {
    parts.push(`Style: ${P.style}`);
  }
  parts.push(P.rules);
  const orientation = it.info.ratio === '1:1' ? 'square' : it.size.w < it.size.h ? 'portrait' : 'landscape';
  parts.push(`Aspect ratio ${it.info.ratio} (${orientation}).`);
  return parts.map((s) => s.trim()).filter(Boolean).join('\n\n');
}

export function promptSheet(project, items) {
  const lines = [
    `# Artwork prompts: ${project.name}`,
    '',
    'Generate each image with Nano Banana (Gemini), save it under the file name shown, then drop all files on Card Creator: they are assigned automatically.',
    '',
  ];
  items.forEach((it, i) => {
    lines.push(`## ${i + 1}. ${it.label}`, '', `- File name: \`${it.filename}\``, `- Aspect ratio: ${it.info.ratio}, at least ${it.info.px[0]} × ${it.info.px[1]} px (${it.info.tier} is enough)`, '', '```', it.prompt, '```', '');
  });
  return lines.join('\n');
}
