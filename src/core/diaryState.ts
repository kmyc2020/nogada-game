/** 그림일기와 큰 날씨가 남기는 것의 상태(M9-50a). 규칙은 core/diary·core/bigWeather(첫 화면 뒤에 받는다) */
export interface DiaryPage {
  day: number;
  hour: number;
  /** 그날의 날씨 ID와 있던 마을 */
  weather: string;
  region: string;
  /** 그때의 그것: 물고기·동무·이웃…의 ID */
  what?: string | undefined;
  /** 입은 옷: [머리, 몸, 발]의 옷 ID */
  wear: (string | null)[];
  robe?: true | undefined;
  /** 데리고 있던 펫(셋까지) */
  pets: { kind: string; form: number; coat: string | null }[];
}
export interface DiaryState {
  /** 장 ID → 그 순간. 이 기능이 생기기 전에 해낸 일은 적히지 않고, 기록에서 날짜 없이 보인다 */
  pages: Record<string, DiaryPage>;
  /** 큰 날씨: 함께 준비한 일의 ID → 준비한 날 */
  ready: Record<string, number>;
}
export const NEW_DIARY: DiaryState = { pages: {}, ready: {} };
