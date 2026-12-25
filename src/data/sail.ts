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
/** 짐이 상하는 까닭: 바위에 쿵, 옆으로 맞은 파도, 물도깨비 */
export type CargoHurt = 'rock' | 'wave' | 'imp';
export interface CargoKind {
  id: string;
  emoji: string;
  name: string;
  /** 이 일에는 두 상자씩 잃는다 */
  weak: CargoHurt;
}
export interface SailConfig {
  /** 이 등급부터 배를 빌린다 */
  grade: string;
  isles: IsleDef[];
  /** 뱃길 장사(IDEAS 38나). needs = 찾은 섬이 이만큼이면, far = 가장 먼 섬의 웃돈, pay = 등급 차례대로 다섯 상자 온전할 때의 삯 */
  cargo: {
    minutes: number;
    needs: number;
    boxes: number;
    far: number;
    pay: number[];
    kinds: CargoKind[];
  };
  /** 섬마다 귀한 것. 날마다 차례로 하나 */
  deals: Record<string, { want: Barter; give: Barter }[]>;
}
export const SAIL = sail as unknown as SailConfig;
export const isleById = (id: string): IsleDef | undefined => SAIL.isles.find((i) => i.id === id);
