/** 그림패: 놀이의 규칙과, 누구와 어떤 묶음으로 둘 수 있는지 (M9-20d) */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import type { Action } from './actions';
import {
  answerCard,
  canCall,
  cardsWon,
  spread,
  startCards,
  tellCard,
  type CardGame,
  type CardTold,
} from './cardPlay';
import { cardRivals, isDeckReady, nextCardRival, ownCards } from './cards';
import { roomPieces } from './fair';
import { neighborRecord } from './neighbors';
import { reduce } from './reducer';
import { createInitialState, type GameState } from './state';

const data = getGameData();
const { cards } = data;
const dallae = cards.rivals[0]!;
const start = (rival = dallae): CardGame =>
  startCards({
    seed: 'rule',
    cards: cards.cards,
    deck: spread(cards.starter),
    rival,
    beans: cards.beans,
    rounds: cards.rounds,
  });
const told = (card: string, claim: string): CardTold => ({
  by: 'him',
  card: `card.${card}`,
  claim: `card.${claim}`,
  gesture: 'away',
});
const facing = (t: CardTold): CardGame => ({ ...start(), told: t });

describe('믿기와 뒤집기', () => {
  it('믿으면 거짓이어도 말한 그림대로 되고, 참인지는 적히지 않는다', () => {
    const g = answerCard(facing(told('turtle', 'tiger')), false);
    expect(g.last).toMatchObject({ called: false, lie: true, me: -3, him: 0 });
    expect(g.notes.away).toEqual({ truth: 0, lie: 0 });
  });
  it('뒤집어서 거짓이면 말한 쪽이 세기만큼 잃고 아무 일도 없다', () => {
    const g = answerCard(facing(told('turtle', 'tiger')), true);
    expect(g.last).toMatchObject({ called: true, lie: true, me: 0, him: -2 });
    expect(g.notes.away).toEqual({ truth: 0, lie: 1 });
  });
  it('뒤집어서 참이면 그림대로 되고 세기만큼 더 잃는다', () => {
    const g = answerCard(facing(told('tiger', 'tiger')), true);
    expect(g.last).toMatchObject({ lie: false, me: -5 });
    expect(g.notes.away).toEqual({ truth: 1, lie: 0 });
  });
  it('달은 무엇이라 말해도 참이다', () => {
    expect(answerCard(facing(told('moon', 'tiger')), true).last).toMatchObject({ lie: false });
  });
  it('곰은 다음에 받을 것을 한 번만 막는다', () => {
    const g = facing(told('tiger', 'tiger'));
    const one = answerCard({ ...g, me: { ...g.me, guard: true } }, false);
    expect(one.last).toMatchObject({ me: 0, blocked: true });
    expect(one.me.guard).toBe(false);
  });
  it('부엉이 뒤의 말은 못 뒤집는다', () => {
    const g = facing(told('turtle', 'tiger'));
    const hushed = { ...g, him: { ...g.him, hush: true } };
    expect(canCall(hushed)).toBe(false);
    expect(answerCard(hushed, true)).toBe(hushed);
    expect(answerCard(hushed, false).him.hush).toBe(false);
  });
  it('까치로 엿본 말은 믿어도 수첩에 적힌다', () => {
    const g = facing(told('turtle', 'tiger'));
    const g2 = answerCard({ ...g, me: { ...g.me, peek: true } }, false);
    expect(g2.notes.away).toEqual({ truth: 0, lie: 1 });
    expect(g2.me.peek).toBe(false);
  });
  it('등잔이 다 타면 콩이 많은 쪽이 이기고, 같으면 내가 진다', () => {
    const g = { ...start(), round: cards.rounds };
    const end = (me: number, him: number) =>
      cardsWon({ ...g, me: { ...g.me, beans: me }, him: { ...g.him, beans: him } });
    expect([end(5, 4), end(5, 5), end(4, 5)]).toEqual([true, false, false]);
  });
});

