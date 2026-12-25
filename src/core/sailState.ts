/** 내 배로 바다(M9-60a)의 상태. 규칙은 core/sail(창 묶음과 함께 받는다) */
export interface SailState {
  /** 닿은 섬(닿은 차례) */
  found: string[];
  /** 놀이까지 해낸 섬 */
  won: string[];
  /** 안개를 걷은 칸. 한 줄에 하나씩, 칸마다 1비트 */
  fog: number[];
  /** 마지막으로 물건을 맞바꾼 날. 아직이면 0 */
  day: number;
  /** 마지막으로 짐을 나른 날(뱃길 장사). 아직이면 0 */
  cargo: number;
}
export const NEW_SAIL: SailState = { found: [], won: [], fog: [], day: 0, cargo: 0 };
