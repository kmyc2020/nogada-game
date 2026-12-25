/** 내가 여는 잔치(M9-40g). 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창 묶음과 함께 받는다 */
import feast from './feast.json';
import type { FeteDef } from './schema';

export type FeastPlay = FeteDef['kind'];
export type FeastDecor = 'flower' | 'lantern' | 'flag' | 'screen';
interface Pick<Id> {
  id: Id;
  emoji: string;
  name: string;
  price: number;
}
export interface FeastConfig {
  every: number;
  qty: number;
  need: number;
  least: number;
  groups: { id: string; emoji: string; name: string; cats: string[]; items: string[] }[];
  plays: Pick<FeastPlay>[];
  decors: Pick<FeastDecor>[];
  likes: Record<string, { foods: string[]; play: FeastPlay; decor: FeastDecor }>;
}
export const FEAST = feast as unknown as FeastConfig;
