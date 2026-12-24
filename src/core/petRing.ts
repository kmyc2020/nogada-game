/**
 * 펫 겨루기(M9-06, IDEAS 17가·7가)의 규칙. 판과 함께 뒤에서 받는다. 순수 함수.
 *
 * 셋씩 데리고 나와 하나씩 앞에 세운다. 둘이 한꺼번에 움직이고, 덤비기는 모으기를, 모으기는 막기를,
 * 막기는 덤비기를 이긴다. 모은 기운으로 재주를 부리고, 속성이 안 맞으면 바꿔 세운다.
 * 고수는 먼저 몸짓을 보인다. 그 몸짓이 참인지 읽는 것이 이 놀이다. 버릇은 그 사람의 것이라 늘 같다.
 */
import type { RingConfig, RingHabit, RingMaster } from '../data/schema';
import type { GameData } from '../data';
import {
  duelPet,
  freshPet,
  petGrade,
  petLevel,
  petName,
  type DuelPet,
  type Pet,
  type PetKit,
} from './pets';
import { xpForLevel } from './growth';
import { createRng } from './rng';

export type RingMove = 'hit' | 'gather' | 'guard' | 'trick';
export type RingAct = { do: RingMove } | { do: 'swap'; to: number };

/** 판에 나온 펫 하나 */
export interface RingPet {
  name: string;
  /** 앞세우는 속성 */
  attr: string;
  might: number;
  art: DuelPet;
}
export interface RingSetup {
  seed: string;
  rules: RingConfig['rules'];
  master: Pick<RingMaster, 'habits'>;
  mine: RingPet[];
  theirs: RingPet[];
}

export interface Fighter {
  hp: number;
  max: number;
  energy: number;
  /** 막아 줄 방울, 신난 차례 */
  shield: number;
  fury: number;
}
export interface Side {
  at: number;
  pets: Fighter[];
}
export interface RingShow {
  /** 보이는 몸짓(null = 등을 돌려 안 보임) */
  tell: RingAct['do'] | null;
  /** 이 고수만의 신호 */
  sign: boolean;
}

/** 한 차례에 일어난 일. 화면은 이것을 차례로 보여 준다 */
export type RingBeat =
  | { type: 'swap'; side: 0 | 1; to: number }
  | { type: 'guard' | 'gather'; side: 0 | 1; energy: number }
  | {
      type: 'hit' | 'trick' | 'burst' | 'counter';
      side: 0 | 1;
      damage: number;
      /** 속성: 1 = 강함, -1 = 약함 */
      edge: -1 | 0 | 1;
      guarded: boolean;
      blocked: boolean;
      left: number;
    }
  | { type: 'heal'; side: 0 | 1; amount: number }
  | { type: 'drain'; side: 0 | 1; amount: number }
  | { type: 'dizzy'; side: 0 | 1 }
  | { type: 'down'; side: 0 | 1 };

export interface RingGame {
  setup: RingSetup;
  turn: number;
  sides: [Side, Side];
  /** 고수가 이번에 정말로 할 것. 화면에는 보이지 않는다 */
  real: RingAct;
  show: RingShow;
  /** 쓰러져서 다음 펫을 골라야 한다 */
  pick: boolean;
  /** 어지러움: 다음 몸짓을 [내가 못 읽음, 고수가 못 속임] */
  dizzy: [boolean, boolean];
  past: { show: RingShow; real: RingAct; mine: RingAct }[];
  beats: RingBeat[];
}

/** 판에서의 힘: 등급이 바탕이고, 자란 만큼 는다. 처음에 빨리 늘고 뒤로 갈수록 더디다 */
export function mightOf(data: GameData, pet: Pet): number {
  const grade = petGrade(pet.def);
  const [low, high] = data.ring.rules.might[grade];
  const top = data.pets.grades[grade].steps.at(-1)!;
  const grown = Math.min(1, (petLevel(data, pet) - 1) / (top - 1));
  return low + (high - low) * Math.sqrt(grown);
}

export function ringPet(data: GameData, pet: Pet, kit?: PetKit): RingPet {
  return {
    name: petName(pet),
    attr: pet.own.attr,
    // 재주의 힘과 길이를 올려 주는 것들도 판에서는 힘이 된다
    might: mightOf(data, pet) * (1 + (kit ? kit.power * 0.6 + kit.ms * 0.4 : 0)),
    art: duelPet(data, pet, kit),
  };
}

