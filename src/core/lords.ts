export interface LordsState {
  /** 마지막으로 불러 본 날 */
  tried: Record<string, number>;
  /** 알아낸 것(1 = 좋아하는 미끼, 2 = 좋아하는 하늘) */
  known: Record<string, number>;
  /** 가장 큰 것(cm) */
  best: Record<string, number>;
  /** 끌어 올린 횟수 */
  wins: Record<string, number>;
  /** 지금 겨루는 자리 */
  at: string | null;
}
export const NEW_LORDS: LordsState = { tried: {}, known: {}, best: {}, wins: {}, at: null };
