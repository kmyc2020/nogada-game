/** 달래가 사라지는 아침(M9-65): 누가 어디에 서 있고 무엇이 어디에 있나. 지시서는 docs/design/jobs/gone.md */
import type { RegionMap } from '../../data';
import type { Look } from '../../data/schema';
import type { Point } from '../../world/walk';
import { DOL } from '../folk/wall/people';

const INN = 'place.inn';

/** 주막만 없는 물빛나루. 그 자리도 걸어 들어간다 */
export const withoutInn = (region: RegionMap): RegionMap => ({
  ...region,
  places: region.places.filter((p) => p.id !== INN),
});

/** 주막이 있던 자리(풀이 난 빈터) */
export const LOT = { x: 104, y: 786, w: 134, h: 86 } as const;
/** 내가 누워 있던 자리 */
export const BED: Point = { x: 172, y: 832 };
/** 강아지가 파는 구석 */
export const DIG: Point = { x: 218, y: 856 };
/** 뒷산의 눈 내리는 자리와 거기로 가는 샛길 */
export const SNOW: Point = { x: 725, y: 84 };
export const TRAIL: Point = { x: 725, y: 160 };

export interface Person extends Point {
  id: 'tofu' | 'regular' | 'neoksal' | 'noeul' | 'dol';
  look: Look;
}
/** 빈터에서 샛길까지 가는 길가에 선다. 지나가며 모두 만난다 */
export const PEOPLE: readonly Person[] = [
  { id: 'tofu', x: 268, y: 776, look: { shirt: '#c9b07a', hat: 'scarf' } },
  { id: 'neoksal', x: 286, y: 874, look: { shirt: '#8a3f7a', hat: 'gat' } },
  { id: 'regular', x: 424, y: 778, look: { shirt: '#5f7d8c', hat: 'none', beard: true } },
  { id: 'noeul', x: 500, y: 590, look: { shirt: '#d9803a', hat: 'straw', beard: true } },
  { id: 'dol', x: 672, y: 254, look: DOL },
];
/** 한 사람이 이어 하는 말의 수 */
export const LINES: Record<Person['id'], number> = {
  tofu: 1,
  regular: 1,
  neoksal: 2,
  noeul: 2,
  dol: 2,
};
/** 봇짐을 펼치면 나오는 네 장 */
export const PAGES = ['lunch', 'ledger', 'folk', 'diary'] as const;
export type Page = (typeof PAGES)[number];
