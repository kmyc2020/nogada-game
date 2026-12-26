/** 수레 길(M9-84). 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창 묶음과 함께 받는다 */
import cart from './cart.json';
import type { PetGrade } from '../core/pets';

export interface CartDef {
  id: string;
  name: string;
  emoji: string;
  /** 쌓을 수 있는 층 */
  layers: number;
  /** 펫이 끄는가. 아니면 내가 끈다 */
  pull: boolean;
  /** 가져야 하는 도구. 없으면 누구나(백근이 빌려준다) */
  tool?: string;
}
export type CartStep = 'hold' | 'block' | 'sweep' | 'bow';
export const cartData = cart as unknown as {
  carts: readonly CartDef[];
  /** 이만큼은 실어야 떠난다 */
  least: number;
  /** 보따리 하나에 드는 부피의 최소 */
  room: number;
  /** 고개 너머 장: 어디서 어느 숲을 지나, 몇 분이 들고, 이 고을 값의 몇 배를 받나 */
  market: { from: string; field: string; minutes: number; mul: number };
  /** 다른 고장까지 끌고 가면 그 고장 값의 몇 배를 받나 */
  road: { mul: number };
  /** 도중에 돌아오면 드는 시간의 몫 */
  quit: number;
  /** 도둑이 떨군 돈주머니 하나: 실은 것 값의 몫, 최소, 한 나들이에 최대 몇 개 */
  sack: { share: number; min: number; most: number };
  grabMs: number;
  /** 처음에 골라져 있는 분류. 광석·보석·전리품은 만드는 데 쓰니 빼 둔다 */
  trade: readonly string[];
  fighters: readonly string[];
  /** 수레를 끄는 펫: 자란 뒤에만 / 언제나. 전설과 초전설은 누구나 */
  pullers: { grown: readonly string[]; any: readonly string[] };
  power: Readonly<Record<PetGrade, readonly number[]>>;
  foe: number;
  steps: Readonly<Record<CartStep, number>>;
};
