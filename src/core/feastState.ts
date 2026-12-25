/** 내가 여는 잔치의 상태(M9-40g). 규칙은 core/feast(창 묶음과 함께 받는다) */
export interface FeastState {
  /** 마지막으로 연 날. 아직이면 0 */
  last: number;
  /** 한 번이라도 다녀간 이웃(방명록에 적힌 차례) */
  came: string[];
}
export const NEW_FEAST: FeastState = { last: 0, came: [] };
