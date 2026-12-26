/** 끝없는 굴에서 고른 힘이 무리에서 하는 짓(M9-101, jobs/abyss.md §2.5). 기본값은 첫 판의 숫자다 */
import type { DuelTalents } from '../../core/duel';
import type { Horde, Mob, Power } from './horde';

export interface Gifts {
  /** 구르기와 돌이 다시 차는 시간에 곱한다 */
  cooldown: number;
  /** 번개가 뛰는 수, 불씨의 크기, 어깨에 스친 줄이 받는 대수 */
  links: number;
  ember: number;
  shoulder: number;
  echo: number;
  echoR: number;
  /** 날아가는 힘(바위 주먹) */
  far: number;
  stones: number;
  stone: number;
  daze: number;
  /** 꾹 맞은 놈이 뻥버섯처럼 터진다 */
  burst: boolean;
  /** 안 다치는 횟수 */
  ward: number;
  mist: boolean;
  counter: number;
  fang: number;
  twin: boolean;
  /** 꾹 치면 예고를 끊고 이만큼 비틀(ms) */
  stop: number;
  endure: number;
  blaze: number;
  steady: boolean;
  /** 한 대의 가장 큰 값과, 방패로 덜 아픈 비율 */
  cap: number;
  soft: number;
  buddy: boolean;
  /** 더 품은 구르기 */
  dashes: number;
  heavy: number;
  light: number;
  charge: number;
  pace: number;
  leech: number;
  well: number;
  open: number;
  opener: number;
  finish: number;
  fury: number;
  calm: number;
  /** 되돌아오는 화살(물빛 용 활) */
  back: number;
}
export const PLAIN: Gifts = {
  cooldown: 1,
  links: 3,
  ember: 24,
  shoulder: 1,
  echo: 1,
  echoR: 170,
  far: 1.5,
  stones: 1,
  stone: 1,
  daze: 0,
  burst: false,
  ward: 0,
  mist: false,
  counter: 0,
  fang: 0,
  twin: false,
  stop: 0,
  endure: 0,
  blaze: 0,
  steady: false,
  cap: 34,
  soft: 1,
  buddy: false,
  dashes: 0,
  heavy: 1,
  light: 1,
  charge: 1,
  pace: 1,
  leech: 0,
  well: 0,
  open: 0,
  opener: 0,
  finish: 0,
  fury: 0,
  calm: 0,
  back: 0,
};

/** 싸움 재주(장비·스탯·고른 힘이 이미 합쳐진 것)를 무리의 말로 옮긴다 */
export function giftsOf(t: DuelTalents, wide: boolean): { gifts: Gifts; powers: Power[] } {
  const den = (k: keyof NonNullable<DuelTalents['den']>) => t.den?.[k] ?? 0;
  const powers: Power[] = [];
  if (t.arc > 0) powers.push('bolt');
  if (t.flame > 0) powers.push('ember');
  if (t.dashCut > 0) powers.push('shoulder');
  if (t.heavyEcho > 0) powers.push('echo');
  if (den('heavy') > 0) powers.push('fist');
  if (den('stone') > 0 || den('volley') > 0) powers.push('sling');
  return {
    powers,
    gifts: {
      cooldown: t.cooldown,
      links: Math.min(12, 3 * Math.max(1, Math.round(t.arc / 0.1))),
      ember: 24 + 8 * Math.max(0, Math.round(t.flame / 0.08) - 1),
      shoulder: Math.max(1, t.dashCut * 2),
      echo: Math.max(1, t.heavyEcho * 4),
      echoR: wide ? 240 : 170,
      far: 1.5 + 0.15 * Math.max(0, Math.round(den('heavy') / 0.3) - 1),
      stones: 1 + den('volley'),
      stone: 1 + den('stone'),
      daze: t.stoneDelay * 2,
      burst: den('burst') > 0,
      ward: t.ward,
      mist: den('mist') > 0,
      counter: t.counter,
      fang: t.fang,
      twin: den('twin') > 0,
      stop: t.heavyStop * 1.5,
      endure: t.endure,
      blaze: den('blaze'),
      steady: t.steady,
      cap: den('turtle') > 0 ? 25 : 34,
      soft: 1 - (t.shield?.cut ?? 0) * 0.4,
      buddy: den('buddy') > 0,
      dashes: t.dashes,
      heavy: 1 + den('heavy'),
      light: 1 + den('light'),
      charge: Math.max(0.4, 1 - den('charge')),
      pace: 1 + den('pace'),
      leech: den('leech') * 100,
      well: den('well') * 100,
      open: t.open,
      opener: den('opener'),
      finish: den('finish'),
      fury: den('fury'),
      calm: den('calm'),
      back: t.back,
    },
  };
}

const HELPLESS = new Set(['stun', 'down', 'held', 'tied', 'spin', 'dark', 'amok']);
/** 내가 치는 한 대에 곱하는 것: 맞는 놈과 내 처지를 본다 */
export function mulOf(h: Horde, m: Mob, most: number): number {
  const { gifts: g, me } = h;
  let k = 1;
  if (g.opener && m.hp >= most) k *= 1 + g.opener;
  if (g.finish && m.hp < most * 0.3) k *= 1 + g.finish;
  if (g.fury && me.hp < 40) k *= 1 + g.fury;
  if (g.calm && !me.hurtYet) k *= 1 + g.calm;
  if (g.open && (HELPLESS.has(m.mode) || m.flipped > h.t)) k *= 1 + g.open;
  if (g.blaze && me.blazing > h.t) k *= 1 + g.blaze;
  return k;
}
