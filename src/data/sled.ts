import raw from './sled.json' with { type: 'json' };

/** 내려오는 동안 머리에 얹히는 것. 저장은 이 차례의 번호로 적으니 뒤에만 더한다 */
export const HATS = ['snow', 'nest', 'bucket', 'fish'] as const;
export type HatKind = (typeof HATS)[number];
/** 머리에 얹히는 것은 다섯까지 */
export const HATS_MAX = 5;
export const sledData = raw as unknown as {
  region: string;
  place: string;
  /** 강아지가 눈에서 파낸 것. 게임 날짜로 돌아간다 */
  finds: readonly string[];
  /** 썰매 터 앞 눈사람의 자리 */
  snowman: readonly [number, number];
};
