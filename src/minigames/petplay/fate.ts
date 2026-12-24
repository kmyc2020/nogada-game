/** 함께 놀기(M9-04)의 판. 날과 시각마다 좋아하는 데와 몸짓이 다르다 */
import { deriveRng } from '../../core/rng';

export type Way = 'up' | 'left' | 'right' | 'down';
export const WAYS: readonly Way[] = ['up', 'left', 'right', 'down'];

export function petPlayFate(seed: string, day: number, hour: number, no: number) {
  const rng = deriveRng(seed, `pet.play/${no}`, day, hour);
  const left = [0, 1, 2, 3];
  /** 쓰다듬을 곳 넷의 좋아하는 차례 */
  const spots: number[] = [];
  while (left.length) spots.push(...left.splice(rng.int(0, left.length - 1), 1));
  const moves = Array.from({ length: 4 }, () => WAYS[rng.int(0, 3)]!);
  return { spots, moves };
}
