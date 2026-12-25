/** 모래 고장(M9-60c). 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창·판 묶음과 함께 받는다 */
import sand from './sand.json';
import type { Condition, Look } from './schema';

type Pair = [number, number];
export interface SandConfig {
  region: string;
  unlock: Condition;
  /** 하루 첫걸음에 드는 시간. 그날 다시 가는 것은 그냥 간다 */
  hours: number;
  /** 하루에 한 번 우물에서 긷는 물 */
  well: number;
  /** 하루 첫 별자리에 받는 물 */
  star: number;
  /** 하루 첫 낙타 달리기에서 물병을 적게·반쯤·거의 다 모았을 때 */
  run: [number, number, number];
  bottles: number;
  /** 도읍이 다 드러났을 때 오르는 평판 */
  fame: number;
  /** 하루에 하나만 바꿔 준다 */
  foods: { id: string; emoji: string; name: string; water: number }[];
  ruins: { id: string; name: string; found: string }[];
  /** 별자리: 별의 자리와 잇는 줄. n번째 별자리가 n+1번째 유적을 알려 준다 */
  stars: { name: string; at: Pair[]; lines: Pair[] }[];
  folks: { id: string; name: string; look: Look; day: string[]; night: string[] }[];
}
export const SAND = sand as unknown as SandConfig;
