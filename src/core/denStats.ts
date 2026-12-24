/** 끝없는 굴에서만 얻는 싸움 힘(M9-03, IDEAS 20가). 값은 abyss.json `boons`, 쓰임은 duel.ts */
export const DEN_STATS = [
  /** 모아치기·가벼운 치기·돌의 피해, 힘 모으는 시간, 걷는 빠르기 */
  'heavy',
  'light',
  'stone',
  'charge',
  'pace',
  /** 치는 때마다 차는 체력(전체의 비율) */
  'leech',
  /** 멀쩡한 적 · 거의 쓰러진 적 · 내가 위태로울 때 · 아직 안 다쳤을 때 더 센 비율 */
  'opener',
  'finish',
  'fury',
  'calm',
  // 짝 힘
  'burst',
  'twin',
  'mist',
  'well',
  'volley',
  'turtle',
  'buddy',
  'blaze',
] as const;
export type DenStat = (typeof DEN_STATS)[number];
