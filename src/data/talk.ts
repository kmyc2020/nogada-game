/** 마을 사람의 말과 별명(M9-40d). 첫 화면에 필요 없어 콘텐츠 묶음이 아니라 창 묶음과 함께 받는다 */
import names from './nicknames.json';
import overheard from './overheard.json';
import talk from './talk.json';

export interface Voice {
  /** 별명을 달고 찾아가면 창에서 부르는 말 */
  call: string;
  /** [때, 말]. 때는 core/talk.ts의 WHEN을 빈칸으로 이은 것(모두 맞아야 한다) */
  lines: readonly (readonly [string, string])[];
}

export interface NicknameDef {
  id: string;
  emoji: string;
  name: string;
  /** 아직일 때 보이는 짧은 실마리 */
  hint: string;
  /** 무엇을 세는지(core/nicknames.ts) */
  of: string;
  min: number;
}

/** 이웃의 ID이거나 이름 없는 사람의 말투 */
export const VOICES = talk.voices as unknown as Record<string, Voice>;
/** 두 이웃이 나누는 말: '이웃+이웃'(또는 '*') → [때, 앞사람 말, 뒷사람 말, …] */
export const OVERHEARD: Record<string, string[][]> = overheard.pairs;
/** 마을마다 걸어 다니는 이름 없는 사람(maps.json walkers의 차례) → 말투 */
export const WALKERS: Record<string, string[]> = talk.walkers;
export const NICKNAMES: readonly NicknameDef[] = names.list;
export const nicknameById = (id: string | null): NicknameDef | null =>
  NICKNAMES.find((n) => n.id === id) ?? null;