/** 고수가 데리고 나오는 셋 */
export const masterTeam = (data: GameData, master: RingMaster): RingPet[] =>
  master.pets.map(({ pet, attr, level }, i) => {
    const one = ringPet(data, {
      def: data.petById[pet]!,
      own: { ...freshPet(i + 1, pet, attr, 1), exp: xpForLevel(data, level) },
    });
    return { ...one, might: one.might * master.craft };
  });

/** 이것을 이기는 것 */
export const BEATEN_BY: Record<'hit' | 'gather' | 'guard', 'hit' | 'gather' | 'guard'> = {
  hit: 'guard',
  gather: 'hit',
  guard: 'gather',
};
const other = (side: 0 | 1): 0 | 1 => (side === 0 ? 1 : 0);
export const teamOf = (g: Pick<RingGame, 'setup'>, side: 0 | 1): RingPet[] =>
  side === 0 ? g.setup.mine : g.setup.theirs;
export const frontOf = (g: Pick<RingGame, 'setup' | 'sides'>, side: 0 | 1) => {
  const { at, pets } = g.sides[side];
  return { pet: teamOf(g, side)[at]!, now: pets[at]! };
};

/** 속성의 맞물림: 앞엣것이 뒤엣것을 누른다 */
export function edgeOf(cycle: readonly string[], from: string, to: string): -1 | 0 | 1 {
  const [a, b] = [cycle.indexOf(from), cycle.indexOf(to)];
  if ((a + 1) % cycle.length === b) return 1;
  return (b + 1) % cycle.length === a ? -1 : 0;
}

/** 재주를 부리면 큰 재주가 되는지 */
export const isBig = (g: RingGame, side: 0 | 1): boolean => {
  const { pet, now } = frontOf(g, side);
  return now.energy >= g.setup.rules.burst && pet.art.bursts.length > 0;
};

export function canAct(g: RingGame, act: RingAct): boolean {
  if (ringWon(g) !== null) return false;
  if (act.do === 'swap') {
    const { at, pets } = g.sides[0];
    return act.to !== at && (pets[act.to]?.hp ?? 0) > 0;
  }
  if (g.pick) return false;
  return act.do !== 'trick' || frontOf(g, 0).now.energy >= g.setup.rules.trick;
}

const fresh = (p: RingPet, rules: RingConfig['rules']): Fighter => {
  const max = Math.round(p.might * rules.hp);
  return {
    hp: max,
    max,
    energy: 1,
    shield: p.art.gifts.shield ? 1 : 0,
    fury: 0,
  };
};

export function startRing(setup: RingSetup): RingGame {
  const side = (team: RingPet[]): Side => ({
    at: 0,
    pets: team.map((p) => fresh(p, setup.rules)),
  });
  const g: RingGame = {
    setup,
    turn: 0,
    sides: [side(setup.mine), side(setup.theirs)],
    real: { do: 'hit' },
    show: { tell: 'hit', sign: false },
    pick: false,
    dizzy: [false, false],
    past: [],
    beats: [],
  };
  return { ...g, ...nextMove(g) };
}

// ── 고수의 버릇 ──────────────────────────────────────────────

/** 지금 앞에 선 펫의 버릇. 버릇이 여럿인 고수는 펫마다 다르다 */
export const habitNow = (g: Pick<RingGame, 'setup' | 'sides'>): RingHabit => {
  const { habits } = g.setup.master;
  return habits[g.sides[1].at % habits.length]!;
};

const MOVES: Record<string, 'hit' | 'gather' | 'guard'> = { h: 'hit', g: 'gather', d: 'guard' };

