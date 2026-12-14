/**
 * 게임 상태를 바꾸는 유일한 수단. UI·시뮬레이터가 dispatch한다.
 * 작업이 늘면 종류를 추가하고 reducer.ts의 처리기 표에 등록한다.
 */
export type Action =
  | { type: 'tool/equip'; toolId: string }
  /** 하루를 끝내고 정산한다. 남은 시간과 상관없이 언제든 할 수 있다 */
  | { type: 'day/sleep' }
  /** 현재 지역 장터에 재고 한 묶음(물건·경과 일수·품질)에서 qty개를 판다 */
  | { type: 'market/sell'; itemId: string; age: number; quality?: number; qty: number }
  /** 자유예금 넣기·빼기(냥, 정수). 현금 이동이므로 하루 수입·지출에 넣지 않는다 */
  | { type: 'bank/deposit'; amount: number }
  | { type: 'bank/withdraw'; amount: number };

export type ActionType = Action['type'];
