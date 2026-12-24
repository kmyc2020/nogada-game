/**
 * 그림패의 규칙(M9-20d, IDEAS 5나). 판과 함께 뒤에서 받는다.
 *
 * 번갈아 패 한 장을 엎어 내며 **그림을 말한다**. 말할 수 있는 것은 제 묶음에 있는 그림뿐이다. 듣는 쪽은 믿거나 뒤집는다.
 * - 믿으면 말한 그림대로 된다(참인지는 모른다)
 * - 뒤집어서 거짓이면 말한 쪽이 그 그림의 세기만큼 콩을 잃고 아무 일도 없다
 * - 뒤집어서 참이면 그림대로 되고, 뒤집은 쪽이 세기만큼 더 잃는다
 * 운이 아니라 버릇을 읽어 이긴다: 상대마다 거짓말하는 때·몸짓·뒤집는 때가 정해져 있고, 뒤집어 본 것은 수첩에 적힌다.
 */
import type { CardDef, CardRival } from '../data/schema';
import { createRng, type Rng } from './rng';

export type Gesture = 'calm' | 'away' | 'laugh' | 'cough';
export const GESTURES: readonly Gesture[] = ['calm', 'away', 'laugh', 'cough'];

export interface CardSetup {
  seed: string;
  cards: readonly CardDef[];
  /** 내 묶음(그림 ID들) */
  deck: readonly string[];
  rival: Pick<CardRival, 'deck' | 'beans' | 'lie' | 'tell' | 'call'>;
  beans: number;
  rounds: number;
}

interface Side {
  beans: number;
  hand: string[];
  pile: string[];
  /** 다음에 받을 것을 막는다 */
  guard: boolean;
  /** 다음 말은 뒤집히지 않는다 */
  hush: boolean;
  /** 상대의 다음 패를 본다 */
  peek: boolean;
}

export interface CardTold {
  by: 'me' | 'him';
  card: string;
  claim: string;
  gesture: Gesture;
}
export interface CardLast extends CardTold {
  called: boolean;
  lie: boolean;
  /** 두 사람의 콩이 얼마나 바뀌었는지 */
  me: number;
  him: number;
  blocked: boolean;
}

export interface CardGame {
  setup: CardSetup;
  me: Side;
  him: Side;
  /** 지금 몇째 바퀴인지(0부터). 나 먼저, 그다음 상대 */
  round: number;
  /** 상대가 엎어 놓은 패. 있으면 내가 믿거나 뒤집을 차례다 */
  told: CardTold | null;
  last: CardLast | null;
  /** 몸짓마다 뒤집어 본 결과. 엿본 것도 적는다 */
  notes: Record<Gesture, { truth: number; lie: number }>;
  /** 상대의 말 가운데 참·거짓이 드러난 차례(모르면 null) */
  track: { called: boolean; lie: boolean | null }[];
  /** 내 말을 상대가 어떻게 받았는지 */
  heard: { claim: string; called: boolean; lie: boolean }[];
}

export const cardOf = (g: Pick<CardGame, 'setup'>, id: string): CardDef =>
  g.setup.cards.find((c) => c.id === id)!;
export const spread = (deck: Readonly<Record<string, number>>): string[] =>
  Object.entries(deck).flatMap(([id, n]) => Array.from({ length: n }, () => id));
/** 말할 수 있는 그림: 제 묶음에 있는 것(무엇이든 되는 패는 말할 수 없다) */
export const sayable = (g: Pick<CardGame, 'setup'>, deck: readonly string[]): string[] =>
  g.setup.cards.filter((c) => !c.wild && deck.includes(c.id)).map((c) => c.id);
const isLie = (g: Pick<CardGame, 'setup'>, card: string, claim: string): boolean =>
  card !== claim && !cardOf(g, card).wild;

const HAND = 3;
const POOR = 6;
const RICH = 6;

const shuffled = (rng: Rng, list: readonly string[]): string[] =>
  list
    .map((v) => ({ v, r: rng.next() }))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.v);

function draw(side: Side, deck: readonly string[], rng: Rng): Side {
  const hand = [...side.hand];
  let pile = [...side.pile];
  while (hand.length < HAND) {
    if (pile.length === 0) {
      // 손에 든 것을 빼고 다시 섞는다
      const rest = [...deck];
      for (const id of hand) rest.splice(rest.indexOf(id), 1);
      pile = shuffled(rng, rest);
    }
    hand.push(pile.pop()!);
  }
  return { ...side, hand, pile };
}