function nextMove(g: RingGame): Pick<RingGame, 'real' | 'show'> {
  const rng = createRng(g.setup.seed, 'ring', g.turn);
  const habit = habitNow(g);
  const { rules } = g.setup;
  const { pet, now } = frontOf(g, 1);
  const last = g.past.at(-1);
  const mine = last && last.mine.do !== 'swap' ? last.mine.do : null;
  const base = mine === 'trick' || mine === null ? 'hit' : mine;
  const any = (['hit', 'gather', 'guard'] as const)[rng.weightedIndex(habit.mix)]!;
  const ready = now.energy >= (habit.patient ? rules.burst : rules.trick);

  let real: RingAct = { do: any };
  if (habit.way === 'loop') real = { do: MOVES[habit.loop![g.turn % habit.loop!.length]!]! };
  // 내가 방금 한 것을 따라 한다 / 방금 한 것을 이기는 것을 낸다
  else if (habit.way === 'copy') real = { do: base };
  else if (habit.way === 'counter') real = { do: BEATEN_BY[base] };
  // 밀리는 속성이면 바꿔 세운다
  else if (habit.way === 'dance') {
    const foe = frontOf(g, 0).pet.attr;
    const better = g.sides[1].pets.findIndex(
      (f, i) =>
        i !== g.sides[1].at &&
        f.hp > 0 &&
        edgeOf(rules.cycle, g.setup.theirs[i]!.attr, foe) > edgeOf(rules.cycle, pet.attr, foe),
    );
    if (better >= 0 && last?.real.do !== 'swap' && rng.chance(0.6))
      real = { do: 'swap', to: better };
  }
  if (ready && real.do !== 'swap') real = { do: 'trick' };
  // 가득 찬 기운을 또 모으지는 않는다
  if (real.do === 'gather' && now.energy >= rules.burst) real = { do: 'hit' };

  const sign = habit.sign > 0 && rng.chance(habit.sign);
  const lies =
    habit.lie === 'sign'
      ? sign
      : habit.lie === 'calm'
        ? !sign
        : habit.lie === 'hurt'
          ? now.hp < now.max / 2
          : habit.lie === 'full'
            ? now.energy >= rules.trick
            : false;
  // 어지러우면 속이지도 숨기지도 못한다
  if (g.dizzy[1]) return { real, show: { tell: real.do, sign: false } };
  if (g.dizzy[0]) return { real, show: { tell: null, sign } };
  const hides = habit.hide === 'always' || (habit.hide === 'odd' && g.turn % 2 === 1);
  if (hides) return { real, show: { tell: null, sign } };
  return { real, show: { tell: lies ? feint(real) : real.do, sign } };
}

/** 거짓 몸짓: 그 몸짓에 맞춘 답이 정말로 할 것에 진다. 읽어 냈다면 보인 그대로 내면 이긴다 */
const feint = ({ do: real }: RingAct): RingMove =>
  real === 'trick' ? 'guard' : real === 'swap' ? 'gather' : BEATEN_BY[real];

// ── 한 차례 ──────────────────────────────────────────────────

export function playRing(before: RingGame, mine: RingAct): RingGame {
  if (!canAct(before, mine)) return before;
  const g: RingGame = {
    ...before,
    sides: structuredClone(before.sides),
    dizzy: [false, false],
    beats: [],
  };
  // 쓰러진 자리를 채우는 것은 차례를 쓰지 않는다
  if (g.pick) {
    swap(g, 0, (mine as { to: number }).to);
    g.pick = false;
    return { ...g, ...nextMove(g) };
  }
  const acts: [RingAct, RingAct] = [mine, g.real];
  for (const side of [0, 1] as const) {
    const act = acts[side];
    if (act.do === 'swap') swap(g, side, act.to);
  }
  for (const side of [0, 1] as const)
    if (acts[side].do === 'guard') g.beats.push({ type: 'guard', side, energy: 0 });
  // 모으는 중에 맞으면 덜 모인다
  for (const side of [0, 1] as const) {
    if (acts[side].do !== 'gather') continue;
    const n = acts[other(side)].do === 'hit' ? 1 : 2;
    g.beats.push({ type: 'gather', side, energy: charge(g, side, n) });
  }
  const first: 0 | 1 = frontOf(g, 0).pet.art.pace >= frontOf(g, 1).pet.art.pace ? 0 : 1;
  for (const side of [first, other(first)]) {
    const act = acts[side].do;
    if (act !== 'hit' && act !== 'trick') continue;
    if (frontOf(g, side).now.hp <= 0 || frontOf(g, other(side)).now.hp <= 0) continue;
    strike(g, side, act, acts[other(side)].do);
  }
  for (const side of [0, 1] as const) {
    const { now } = frontOf(g, side);
    if (now.fury > 0 && acts[side].do !== 'trick') now.fury -= 1;
  }
  g.turn += 1;
  g.past = [...g.past, { show: before.show, real: before.real, mine }];
  if (ringWon(g) !== null) return g;
  if (frontOf(g, 1).now.hp <= 0) {
    // 고수는 내 앞의 펫을 누르는 속성부터 내보낸다
    const foe = frontOf(g, 0).pet.attr;
    const { pets } = g.sides[1];
    const next = pets
      .flatMap((f, i) => (f.hp > 0 ? [i] : []))
      .sort(
        (a, b) =>
          edgeOf(g.setup.rules.cycle, g.setup.theirs[b]!.attr, foe) -
          edgeOf(g.setup.rules.cycle, g.setup.theirs[a]!.attr, foe),
      )[0]!;
    swap(g, 1, next);
  }
  g.pick = frontOf(g, 0).now.hp <= 0;
  return { ...g, ...nextMove(g) };
}

