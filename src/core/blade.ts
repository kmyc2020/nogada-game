/**
 * 떠돌이 고수와 칼 맞대기(M9-20c, IDEAS 16가)의 규칙. 판과 함께 뒤에서 받는다.
 *
 * 고수마다 정해진 **초식**(칼이 오는 차례) 몇 가지를 돌려 쓴다. 칼이 오는 곳을 맞혀 받아치면 기세가 쌓이고,
 * 초식이 끝난 빈틈에 모은 기세만큼 크게 벤다. 어떤 초식의 빈틈은 늘 함정이다. 한 번 끝까지 본 초식은 수첩에 적혀
 * 지고 나서도 남는다. 그래서 첫 자세만 보고 나머지를 알아맞히게 된다. 고수마다 다른 것은 자세를 어떻게 속이는지다.
 */
import type { BladeStyle, WandererDef } from '../data/schema';
import { createRng } from './rng';

/** 칼이 오는 곳: 0 머리, 1 허리, 2 찌르기 */
export type Line = 0 | 1 | 2;
/** 받아치기 셋, 물러서기 / 빈틈에서 베기, 지켜보기 */
export type BladeAnswer = Line | 'back' | 'cut' | 'wait';

export const MAX_SPIRIT = 4;
export const MAX_STEPS = 3;
const BASE_HP = 5;

export interface BladeSetup {
  seed: string;
  foe: Pick<WandererDef, 'style' | 'hp' | 'hurt' | 'forms'>;
  /** 준비한 것 0~3. 하나마다 버티는 횟수가 는다 */
  edge: number;
  /** 수첩에 적힌 초식(비트) */
  known: number;
}

export interface BladeShow {
  /** 보이는 자세. null이면 칼을 감췄다 */
  line: Line | null;
  /** 어깨를 들썩인다: 보이는 곳으로는 오지 않는다 */
  feint: boolean;
  /** 칼을 바꿔 쥐었다: 초식을 거꾸로 쓴다 */
  flip: boolean;
}

export interface BladeGame {
  setup: BladeSetup;
  hp: number;
  maxHp: number;
  foeHp: number;
  spirit: number;
  /** 물러설 수 있는 걸음. 받아칠 때마다 하나 돌아온다 */
  steps: number;
  /** 몇 번째 초식인지, 지금 쓰는 초식과 그 가운데 몇째 칼인지. 칼이 다 지나갔으면 빈틈이다 */
  round: number;
  form: number;
  flip: boolean;
  at: number;
  known: number;
  show: BladeShow;
  /** 이번 초식에서 이미 지나간 칼 */
  past: { show: BladeShow; real: Line }[];
  last: {
    answer: BladeAnswer;
    kind: 'parry' | 'hurt' | 'dodge' | 'cut' | 'trap' | 'saw' | 'wait';
    real: Line | null;
    damage: number;
    /** 수첩에 새로 적은 초식 */
    noted: number | null;
  } | null;
}

/** 마지막 고수는 다칠 때마다 속이는 법을 바꾼다 */
const MIXED: readonly BladeStyle[] = ['hide', 'early', 'flip'];
export const bladeStyle = (g: Pick<BladeGame, 'setup' | 'foeHp'>): BladeStyle => {
  const { style, hp } = g.setup.foe;
  if (style !== 'all') return style;
  return MIXED[Math.min(2, Math.floor((1 - g.foeHp / hp) * 3))]!;
};

/** 이번 초식의 칼 차례 */
export const linesOf = (g: Pick<BladeGame, 'setup' | 'form' | 'flip'>): Line[] => {
  const lines = g.setup.foe.forms[g.form]!.lines;
  return g.flip ? [...lines].reverse() : [...lines];
};
export const isOpening = (g: BladeGame): boolean => g.at >= linesOf(g).length;
export const isTrap = (g: BladeGame): boolean => g.setup.foe.forms[g.form]!.trap === true;

