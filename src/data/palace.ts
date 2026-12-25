/** 바닷속 용궁(M9-60b). 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창 묶음과 함께 받는다 */
import palace from './palace.json';

export type PalacePlay = 'ring' | 'clam' | 'find';
export interface PalaceFolk {
  id: string;
  play: PalacePlay;
  /** 집이 있는 자리 */
  x: number;
}
export interface PalaceConfig {
  region: string;
  /** 들어가는 자리 */
  place: string;
  legend: string;
  pearl: string;
  /** 단계마다 들어준 부탁의 수 */
  stages: number[];
  plays: PalacePlay[];
  folk: PalaceFolk[];
  king: number;
  /** 물건이 숨는 자리 */
  spots: { id: string; x: number }[];
  /** 진주조개 자리 */
  clams: [number, number][];
  /** 고리 길. 날마다 하나 */
  courses: [number, number][][];
  pearls: number;
}
export const PALACE = palace as unknown as PalaceConfig;
