/**
 * 맞수 (M9-82, design/WORK.md §1): 돈을 모으는 대신 그 일의 사람을 이겨서 연다.
 * 첫날부터 마을에 서 있고 몇 번이든 덤빌 수 있다. 이기면 며칠 뒤 더 센 판으로 돌아온다.
 * 이긴 판의 수는 기록(state.stats)이라 조건에 `{ record, min }`으로 쓴다.
 */
import { rivalData, rivalOf, type RivalDef } from '../data/rivals';
import { createRng } from './rng';
import type { GameState } from './state';

export interface RivalNow {
  def: RivalDef;
  /** 이긴 판의 수 */
  won: number;
  /** 지금 겨루면 몇째 판인지(다 이겼으면 마지막 판을 재미로) */
  round: number;
  /** 다 이겨서 이제 재미로만 겨룬다 */
  done: boolean;
  /** 지금 겨룰 수 있다. 이긴 뒤 며칠은 쉰다 */
  ready: boolean;
  /** 한 번도 겨뤄 본 적이 없다 */
  fresh: boolean;
  /** 오늘 저녁까지 벌칙을 하는 쪽 */
  forfeit: 'me' | 'him' | null;
}

const lostKey = (record: string) => `${record}.lost`;
/** 셋째 판에서 만든 것(1부터). 안 만들었으면 0 */
export const madeKey = (record: string) => `${record}.made`;
export const MADE_KINDS = 3;

export const rivalWins = (state: GameState, def: RivalDef): number => state.stats[def.record] ?? 0;

export function rivalNow(state: GameState, id: string): RivalNow | null {
  const def = rivalOf(id);
  if (!def) return null;
  const won = rivalWins(state, def);
  const last = state.folk.who[def.record];
  const lost = state.folk.who[lostKey(def.record)];
  const { day } = state.clock;
  const [min, max] = rivalData.rest;
  const rest = createRng(state.meta.seed, 'rival', id, won).int(min, max);
  const done = won >= def.rounds;
  return {
    def,
    won,
    round: Math.min(won + 1, def.rounds),
    done,
    ready: done || !last || day >= last.day + rest,
    fresh: won === 0 && !lost,
    forfeit: last?.day === day ? 'him' : lost?.day === day ? 'me' : null,
  };
}

/** 이 마을에 나와 있는 맞수(말을 나눈 적이 없어도 보인다) */
export const isRival = (id: string): boolean => rivalOf(id) !== undefined;

/** 이긴 것을 적는다(초안을 바꾼다) */
export function markWon(draft: GameState, now: RivalNow, made: number | null): void {
  const { record } = now.def;
  const { day } = draft.clock;
  draft.stats[record] = now.won + 1;
  if (made !== null) draft.stats[madeKey(record)] = made;
  draft.folk.who[record] = { step: now.won + 1, day, put: 0 };
  delete draft.folk.who[lostKey(record)];
}

/** 진 것을 적는다. 잃는 것은 없고 저녁까지 벌칙만 한다 */
export function markLost(draft: GameState, now: RivalNow): void {
  const key = lostKey(now.def.record);
  const past = draft.folk.who[key];
  draft.folk.who[key] = { step: (past?.step ?? 0) + 1, day: draft.clock.day, put: 0 };
}
