/**
 * 게임 상태를 바꾸는 유일한 수단. UI·시뮬레이터가 dispatch한다.
 * 작업이 늘면 종류를 추가하고 reducer.ts의 처리기 표에 등록한다.
 */
export type Action = { type: 'tool/equip'; toolId: string };

export type ActionType = Action['type'];
