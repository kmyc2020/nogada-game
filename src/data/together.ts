/**
 * 달래와 함께하는 저녁의 일(M9-76, design/START.md §4). 첫 화면이 보므로 작게 둔다.
 * fromDay일부터 hour시가 넘어 주막에 들르면 하루에 하나씩, 적힌 차례로.
 * needs: 그 일에 쓰는 것(적힌 차례로 쓴다). box: 아침 도시락이 낫게 하는 몫(최대 체력에서).
 */
import together from './together.json' with { type: 'json' };

export type EveId = 'fire' | 'salt' | 'chair' | 'brawl' | 'tusk' | 'laundry' | 'sign' | 'leak';
export interface Eve {
  id: EveId;
  needs: { items: readonly string[]; qty: number } | null;
  /** 숲의 이 문에서 우두머리를 이긴 뒤에야 나온다 */
  after?: string;
  /** 저녁이 아니라 낮의 마당 일. 강아지가 처음 자란 이튿날부터 */
  morning?: true;
  /** 이 일을 마친 뒤에야 나온다 */
  then?: EveId;
  /** 비 오는 날에만. 앞의 일에서 이만큼 지나도 안 오면 그날 온다 */
  rain?: number;
}
export const togetherData = together as unknown as {
  neighbor: string;
  region: string;
  place: string;
  fromDay: number;
  hour: number;
  box: number;
  /** 간판을 단 뒤 아침마다 받는 주막 몫(그날 남긴 돈에서) */
  share: number;
  /** 간판에 적을 국 이름. 저장에는 몇째인지(1부터)만 남는다 */
  signs: readonly string[];
  goat: string;
  eves: readonly Eve[];
};
