/** 일마다 겨루는 맞수(M9-82). 마을이 첫 화면에서 보므로 작게 둔다 */
import rivals from './rivals.json' with { type: 'json' };

export interface RivalDef {
  /** 이웃의 ID */
  id: string;
  /** 이긴 판의 수를 적는 기록(state.stats) */
  record: string;
  name: string;
  emoji: string;
  rounds: number;
  /** 이기면 열리는 곳과, 배운 재주를 써 볼 곳 */
  door: string;
  use: string;
  /** 이긴 나무로 만든 것을 놓는 자리 */
  at: readonly [number, number] | null;
  /** 첫 판을 이기면 주는 도구. 그 자리에 쓰는 것이 이미 있으면 주지 않는다 */
  gifts?: readonly string[];
  /** 내가 이긴 날, 진 날, 쉬는 날, 다 이긴 뒤에 하는 말 */
  won: readonly string[];
  lost: readonly string[];
  calm: readonly string[];
  friend: readonly string[];
  /** 진 쪽이 저녁까지 외치는 말. 없으면 톱밥을 머리에 인다 */
  shout?: { me: string; him: string };
}
export const rivalData = rivals as unknown as {
  rest: readonly [number, number];
  list: readonly RivalDef[];
};
export const rivalOf = (id: string): RivalDef | undefined =>
  rivalData.list.find((r) => r.id === id);