describe('말하기', () => {
  it('내 묶음에 없는 그림은 말할 수 없고, 낸 자리에는 새 패가 온다', () => {
    const g = start();
    expect(tellCard(g, 0, 'card.dragon')).toBe(g);
    expect(tellCard(g, 3, 'card.rabbit')).toBe(g);
    const next = tellCard(g, 0, 'card.rabbit');
    expect(next.me.hand).toHaveLength(3);
    expect(next.told?.by).toBe('him');
    expect(tellCard(next, 0, 'card.rabbit')).toBe(next);
  });
  it('묶음의 장수는 섞어도 그대로다', () => {
    let g = start(cards.rivals[3]);
    const count = (list: readonly string[]) => [...list].sort().join();
    for (let i = 0; i < 12 && cardsWon(g) === null; i++) {
      g = tellCard(g, 0, 'card.turtle');
      if (g.told) g = answerCard(g, false);
      for (const side of [
        { s: g.me, deck: g.setup.deck },
        { s: g.him, deck: spread(g.setup.rival.deck) },
      ]) {
        const rest = [...side.deck];
        for (const id of [...side.s.hand, ...side.s.pile]) {
          expect(rest).toContain(id);
          rest.splice(rest.indexOf(id), 1);
        }
      }
    }
    expect(count(g.setup.deck)).toBe(count(spread(cards.starter)));
  });
});

const base = (hour = cards.fromHour): GameState => {
  const s = structuredClone(createInitialState(data, { seed: 'cards', now: 0 }));
  s.player.gradeId = 'grade.g5';
  s.stats['money.earned'] = 10_000;
  s.clock.hour = hour;
  return s;
};
const run = (s: GameState, action: Action) => reduce(s, action, data);
const why = (s: GameState, action: Action) =>
  run(s, action).events.find((e) => e.type === 'action/rejected');

describe('주막의 자리', () => {
  it('만난 이웃만 나오고, 저녁에 차례대로 둔다', () => {
    const s = base();
    const here = cardRivals(s, data).map((r) => r.who);
    expect(here).toContain('neighbor.dallae');
    expect(here).not.toContain('neighbor.neoksal');
    expect(nextCardRival(s, data)).toBe(dallae);
    expect(why(base(10), { type: 'card/enter', who: dallae.id })).toMatchObject({
      reason: 'too-early',
    });
    expect(why(s, { type: 'card/enter', who: 'cards.moru' })).toMatchObject({ reason: 'locked' });
    expect(why(s, { type: 'card/enter', who: 'cards.neoksal' })).toMatchObject({
      reason: 'unknown-item',
    });
  });

  it('지면 버릇을 하나씩 듣고, 이기면 패를 받고 친해진다. 돈은 오가지 않는다', () => {
    let s = base();
    const money = s.player.money;
    for (const tip of dallae.tips) {
      s = run({ ...s, clock: base().clock }, { type: 'card/enter', who: dallae.id }).state;
      expect(s.clock.hour).toBe(cards.fromHour + cards.hours);
      const r = run(s, { type: 'card/finish', won: false });
      expect(r.events).toContainEqual(expect.objectContaining({ type: 'card/finished', tip }));
      s = r.state;
    }
    const bond = neighborRecord(s, dallae.who).bond;
    s = run({ ...s, clock: base().clock }, { type: 'card/enter', who: dallae.id }).state;
    s = run(s, { type: 'card/finish', won: true }).state;
    expect(neighborRecord(s, dallae.who).bond).toBe(bond + cards.hearts.first);
    expect(ownCards(s, data)).toMatchObject(dallae.prize);
    expect(nextCardRival(s, data)).not.toBe(dallae);
    expect(s.player.money).toBe(money);
    expect(why(s, { type: 'card/finish', won: true })).toMatchObject({ reason: 'nothing-here' });
  });

  it('가진 만큼, 정한 장수로만 묶음을 짠다', () => {
    const s = base();
    s.cards.wins = { [dallae.id]: 1 };
    const deck = { 'card.rabbit': 3, 'card.turtle': 3, 'card.tiger': 2, 'card.bear': 2 };
    expect(run(s, { type: 'card/deck', deck }).state.cards.deck).toEqual(deck);
    expect(isDeckReady(base(), data, deck)).toBe(false);
    for (const bad of [
      { ...deck, 'card.bear': 1 },
      { ...deck, 'card.rabbit': 4, 'card.bear': 1 },
      { ...deck, 'card.none': 1, 'card.bear': 1 },
      { ...deck, 'card.rabbit': 3.5, 'card.bear': 1.5 },
    ])
      expect(why(s, { type: 'card/deck', deck: bad })).toMatchObject({ reason: 'invalid-result' });
  });

  it('마지막 이웃을 이기면 병풍을 받는다', () => {
    const s = base();
    s.cards.wins = { 'cards.neoksal': 1 };
    expect(roomPieces(s, data).find((p) => p.id === 'prize.cards_screen')!.owned).toBe(true);
  });
});
