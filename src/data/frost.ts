/** 북쪽 얼음 고장(M9-60d). 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창 묶음과 함께 받는다 */
import frost from './frost.json';
import type { Look } from './schema';

export interface FrostFish {
  id: string;
  name: string;
  /** 크기(cm) */
  size: [number, number];
  color: string;
  /** 찌가 떨다 마는 횟수. 이만큼 떨고 나서 쑥 들어간다 */
  nibbles: number;
  /** 떠는 세기(논리 px) */
  shake: number;
  /** 줄을 당기는 손이 드는 횟수 */
  pulls: number;
  /** 잡았을 때 한마디 */
  word: string;
}
export interface FrostFolk {
  id: string;
  name: string;
  look: Look;
  /** 마을에 서 있는 자리 */
  at: [number, number];
  /** 이 단계부터 밖에 나와 있다 */
  from: number;
  /** 단계(0~5)마다 하는 말 */
  lines: string[];
}
export interface FrostConfig {
  /** 이 필드에 가 본 뒤 열린다 */
  field: string;
  /** 단계마다 필요한 장작 */
  stages: number[];
  prize: { id: string; emoji: string; name: string };
  fish: FrostFish[];
  /** 길이(논리 px)와 뿌려 둔 눈꽃 */
  sled: { length: number; flakes: number };
  /** 오로라 마디마다 소리의 수 */
  song: number[];
  folk: FrostFolk[];
}
export const FROST = frost as unknown as FrostConfig;
