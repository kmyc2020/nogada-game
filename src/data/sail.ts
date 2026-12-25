/** 내 배로 바다(M9-60a)의 섬과 맞바꾸기. 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창 묶음과 함께 받는다 */
import sail from './sail.json';

export type Barter = readonly [item: string, qty: number];
export type IslePlay = 'poke' | 'echo' | 'riddle' | 'toss';
export interface IsleDef {
  id: string;
  name: string;
  emoji: string;
  /** 바다 위의 자리(minigames/sail) */
  at: readonly [number, number];
  /** 섬에서 하는 짧은 놀이 */
  play: IslePlay;
  /** 처음 닿으면 받는 것. 집 장식을 주는 섬은 fete.json의 isles에 있다 */
  gift?: Barter;
  /** 처음 닿으면 오르는 평판 */
  fame?: number;
}
export interface SailConfig {
  /** 이 등급부터 배를 빌린다 */
  grade: string;
  isles: IsleDef[];
  /** 섬마다 귀한 것. 날마다 차례로 하나 */
  deals: Record<string, { want: Barter; give: Barter }[]>;
}
export const SAIL = sail as unknown as SailConfig;
export const isleById = (id: string): IsleDef | undefined => SAIL.isles.find((i) => i.id === id);
