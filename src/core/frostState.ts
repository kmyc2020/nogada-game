/** 북쪽 얼음 고장의 상태(M9-60d). 규칙은 core/frost(뒤에서 받는다) */
export interface FrostState {
  /** 마지막으로 장작을 넣은 날. 아직이면 0 */
  day: number;
  /** 큰 화롯불에 넣은 장작. 이것만으로 마을이 얼마나 따뜻한지 정해진다 */
  logs: number;
  /** 낚아 본 물고기 → 가장 컸던 크기(cm). 물고기는 도로 놓아준다 */
  fish: Record<string, number>;
  /** 썰매 한 번에 가장 많이 받은 눈꽃 */
  sled: number;
  /** 오로라에 맞춘 가장 긴 가락 */
  song: number;
}
export const NEW_FROST: FrostState = { day: 0, logs: 0, fish: {}, sled: 0, song: 0 };

/** 거기서 막 한 일. 한 가지씩 바로 알린다 */
export interface FrostNews {
  /** 화롯불에 장작을 넣었다(하루에 하나) */
  log?: boolean;
  fish?: Record<string, number>;
  sled?: number;
  song?: number;
}
