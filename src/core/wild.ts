/**
 * 숲의 주인(M9-98, design/WILD §1·2): 돌아다니는 주인과 나 사이에 남는 것, 산삼을 지고 나왔을 때의 셈.
 * 주인의 움직임은 화면(`minigames/wild`)이 맡고, 여기서는 날이 지나도 남는 것만 안다.
 */
import type { FieldDef } from '../data';
import type { GameState } from './state';

export interface LordRecord {
  /** 이 숲에 처음 들어선 날. 그날은 기척뿐이고 이튿날부터 돌아다닌다 */
  seen: number;
  /** 다친 몫(0~1)과 그날. 하룻밤에 절반씩 낫는다 */
  hurt: number;
  day: number;
  /** 지금까지 마주친 가장 높은 단계(1 사냥감 ~ 5 전설) */
  rank: number;
  /** 산삼 자리마다 마지막으로 뽑은 날(0 = 아직) */
  roots: number[];
}
export type LordDef = NonNullable<FieldDef['owner']>;
/** 지고 나온 산삼: 뽑은 자리와, 넉살에게 넘길지 약으로 달일지 */
export interface BigLoad {
  spots: number[];
  how: 'sell' | 'brew';
}
export const HAULED = 'wild.hauls';

export const wildOf = (state: GameState, fieldId: string): LordRecord =>
  state.fields.wild[fieldId] ?? { seen: 0, hurt: 0, day: 0, rank: 0, roots: [] };

export function hurtNow({ hurt, day }: LordRecord, today: number): number {
  const left = hurt * 0.5 ** Math.max(0, today - day);
  return left < 0.05 ? 0 : left;
}
export const rootReady = (r: LordRecord, def: LordDef, i: number, today: number): boolean =>
  !r.roots[i] || today - r.roots[i] >= def.again;
/** 받혀도 쓰러지지는 않는다 */
export const goredTo = (hp: number, maxHp: number, def: LordDef): number =>
  Math.max(1, hp - Math.round(maxHp * def.gore));
export const bigPay = (def: LordDef, n: number): number =>
  n < 1 ? 0 : Math.round(def.price * def.many[Math.min(n, def.many.length) - 1]!);
export const canHold = (state: GameState, def: LordDef): number =>
  state.tools.equipped['slot.carrier'] ? def.pack : def.hands;

/** 지고 온 산삼이 말이 되는가 */
export function bigValid(state: GameState, field: FieldDef, { spots, how }: BigLoad): boolean {
  const def = field.owner;
  if (!def || !['sell', 'brew'].includes(how) || spots.length < 1) return false;
  const r = wildOf(state, field.id);
  return (
    new Set(spots).size === spots.length &&
    spots.every((i) => i in def.roots && rootReady(r, def, i, state.clock.day))
  );
}
