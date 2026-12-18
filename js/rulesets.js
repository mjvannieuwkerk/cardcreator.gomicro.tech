// Example rule texts that can be added as rule cards. Written in our own words after the
// official Tichu rules (Fata Morgana / Rio Grande Games). Sections are separated by blank lines;
// they are packed onto as many rule cards as needed (see packRules in actions.js).

export const RULESETS = {
  tichu: {
    label: 'Tichu rules',
    title: 'Tichu rules',
    sections: [
`**Goal**
Two teams of two; partners sit opposite each other. The first team to reach 1,000 points wins.`,

`**Dealing**
Everyone gets 8 cards and may now call *Grand Tichu*. Then the other 6 cards are dealt, so everyone holds 14.
Next, each player passes one card face down to each of the other three players.`,

`**Playing a trick**
Whoever holds the Mah Jong leads, with any combination. In turn, the others play the same kind of combination with the same number of cards but higher, or pass. Having passed, you may still play later in the same trick.
When the other three pass in a row, the last player to play takes the trick and leads next.`,

`**Combinations**
- Single card
- Pair
- Two or more pairs in a row, e.g. 5 5 6 6
- Three of a kind
- Full house: three of a kind plus a pair (the three decides the rank)
- Straight: five or more cards in a row, any suits`,

`**Bombs**
- Four of a kind
- Straight flush: five or more cards in a row of one suit
A bomb beats any combination and may be played at any time, even out of turn. A longer straight flush beats a shorter one; any straight flush beats four of a kind.`,

`**Mah Jong**
Counts as 1 and may start a straight. When playing it you may wish for a rank (2 to Ace). Until that rank is played, whoever can legally play it must do so.`,

`**Dog**
Can only be led, as a single card. The lead passes straight to your partner.`,

`**Phoenix**
Wild in any combination except a bomb. As a single card it is half a rank higher than the card it is played on, and beats everything except the Dragon. Led alone, it counts as 1½.`,

`**Dragon**
The highest single card; only a bomb beats it. Whoever wins a trick with the Dragon must give that trick to an opponent.`,

`**Tichu calls**
Before playing your first card you may call *Tichu*: you bet that you will go out first. It scores +100 if you do and −100 if not. A *Grand Tichu*, called after seeing only 8 cards, scores ±200.`,

`**End of a round**
The round ends when only one player still has cards. That player gives their hand to the opponents and their tricks to the player who went out first.
If both partners go out first and second, their team scores 200 and no cards are counted.`,

`**Scoring**
- 5s: 5 points each
- 10s and Kings: 10 points each
- Dragon: 25 points
- Phoenix: −25 points
Other cards score nothing. Add or subtract the Tichu calls.`,
    ],
  },
};
