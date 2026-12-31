import raw from './river.json' with { type: 'json' };

export type RiverRoom = 0 | 1 | 2;
/** 언 강 · 얼음 동굴 · 눈보라 능선 · 강 밑의 큰 빙어(방은 0 하나) */
export type IceSite = 'river' | 'cave' | 'ridge' | 'smelt';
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
  /** 얼음 동굴: 박쥐가 그날 주워 모은 것과 거꾸로 매달린 자리 */
  cave: { place: string; gifts: readonly string[]; perch: readonly [number, number] };
  /** 눈보라 능선: 눈거인의 몸에서 나온 것과 마을에 내려와 선 자리 */
  ridge: { place: string; gifts: readonly string[]; seat: readonly [number, number] };
  /** 큰 빙어가 그날 뱉는 것 */
  smelt: { gifts: readonly string[] };
};
export const RIVER_ROOMS: readonly RiverRoom[] = [0, 1, 2];