function swap(g: RingGame, side: 0 | 1, to: number): void {
  g.sides[side].at = to;
  g.beats.push({ type: 'swap', side, to });
}

function charge(g: RingGame, side: 0 | 1, n: number): number {
  const { now } = frontOf(g, side);
  const was = now.energy;
  now.energy = Math.max(0, Math.min(g.setup.rules.burst, was + n));
  return now.energy - was;
}

function hurt(
  g: RingGame,
  side: 0 | 1,
  type: 'hit' | 'trick' | 'burst' | 'counter',
  mul: number,
  guarded = false,
): void {
  const { rules } = g.setup;
  const { pet, now } = frontOf(g, side);
  const foe = frontOf(g, other(side));
  const edge = edgeOf(rules.cycle, pet.attr, foe.pet.attr);
  const blocked = foe.now.shield > 0;
  const damage = blocked
    ? 0
    : Math.max(
        1,
        Math.round(
          pet.might *
            mul *
            (edge > 0 ? rules.strong : edge < 0 ? rules.weak : 1) *
            (now.fury > 0 ? 1 + (pet.art.gifts.fury ?? rules.fury) : 1),
        ),
      );
  if (blocked) foe.now.shield -= 1;
  foe.now.hp = Math.max(0, foe.now.hp - damage);
  g.beats.push({ type, side, damage, edge, guarded, blocked, left: foe.now.hp });
  if (foe.now.hp <= 0) g.beats.push({ type: 'down', side: other(side) });
}

function strike(g: RingGame, side: 0 | 1, act: 'hit' | 'trick', against: RingAct['do']): void {
  const { rules } = g.setup;
  const { pet, now } = frontOf(g, side);
  const foe = other(side);
  const guarded = against === 'guard';
  if (act === 'hit') {
    hurt(
      g,
      side,
      'hit',
      guarded ? rules.guarded : against === 'gather' ? rules.caught : 1,
      guarded,
    );
    if (!guarded || frontOf(g, foe).now.hp <= 0) return;
    charge(g, foe, 1);
    return hurt(g, foe, 'counter', rules.counter);
  }
  const { art } = pet;
  const big = isBig(g, side) ? art.bursts[0]! : null;
  const spent = now.energy;
  now.energy = 0;
  const through = art.kind === 'dig' ? 1 : big ? rules.burstGuarded : rules.trickGuarded;
  const { gifts } = art;
  hurt(
    g,
    side,
    big ? 'burst' : 'trick',
    (big ? rules.burstPower : rules.trickPower * spent) *
      (guarded ? through : 1) *
      (art.kind === 'ram' ? rules.ram : 1) *
      (1 + (gifts.strike ?? 0) * 0.3),
    guarded && through < 1,
  );
  // 재주마다 남기는 것
  const heal = (art.kind === 'splash' ? rules.splash : 0) + (gifts.heal ?? 0) + (big?.heal ?? 0);
  if (heal > 0 && now.hp < now.max) {
    const amount = Math.min(now.max - now.hp, Math.round(now.max * heal));
    now.hp += amount;
    g.beats.push({ type: 'heal', side, amount });
  }
  if (big?.shield) now.shield = Math.max(now.shield, 1);
  if (gifts.fury || big?.fury) now.fury = 2;
  if (frontOf(g, foe).now.hp <= 0) return;
  const drain = (art.kind === 'bark' ? 1 : 0) + (gifts.stun ? 1 : 0) + (big ? 1 : 0);
  if (drain > 0) {
    const amount = -charge(g, foe, -drain);
    if (amount > 0) g.beats.push({ type: 'drain', side: foe, amount });
  }
  if (art.kind === 'swirl') {
    g.dizzy[foe] = true;
    g.beats.push({ type: 'dizzy', side: foe });
  }
}

export const ringWon = (g: Pick<RingGame, 'sides'>): boolean | null =>
  g.sides[1].pets.every((p) => p.hp <= 0)
    ? true
    : g.sides[0].pets.every((p) => p.hp <= 0)
      ? false
      : null;
