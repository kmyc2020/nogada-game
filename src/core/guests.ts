/**
 * 까다로운 손님(M9-30a, IDEAS 2가): 내 가게를 직접 볼 때 하루 세 사람. 값을 한 번만 물으므로 말투와 버릇에서
 * 마음을 읽어 불러야 한다. 마음은 넷(시큰둥·관심·탐냄·꼭 사야 함)이고, 딱 맞게 부른 것이 쌓이면 단골이 된다.
 * 마음마다의 말과 몸짓은 화면 글(ui/guestText.ts)에 있다.
 */
import type { FussyGuest, GameData } from '../data';
import { deriveRng } from './rng';
import type { GameState } from './state';

export interface GuestNote {
  met: number;
  /** 마음을 딱 맞게 부른 횟수 */
  hits: number;
  /** 마음이 드러난 것(마음 번호, 작은 것부터) */
  seen: number[];
}
export interface GuestState {
  /** 까다로운 손님을 마지막으로 맞은 날 */
  day: number;
  /** 그날 이미 다녀간 사람 */
  met: string[];
  notes: Record<string, GuestNote>;
}
export const NEW_GUESTS: GuestState = { day: 0, met: [], notes: {} };

export interface GuestVisit {
  id: string;
  mood: number;
  /** 사려는 개수 */
  want: number;
  /** 같은 마음의 말 둘 가운데 하나 */
  line: number;
}
/** 한 판에서 까다로운 손님과 있었던 일. mood는 드러났을 때만 */
export interface GuestMeeting {
  id: string;
  mood: number | null;
  hit: boolean;
}

export const isRegular = (state: Pick<GameState, 'guests'>, data: GameData, id: string): boolean =>
  (state.guests.notes[id]?.hits ?? 0) >= data.jobs.haggle.params.fussy.regularAt;
export const regulars = (state: Pick<GameState, 'guests'>, data: GameData): FussyGuest[] =>
  data.jobs.haggle.params.fussy.guests.filter((g) => isRegular(state, data, g.id));
/** 버릇을 알아냈는지: 단골이거나 몇 번 만났으면 안다 */
export const knowsHabit = (state: Pick<GameState, 'guests'>, data: GameData, id: string): boolean =>
  isRegular(state, data, id) ||
  (state.guests.notes[id]?.met ?? 0) >= data.jobs.haggle.params.fussy.habitAt;

/** 가게를 찾아올 수 있는 사람: 처음에는 몇, 단골이 생기면 소문을 듣고 한 사람씩 는다 */
export function guestPool(state: Pick<GameState, 'guests'>, data: GameData): FussyGuest[] {
  const { fussy } = data.jobs.haggle.params;
  return fussy.guests.slice(0, fussy.pool + regulars(state, data).length);
}

/** 그날 찾아올 세 사람 가운데 아직 안 온 사람. 판을 일찍 접으면 남은 사람은 다음 판에 온다 */
export function todaysGuests(state: GameState, data: GameData, day: number): GuestVisit[] {
  const met = state.guests.day === day ? state.guests.met : [];
  const { fussy } = data.jobs.haggle.params;
  const rng = deriveRng(state.meta.seed, 'guests', day, 0);
  const pool = [...guestPool(state, data)];
  const out: GuestVisit[] = [];
  while (out.length < fussy.perDay && pool.length > 0) {
    const [g] = pool.splice(rng.int(0, pool.length - 1), 1);
    out.push({
      id: g!.id,
      mood: Math.max(0, rng.weightedIndex(fussy.moods.map((m) => m.weight))),
      want: rng.int(fussy.qty[0], fussy.qty[1]),
      line: rng.int(0, 1),
    });
  }
  return out.filter((v) => !met.includes(v.id)).slice(0, Math.max(0, fussy.perDay - met.length));
}

/** 만난 일을 수첩에 적는다(초안을 고친다) */
export function noteGuests(draft: GameState, day: number, met: readonly GuestMeeting[]): void {
  if (draft.guests.day !== day) draft.guests.met = [];
  draft.guests.day = day;
  for (const m of met) {
    draft.guests.met.push(m.id);
    const note = (draft.guests.notes[m.id] ??= { met: 0, hits: 0, seen: [] });
    note.met += 1;
    if (m.hit) note.hits += 1;
    if (m.mood !== null && !note.seen.includes(m.mood))
      note.seen = [...note.seen, m.mood].sort((a, b) => a - b);
  }
}
/** 단골이 늘린 가게 손님(배율) */
export const regularCrowd = (state: Pick<GameState, 'guests'>, data: GameData): number =>
  1 + regulars(state, data).length * data.jobs.haggle.params.fussy.crowd;
