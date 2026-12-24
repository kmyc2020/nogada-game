/** 그림패를 두는 봇(M9-20d). 이기는 까닭이 운이 아니라 '버릇 읽기'인지 잰다 */
import {
  answerCard,
  canCall,
  cardOf,
  cardsWon,
  peeked,
  sayable,
  startCards,
  tellCard,
  type CardGame,
  type CardSetup,
} from '../src/core/cardPlay';
import { createRng, type Rng } from '../src/core/rng';

/** honest: 참말만 하고 다 믿는다 / blind: 아무렇게나 / notes: 수첩의 몸짓만 본다 / reader: 버릇을 안다 */
export type CardSkill = 'honest' | 'blind' | 'notes' | 'reader';

function value(g: CardGame, id: string): number {
  const c = cardOf(g, id);
  return (
    Math.min(c.hit ?? 0, g.him.beans + 1) * (g.him.guard ? 0.2 : 1) +
    Math.min(c.gain ?? 0, g.setup.beans - g.me.beans) * 0.9 +
    (c.guard && !g.me.guard ? 1.4 : 0) +
    (c.hush && !g.me.hush ? 1.5 : 0) +
    (c.peek ? 1.3 : 0)
  );
}

/** 상대가 뒤집을 것 같은지: 알면 1이나 0, 모르면 어림 */
function callChance(g: CardGame, claim: string): number {
  if (g.me.hush) return 0;
  if (g.him.peek) return 1;
  const before = g.heard.at(-1);
  switch (g.setup.rival.call) {
    case 'seldom':
      return 0.15;
    case 'big':
      return cardOf(g, claim).risk >= 2 ? 1 : 0;
    case 'turns':
      return g.round % 2;
    case 'same':
      return before?.claim === claim ? 1 : 0;
    case 'rich':
      return g.him.beans >= 6 ? 1 : 0;
    case 'count':
      return g.setup.deck.filter((id) => id === claim).length < 3 ? 1 : 0;
    case 'caught':
      return before ? (before.called && before.lie ? 1 : 0) : 0.5;
  }
}

function lieChance(g: CardGame, skill: CardSkill): number {
  const { gesture, claim } = g.told!;
  if (peeked(g)) return g.told!.card !== claim && !cardOf(g, g.told!.card).wild ? 1 : 0;
  if (skill === 'reader') {
    const { lie, tell } = g.setup.rival;
    const caught = g.track.filter((t) => t.called && t.lie).length;
    if (tell === 'away') return gesture === 'away' ? 1 : 0;
    if (tell === 'laugh') return gesture === 'laugh' ? 0 : 1;
    if (tell === 'turned') return gesture === 'away' ? 0 : 1;
    if (tell === 'shift') return (gesture === 'away') === (caught % 2 === 0) ? 1 : 0;
    if (tell === 'coughBig' && cardOf(g, claim).risk >= 2) return gesture === 'cough' ? 1 : 0;
    if (lie === 'poor') return g.him.beans < 6 ? 1 : 0;
    if (lie === 'third') return g.track.length % 3 === 2 ? 1 : 0;
    if (lie === 'believed') return g.track.at(-1)?.called === false ? 1 : 0;
  }
  const n = g.notes[gesture];
  return (n.lie + 0.5) / (n.lie + n.truth + 1);
}

export function cardBot(skill: CardSkill, rng: Rng) {
  return (g: CardGame): CardGame => {
    if (g.told) {
      if (!canCall(g) || skill === 'honest') return answerCard(g, false);
      if (skill === 'blind') return answerCard(g, rng.chance(0.4));
      const c = cardOf(g, g.told.claim);
      const effect = (g.me.guard ? 0 : (c.hit ?? 0)) + (c.gain ?? 0) + (c.hit || c.gain ? 0 : 1.3);
      const p = lieChance(g, skill);
      return answerCard(g, p * (effect + c.risk) > (1 - p) * c.risk);
    }
    const { hand } = g.me;
    const claims = sayable(g, g.setup.deck);
    if (skill === 'honest' || skill === 'blind') {
      const at = rng.int(0, hand.length - 1);
      const real = cardOf(g, hand[at]!).wild ? claims[0]! : hand[at]!;
      return tellCard(g, at, skill === 'blind' && rng.chance(0.4) ? rng.pick(claims)! : real);
    }
    let best = { at: 0, claim: claims[0]!, v: -Infinity };
    hand.forEach((id, at) => {
      for (const claim of claims) {
        const lie = id !== claim && !cardOf(g, id).wild;
        const p = skill === 'reader' ? callChance(g, claim) : 0.35;
        const { risk } = cardOf(g, claim);
        const v =
          (lie ? (1 - p) * value(g, claim) - p * risk : value(g, claim) + p * risk) -
          0.25 * value(g, id);
        if (v > best.v) best = { at, claim, v };
      }
    });
    return tellCard(g, best.at, best.claim);
  };
}

export function playCards(setup: CardSetup, skill: CardSkill, seed: string): CardGame {
  const move = cardBot(skill, createRng(seed, 'card-bot'));
  let g = startCards(setup);
  for (let i = 0; i < 200 && cardsWon(g) === null; i++) g = move(g);
  return g;
}
