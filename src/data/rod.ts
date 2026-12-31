import raw from './rod.json' with { type: 'json' };

/** 막둥이가 낚을 수 있는 것. 저장은 이 차례의 번호로 적으니 뒤에만 더한다 */
export const CATCHES = [
  'laundry',
  'persimmon',
  'chicken',
  'fan',
  'hat',
  'nest',
  'chime',
  'kite',
  'key',
  'lid',
  'sash',
  'boar',
  'candy',
] as const;
export type CatchId = (typeof CATCHES)[number];
/** 장면 넷: 지붕·소굴·멧돼지·물가 */
export type RodPart = 1 | 2 | 3 | 4;
export const rodData = raw as unknown as {
  region: string;
  place: string;
  /** 이 이웃을 만날 만큼 나루에 익으면 열린다 */
  neighbor: string;
  /** 막둥이가 물에서 건져 준 것. 게임 날짜로 돌아간다 */
  finds: readonly string[];
  /** 낚은 것을 걸어 두는 배의 자리 */
  boat: readonly [number, number];
  /** 빗자루 든 사람의 자리 */
  sweeper: readonly [number, number];
};