export function startCards(setup: CardSetup): CardGame {
  const side: Side = {
    beans: setup.beans,
    hand: [],
    pile: [],
    guard: false,
    hush: false,
    peek: false,
  };
  const none = () => ({ truth: 0, lie: 0 });
  return {
    setup,
    me: draw(side, setup.deck, createRng(setup.seed, 'me', 0)),
    him: draw(
      { ...side, beans: setup.rival.beans },
      spread(setup.rival.deck),
      createRng(setup.seed, 'him', 0),
    ),
    round: 0,
    told: null,
    last: null,
    notes: { calm: none(), away: none(), laugh: none(), cough: none() },
    track: [],
    heard: [],
  };
}

export function cardsWon(g: CardGame): boolean | null {
  if (g.him.beans <= 0) return true;
  if (g.me.beans <= 0) return false;
  // 등잔이 다 타면 콩이 많은 쪽. 같으면 먼저 낸 내가 진다
  return g.round >= g.setup.rounds ? g.me.beans > g.him.beans : null;
}

/** 가질 수 있는 가장 많은 콩 */
export const full = (g: Pick<CardGame, 'setup'>, who: CardTold['by']): number =>
  who === 'me' ? g.setup.beans : g.setup.rival.beans;

/** 말이 끝난 자리를 셈한다 */
function settle(g: CardGame, told: CardTold, called: boolean): CardGame {
  const lie = isLie(g, told.card, told.claim);
  const def = cardOf(g, told.claim);
  const mine = told.by === 'me';
  const by = { ...(mine ? g.me : g.him), hush: false };
  const to = { ...(mine ? g.him : g.me), peek: false };
  let [toBy, toTo, blocked] = [0, 0, false];
  if (called && lie) toBy -= def.risk;
  else {
    if (called) toTo -= def.risk;
    toBy += def.gain ?? 0;
    if (def.hit && to.guard) {
      blocked = true;
      to.guard = false;
    } else toTo -= def.hit ?? 0;
    if (def.guard) by.guard = true;
    if (def.hush) by.hush = true;
    if (def.peek) by.peek = true;
  }
  const [byWas, toWas] = [by.beans, to.beans];
  by.beans = Math.max(0, Math.min(full(g, told.by), by.beans + toBy));
  to.beans = Math.max(0, to.beans + toTo);
  const [dBy, dTo] = [by.beans - byWas, to.beans - toWas];
  return {
    ...g,
    me: mine ? by : to,
    him: mine ? to : by,
    told: null,
    last: { ...told, called, lie, me: mine ? dBy : dTo, him: mine ? dTo : dBy, blocked },
  };
}

// ── 상대의 버릇 ────────────────────────────────────────────

/** 거짓말할 차례인지 */
function wantsLie(g: CardGame, rng: Rng): boolean {
  const lied = g.track.length;
  switch (g.setup.rival.lie) {
    case 'often':
      return rng.chance(0.5);
    case 'poor':
      return g.him.beans < POOR;
    case 'third':
      return lied % 3 === 2;
    case 'believed':
      return g.track.at(-1)?.called === false;
  }
}

/** 맞힌 거짓의 수. 버릇을 뒤집는 사람이 본다 */
const caughtHim = (g: CardGame): number => g.track.filter((x) => x.called && x.lie).length;

function gestureFor(g: CardGame, lie: boolean, claim: string, rng: Rng): Gesture {
  switch (g.setup.rival.tell) {
    case 'none':
      return rng.pick(['calm', 'calm', 'laugh'] as const)!;
    case 'away':
      return lie ? 'away' : 'calm';
    case 'laugh':
      return lie ? 'calm' : 'laugh';
    case 'coughBig':
      return cardOf(g, claim).risk >= 2
        ? lie
          ? 'cough'
          : 'calm'
        : rng.chance(0.5)
          ? 'cough'
          : 'calm';
    case 'turned':
      return lie ? 'calm' : 'away';
    case 'shift':
      return lie === (caughtHim(g) % 2 === 0) ? 'away' : 'calm';
  }
}

/** 지금 그 그림이 얼마나 쓸모 있는지 */
function worth(g: CardGame, side: Side, to: Side, id: string): number {
  const c = cardOf(g, id);
  if (c.wild) return 5;
  const gain = Math.min(c.gain ?? 0, full(g, side === g.me ? 'me' : 'him') - side.beans);
  const hit = to.guard && c.hit ? 0.6 : Math.min(c.hit ?? 0, to.beans + 1);
  return (
    gain * 0.9 +
    hit +
    (c.guard && !side.guard ? 1.6 : 0) +
    (c.hush && !side.hush ? 1.7 : 0) +
    (c.peek && !side.peek ? 1.6 : 0)
  );
}
const best = <T>(list: readonly T[], score: (x: T) => number): T =>
  list.reduce((a, b) => (score(b) > score(a) ? b : a));

