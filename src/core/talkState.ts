/** 마을 사람과 나눈 말과 별명의 상태(M9-40d). 규칙은 core/talk·core/nicknames(창 묶음과 함께 받는다) */
export interface TalkState {
  /** 달고 있는 별명 */
  name: string | null;
  /** 얻은 별명(얻은 차례대로) */
  got: string[];
  /** 들은 말(짧은 표) → 들은 날. 며칠 지나면 지운다 */
  said: Record<string, number>;
}
export const NEW_TALK: TalkState = { name: null, got: [], said: {} };
