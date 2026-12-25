/** 모래 고장의 상태(M9-60c). 규칙은 core/sand(창 묶음과 함께 받는다) */
export interface SandState {
  /** 마지막으로 간 날. 아직이면 0 */
  day: number;
  /** 그날 한 일(well·run·star·dig·food). 한 번씩만 물을 준다 */
  did: string[];
  /** 물주머니에 든 물. 모래 고장에서만 쓴다 */
  water: number;
  /** 드러난 유적 수 */
  dug: number;
  /** 이은 별자리 수 */
  stars: number;
  /** 낙타 달리기에서 가장 많이 모은 물병 */
  best: number;
  /** 물로 바꾼 장식 */
  got: string[];
}
export const NEW_SAND: SandState = {
  day: 0,
  did: [],
  water: 0,
  dug: 0,
  stars: 0,
  best: 0,
  got: [],
};
