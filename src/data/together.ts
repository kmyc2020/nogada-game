/**
 * 달래와 함께하는 저녁의 일(M9-76, design/START.md §4). 첫 화면이 보므로 작게 둔다.
 * fromDay일부터 hour시가 넘어 주막에 들르면 하루에 하나씩, 적힌 차례로.
 * needs: 그 일에 쓰는 것(적힌 차례로 쓴다). box: 아침 도시락이 낫게 하는 몫(최대 체력에서).
 */
import together from './together.json' with { type: 'json' };

export type EveId = 'fire' | 'salt' | 'chair' | 'brawl' | 'tusk';
export interface Eve {
  id: EveId;
  needs: { items: readonly string[]; qty: number } | null;
  /** 숲의 이 문에서 우두머리를 이긴 뒤에야 나온다 */
  after?: string;
}
export const togetherData = together as unknown as {
  neighbor: string;
  region: string;
  place: string;
  fromDay: number;
  hour: number;
  box: number;
  eves: readonly Eve[];
};
