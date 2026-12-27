/** 우기는 잔치(M9-110 §3): 말 하나에 바뀌는 것. 누구의 무엇이 언제까지 어떻게 되었나 */
export type BendKind =
  | 'big'
  | 'small'
  | 'fly'
  | 'cloud'
  | 'heavy'
  | 'light'
  | 'freeze'
  /** 셋이 한쪽 얼굴이 되어 그 좌판으로 간다 */
  | 'face'
  /** 온 장터가 이름을 부른다: 둘이 그쪽으로 */
  | 'call'
  /** 물건에 다리가 나 주인을 바꾸러 간다 */
  | 'walk'
  /** 고등어가 셋씩 날아온다 */
  | 'many'
  /** 참말에 우겨서 얼굴이 빨갛다 */
  | 'shy';
export type BendOn = 'me' | 'them' | 'myStall' | 'theirStall' | 'cart';
export interface Bend {
  kind: BendKind;
  on: BendOn;
  ms?: number;
}
export interface Live extends Bend {
  from: number;
  until: number;
}
export const BEND_MS = 8000;
export const SIZE = { min: 0.5, max: 1.8 } as const;

export const bend = (b: Bend, t: number): Live => ({
  ...b,
  from: t,
  until: t + (b.ms ?? BEND_MS),
});
export const has = (list: readonly Live[], on: BendOn, kind: BendKind, t: number): boolean =>
  list.some((b) => b.on === on && b.kind === kind && t < b.until);

/** 지금 어떤 몸인가. 겹쳐도 크기는 반에서 1.8배 안 */
export function bent(list: readonly Live[], on: BendOn, t: number) {
  const out = { size: 1, pace: 1, still: false, slip: false, fly: false };
  for (const b of list) {
    if (b.on !== on || t >= b.until) continue;
    if (b.kind === 'big') out.size *= SIZE.max;
    if (b.kind === 'small') [out.size, out.pace] = [out.size * SIZE.min, out.pace * 0.72];
    if (b.kind === 'heavy') out.pace *= 0.6;
    if (b.kind === 'shy') out.pace *= 0.85;
    if (b.kind === 'light') out.pace *= 1.3;
    if (b.kind === 'fly') [out.fly, out.pace] = [true, out.pace * 1.35];
    if (b.kind === 'cloud') out.slip = true;
    if (b.kind === 'freeze') out.still = true;
  }
  out.size = Math.max(SIZE.min, Math.min(SIZE.max, out.size));
  return out;
}
