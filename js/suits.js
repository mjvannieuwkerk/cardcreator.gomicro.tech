// Built-in suit icons (vector paths in a 100 × 100 box).
// French suits are fixed; Tichu icons are placeholders until a symbol is uploaded.

function starPath(cx, cy, outer, inner, points = 5) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    d += `${i === 0 ? 'M' : 'L'}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)} `;
  }
  return `${d}Z`;
}

const circle = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;

export const ICONS = {
  spades: {
    d: 'M50 3 C60 20 95 38 95 62 C95 79 79 87 64 81 C60 79 57 76 55 73 C57 84 61 92 70 97 L30 97 C39 92 43 84 45 73 C43 76 40 79 36 81 C21 87 5 79 5 62 C5 38 40 20 50 3 Z',
  },
  hearts: {
    d: 'M50 94 C40 81 4 59 4 32 C4 15 16 5 29.5 5 C39.5 5 46.5 11.5 50 20 C53.5 11.5 60.5 5 70.5 5 C84 5 96 15 96 32 C96 59 60 81 50 94 Z',
  },
  diamonds: {
    d: 'M50 2 C60 20 74 36 90 50 C74 64 60 80 50 98 C40 80 26 64 10 50 C26 36 40 20 50 2 Z',
  },
  clubs: {
    d: `${circle(50, 27, 21)} ${circle(26, 58, 21)} ${circle(74, 58, 21)} ${circle(50, 50, 12)} M46 55 C46 76 41 89 31 97 L69 97 C59 89 54 76 54 55 Z`,
  },
  jade: {
    d: `${circle(50, 50, 45)} M37 37 L63 37 L63 63 L37 63 Z`,
    fillRule: 'evenodd',
  },
  sword: {
    d: 'M50 2 L57 14 L56 62 L44 62 L43 14 Z M27 62 L73 62 L73 70 L27 70 Z M45.5 70 L54.5 70 L54.5 88 L45.5 88 Z M50 86 a6 6 0 1 0 0.01 0 Z',
  },
  pagoda: {
    d: 'M48 2 L52 2 L52 12 L48 12 Z M50 10 L74 22 L82 22 L80 27 L20 27 L18 22 L26 22 Z M33 27 L67 27 L67 39 L33 39 Z M50 37 L80 50 L90 50 L88 56 L12 56 L10 50 L20 50 Z M29 56 L71 56 L71 72 L29 72 Z M43 62 L57 62 L57 72 L43 72 Z M8 80 L92 80 L97 90 L3 90 Z M6 92 L94 92 L94 98 L6 98 Z',
    fillRule: 'evenodd',
  },
  star: {
    d: starPath(50, 53, 48, 20),
  },
};

export const FRENCH_SUITS = {
  spades: { label: 'Spades', short: 's', color: '#111111' },
  hearts: { label: 'Hearts', short: 'h', color: '#c8102e' },
  diamonds: { label: 'Diamonds', short: 'd', color: '#c8102e' },
  clubs: { label: 'Clubs', short: 'c', color: '#111111' },
};

export const TICHU_SUITS = {
  jade: { label: 'Jade', color: '#1d7a4c' },
  sword: { label: 'Sword', color: '#1f1f1f' },
  pagoda: { label: 'Pagoda', color: '#1f56a8' },
  star: { label: 'Star', color: '#c4271f' },
};

export function suitsFor(deckType) {
  return deckType === 'tichu' ? TICHU_SUITS : FRENCH_SUITS;
}

export function suitColor(project, suit) {
  if (project.deckType === 'tichu') return project.tichu.colors[suit] ?? TICHU_SUITS[suit]?.color ?? '#111';
  return FRENCH_SUITS[suit]?.color ?? '#111';
}

export function suitLabel(deckType, suit) {
  return suitsFor(deckType)[suit]?.label ?? suit ?? '';
}
