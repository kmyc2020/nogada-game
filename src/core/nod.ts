/**
 * 용이 동료를 인정한다(M9-80b, design/MYTHIC §5.3): 함께 나가 끝까지 서서 열 번 이기면 그때부터 숨결을 맞춰 쏜다.
 * 지금은 달 토끼 하나. 센 횟수는 `stats`에 두어 저장의 틀을 바꾸지 않는다.
 */
import raw from '../data/mates.json';
import type { GameState } from './state';

export const DRAGON = 'pet.baby_dragon';
export const MOON = 'pet.moon_rabbit';
export const NOD_WINS: number = raw.nod;

const key = (no: number) => `pet.nod.${no}`;
/** 용과 함께 이긴 싸움 */
export const winsWith = (state: GameState, no: number): number => state.stats[key(no)] ?? 0;
export const nodded = (state: GameState, no: number): boolean => winsWith(state, no) >= NOD_WINS;

/** 이긴 싸움에 끝까지 서 있던 펫들. 이번에 막 인정받은 펫의 번호를 돌려준다 */
export function winTogether(draft: GameState, stood: readonly number[]): number[] {
  const mine = draft.pets.owned.filter((p) => stood.includes(p.no));
  if (!mine.some((p) => p.kind === DRAGON)) return [];
  return mine.flatMap(({ kind, no }) => {
    if (kind !== MOON || nodded(draft, no)) return [];
    draft.stats[key(no)] = (draft.stats[key(no)] ?? 0) + 1;
    return nodded(draft, no) ? [no] : [];
  });
}
