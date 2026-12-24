/** 시험에서 그 필드에 바로 서 보기. 걸어 들어가는 규칙은 field.test.ts가 본다 */
import type { FieldDef, GameData } from '../data';
import { fieldToday, openField, type FieldDay } from './field';
import type { GameState } from './state';

/** 그 필드 한가운데 서 있는 상태(초안이 아니라 새 상태를 돌려준다) */
export function standIn(state: GameState, data: GameData, field: FieldDef): GameState {
  const s = structuredClone(state);
  s.fields.out = {
    at: field.id,
    hp: 1,
    belt: [],
    bombs: 0,
    pack: { foods: [], bombs: 0 },
    bag: {},
    used: {},
    met: [],
    fights: 0,
    minutes: 0,
    won: null,
    rare: false,
    load: [],
    haul: [],
    wear: {},
    abyss: null,
  };
  openField(s, state, data, field);
  return s;
}

/** 그날 그 산길의 필드마다 나는 것 */
export const daysOf = (state: GameState, data: GameData, siteId: string): FieldDay[] =>
  data.fieldsBySite[siteId]!.map((f) => fieldToday(standIn(state, data, f), f.id)!);
