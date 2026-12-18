// Deck presets and the card model.
//
// Card: {
//   id, type: 'number' | 'picture' | 'joker' | 'special' | 'rule',
//   name,                 // display name ('' = automatic)
//   rank, suit,           // number / picture cards
//   special,              // tichu special key: mahjong | dog | phoenix | dragon
//   label, color,         // corner label + colour for jokers / specials
//   symbolAssetId,        // optional corner symbol for specials / jokers
//   art: { assetId, zoom, x, y, mode },  // own art with crop (x/y in -1..1);
//                         mode 'box' = fixed art box, 'full' = whole card with corner fades
//   title, body,          // rule cards
// }

import { uid } from './store.js';
import { suitsFor, suitLabel } from './suits.js';

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const PICTURE_RANKS = ['J', 'Q', 'K', 'A'];
const RANK_NAMES = { J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace' };

export const TICHU_SPECIALS = {
  mahjong: { label: '1', name: 'Mah Jong', color: '#1f1f1f' },
  dog: { label: 'Dog', name: 'Dog', color: '#1f1f1f' },
  phoenix: { label: 'Phx', name: 'Phoenix', color: '#1f1f1f' },
  dragon: { label: 'Drg', name: 'Dragon', color: '#1f1f1f' },
};

export const RULE_SAMPLE = `**How to play**
Deal all cards. Players take turns playing a *higher* combination.

- Singles, pairs, triples
- Runs of five or more
- Bombs beat everything

1. Lead any combination
2. Play higher or pass`;

export function typeForRank(rank) {
  return PICTURE_RANKS.includes(rank) ? 'picture' : 'number';
}

export function newArt() {
  return { assetId: null, zoom: 1, x: 0, y: 0, mode: 'box' };
}

export function makeCard(props) {
  const type = props.type ?? (props.rank ? typeForRank(props.rank) : 'picture');
  return {
    id: uid('c'),
    type,
    name: '',
    rank: null,
    suit: null,
    special: null,
    label: '',
    color: '#1f1f1f',
    symbolAssetId: null,
    art: newArt(),
    title: '',
    body: '',
    ...props,
  };
}

export function makeJoker(n) {
  return makeCard({ type: 'joker', name: `Joker ${n}`, label: 'Jkr', color: '#1f1f1f' });
}

export function makeRuleCard(n = 1) {
  return makeCard({ type: 'rule', name: `Rules ${n}`, title: 'Rules', body: RULE_SAMPLE });
}

export function buildDeck(deckType, jokerCount = 3) {
  const cards = [];
  for (const suit of Object.keys(suitsFor(deckType))) {
    for (const rank of RANKS) cards.push(makeCard({ rank, suit }));
  }
  if (deckType === 'tichu') {
    for (const [key, s] of Object.entries(TICHU_SPECIALS)) {
      cards.push(makeCard({ type: 'special', special: key, name: s.name, label: s.label, color: s.color }));
    }
  } else {
    for (let i = 1; i <= jokerCount; i++) cards.push(makeJoker(i));
  }
  return cards;
}

// Add or remove jokers so the deck has exactly `count`, keeping existing joker art.
export function syncJokers(cards, count) {
  const jokers = cards.filter((c) => c.type === 'joker');
  if (jokers.length > count) {
    const drop = new Set(jokers.slice(count).map((c) => c.id));
    return cards.filter((c) => !drop.has(c.id));
  }
  const out = [...cards];
  // Insert new jokers after the last joker (or after the last suited card).
  let at = out.map((c) => c.type).lastIndexOf('joker');
  if (at < 0) at = out.map((c) => c.type === 'number' || c.type === 'picture').lastIndexOf(true);
  for (let i = jokers.length + 1; i <= count; i++) out.splice(++at, 0, makeJoker(i));
  return out;
}

export function rankName(rank) {
  return RANK_NAMES[rank] ?? rank ?? '';
}

export function cardName(card, deckType) {
  if (card.name) return card.name;
  switch (card.type) {
    case 'number':
    case 'picture':
      return `${rankName(card.rank)} of ${suitLabel(deckType, card.suit)}`;
    case 'special':
      return TICHU_SPECIALS[card.special]?.name ?? 'Special';
    case 'joker':
      return 'Joker';
    case 'rule':
      return card.title || 'Rule card';
    default:
      return 'Card';
  }
}

export function hasArt(card) {
  return card.type === 'picture' || card.type === 'joker' || card.type === 'special';
}

export function hasIndex(card) {
  return card.type !== 'rule';
}
