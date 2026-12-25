/** 바닷속 용궁의 상태(M9-60b). 규칙은 core/palace(창 묶음과 함께 받는다) */
export interface PalaceState {
  /** 마지막으로 부탁을 들어준 날. 아직이면 0 */
  day: number;
  /** 산호 마을을 밝힌 만큼 */
  lit: number;
  /** 주민마다 부탁을 들어준 수 */
  helped: Record<string, number>;
}
export const NEW_PALACE: PalaceState = { day: 0, lit: 0, helped: {} };