function showOf(g: Omit<BladeGame, 'show'>): BladeShow {
  const lines = linesOf(g);
  const real = lines[g.at];
  const see = (line: Line | null | undefined, feint = false): BladeShow => ({
    line: line ?? null,
    feint,
    flip: g.flip,
  });
  if (real === undefined) return see(null);
  switch (bladeStyle(g)) {
    case 'plain':
      return see(real);
    // 첫 칼만 보이고 나머지는 소매에 감춘다
    case 'hide':
    case 'flip':
      return see(g.at === 0 ? real : null);
    // 첫 칼 뒤로는 어깨를 들썩이며 딴 데를 겨눈다
    case 'feint':
      if (g.at === 0) return see(real);
      return see(
        ((real + createRng(g.setup.seed, 'feint', g.round * 8 + g.at).int(1, 2)) % 3) as Line,
        true,
      );
    // 몸이 앞서간다: 보이는 자세는 다음 칼의 것이다
    case 'early':
      return see(lines[g.at + 1]);
    case 'all':
      return see(real);
  }
}

/** 다음 초식. 같은 것을 잇달아 쓰지 않는다 */
function nextForm(g: Omit<BladeGame, 'show' | 'form' | 'flip'>, before: number) {
  const rng = createRng(g.setup.seed, 'form', g.round);
  const form = rng.pick(g.setup.foe.forms.map((_, i) => i).filter((i) => i !== before))!;
  return { form, flip: bladeStyle(g) === 'flip' && rng.chance(0.5) };
}

export function startBlade(setup: BladeSetup): BladeGame {
  const maxHp = BASE_HP + Math.min(3, setup.edge);
  const base = {
    setup,
    hp: maxHp,
    maxHp,
    foeHp: setup.foe.hp,
    spirit: 0,
    steps: MAX_STEPS,
    round: 0,
    at: 0,
    known: setup.known,
    past: [],
    last: null,
  };
  const g = { ...base, ...nextForm(base, -1) };
  return { ...g, show: showOf(g) };
}

export const bladeWon = (g: BladeGame): boolean | null =>
  g.foeHp <= 0 ? true : g.hp <= 0 ? false : null;

export function canAnswer(g: BladeGame, answer: BladeAnswer): boolean {
  if (bladeWon(g) !== null) return false;
  if (answer === 'cut' || answer === 'wait') return isOpening(g);
  return !isOpening(g) && (answer !== 'back' || g.steps > 0);
}

export function answerBlade(g: BladeGame, answer: BladeAnswer): BladeGame {
  if (!canAnswer(g, answer)) return g;
  const { hurt } = g.setup.foe;
  if (answer === 'cut' || answer === 'wait') {
    const trap = isTrap(g);
    const cut = answer === 'cut';
    const damage = cut && !trap ? 1 + g.spirit : 0;
    const base = {
      ...g,
      hp: g.hp - (cut && trap ? hurt : 0),
      foeHp: Math.max(0, g.foeHp - damage),
      // 함정을 알아보면 기세가 오른다
      spirit: cut ? 0 : Math.min(MAX_SPIRIT, g.spirit + (trap ? 1 : 0)),
      round: g.round + 1,
      at: 0,
      past: [],
      last: {
        answer,
        kind: cut ? (trap ? 'trap' : 'cut') : trap ? 'saw' : 'wait',
        real: null,
        damage: cut && trap ? hurt : damage,
        // 빈틈까지 겪어야 함정인지 안다
        noted: g.known & (1 << g.form) ? null : g.form,
      } as const,
      known: g.known | (1 << g.form),
    };
    const next = { ...base, ...nextForm(base, g.form) };
    return { ...next, show: showOf(next) };
  }
  const real = linesOf(g)[g.at]!;
  const kind = answer === 'back' ? 'dodge' : answer === real ? 'parry' : 'hurt';
  const next = {
    ...g,
    hp: g.hp - (kind === 'hurt' ? hurt : 0),
    spirit: kind === 'parry' ? Math.min(MAX_SPIRIT, g.spirit + 1) : kind === 'hurt' ? 0 : g.spirit,
    steps:
      kind === 'dodge'
        ? g.steps - 1
        : kind === 'parry'
          ? Math.min(MAX_STEPS, g.steps + 1)
          : g.steps,
    at: g.at + 1,
    past: [...g.past, { show: g.show, real }],
    last: { answer, kind, real, damage: kind === 'hurt' ? hurt : 0, noted: null } as const,
  };
  return { ...next, show: showOf(next) };
}
