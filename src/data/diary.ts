/** 그림일기 서른 장(M9-50a)의 글. 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 뒤에 받는 묶음에 든다 */
import list from './diary.json';

export interface DiaryDef {
  /** 언제 채워지는지는 core/diary.ts, 그림은 world/diaryArt.ts */
  id: string;
  emoji: string;
  title: string;
  /** `{x}`는 그때의 그것(물고기·동무·이웃…)의 이름 */
  text: string;
  /** 아직 빈 장에 적힌 실마리 */
  hint: string;
}
export const DIARY: readonly DiaryDef[] = list;
