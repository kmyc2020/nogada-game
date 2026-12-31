import raw from './river.json' with { type: 'json' };

export type RiverRoom = 0 | 1 | 2;
/** 곰의 낚싯줄 끝에 물고기 대신 걸려 있는 것 */
export type RiverJunk = 'boot' | 'tofu' | 'hat';
export const riverData = raw as unknown as {
  region: string;
  place: string;
  rooms: number;
  /** 곰이 그날 낚은 것. 게임 날짜로 돌아간다 */
  fish: readonly string[];
  junk: readonly RiverJunk[];
  /** 곰이 마을에서 앉아 있는 자리 */
  seat: readonly [number, number];
};
export const RIVER_ROOMS: readonly RiverRoom[] = [0, 1, 2];