/** 상대가 패를 고르고 말한다 */
function hisTurn(g: CardGame): CardGame {
  const rng = createRng(g.setup.seed, 'rival', g.round);
  const { him, me } = g;
  const score = (id: string) => worth(g, him, me, id);
  const claims = sayable(g, spread(g.setup.rival.deck));
  const real = him.hand.filter((id) => !cardOf(g, id).wild);
  let card: string;
  let claim: string;
  if (him.hush || wantsLie(g, rng)) {
    // 가장 쓸모없는 패를 버리며 다른 그림을 말한다
    card = best(real, (id) => -score(id));
    const others = claims.filter((id) => id !== card).sort((a, b) => score(b) - score(a));
    claim = him.hush || rng.chance(0.65) ? others[0]! : (others[1] ?? others[0]!);
  } else if (real.length < him.hand.length && rng.chance(0.4)) {
    card = him.hand.find((id) => cardOf(g, id).wild)!;
    claim = best(claims, score);
  } else {
    card = best(real, score);
    claim = card;
  }
  const gesture = gestureFor(g, isLie(g, card, claim), claim, rng);
  const hand = [...him.hand];
  hand.splice(hand.indexOf(card), 1);
  return { ...g, him: { ...him, hand }, told: { by: 'him', card, claim, gesture } };
}

/** 상대가 내 말을 뒤집는지 */
export function hisCall(g: CardGame, card: string, claim: string): boolean {
  if (g.me.hush) return false;
  // 엿본 패는 늘 맞힌다
  if (g.him.peek) return isLie(g, card, claim);
  const rng = createRng(g.setup.seed, 'call', g.round);
  const before = g.heard.at(-1);
  switch (g.setup.rival.call) {
    case 'seldom':
      return rng.chance(0.15);
    case 'big':
      return cardOf(g, claim).risk >= 2;
    case 'turns':
      return g.round % 2 === 1;
    case 'same':
      return before?.claim === claim;
    case 'rich':
      return g.him.beans >= RICH;
    case 'count':
      return g.setup.deck.filter((id) => id === claim).length < 3;
    case 'caught':
      return before ? before.called && before.lie : rng.chance(0.5);
  }
}

// ── 내가 할 수 있는 것 ──────────────────────────────────────

/** 손의 at째 패를 엎어 내며 claim이라고 말한다. 상대의 대답과 다음 말까지 이어진다 */
export function tellCard(g: CardGame, at: number, claim: string): CardGame {
  const card = g.me.hand[at];
  if (cardsWon(g) !== null || g.told || !card || !sayable(g, g.setup.deck).includes(claim))
    return g;
  const called = hisCall(g, card, claim);
  const hand = g.me.hand.filter((_, i) => i !== at);
  const told: CardTold = { by: 'me', card, claim, gesture: 'calm' };
  const next = settle({ ...g, me: { ...g.me, hand } }, told, called);
  const { lie } = next.last!;
  const me = draw(next.me, g.setup.deck, createRng(g.setup.seed, 'me', g.round + 1));
  const done = { ...next, me, heard: [...g.heard, { claim, called, lie }] };
  return cardsWon(done) === null ? hisTurn(done) : done;
}

/** 엎어 놓인 패를 내가 엿보았는지 */
export const peeked = (g: CardGame): boolean => g.told !== null && g.me.peek;
/** 상대의 말을 뒤집을 수 있는지(부엉이 뒤에는 못 뒤집는다) */
export const canCall = (g: CardGame): boolean => g.told !== null && !g.him.hush;

/** 상대의 말을 믿거나 뒤집는다 */
export function answerCard(g: CardGame, call: boolean): CardGame {
  const { told } = g;
  if (!told || (call && !canCall(g))) return g;
  const saw = call || peeked(g);
  const next = settle(g, told, call);
  const { lie } = next.last!;
  const notes = { ...g.notes };
  if (saw) {
    const old = notes[told.gesture];
    notes[told.gesture] = lie ? { ...old, lie: old.lie + 1 } : { ...old, truth: old.truth + 1 };
  }
  const rng = createRng(g.setup.seed, 'him', g.round + 1);
  const him = draw(next.him, spread(g.setup.rival.deck), rng);
  return {
    ...next,
    him,
    notes,
    track: [...g.track, { called: call, lie: saw ? lie : null }],
    round: g.round + 1,
  };
}

/** 믿거나 뒤집었을 때 내 콩과 상대 콩이 어떻게 되는지(단추에 적는다) */
export function stakes(g: CardGame, claim: string) {
  const c = cardOf(g, claim);
  const hit = g.me.guard ? 0 : (c.hit ?? 0);
  return { believe: -hit, right: -c.risk, wrong: -hit - c.risk };
}
