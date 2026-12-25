/**
 * 큰 장날(M8-04, FUN §5.5): 철의 마지막 날 무대에서 그 철의 겨루기를 한다. 겨루기의 규칙은 fairPlay.ts.
 * 이긴 상과 산 꾸미개, 큰 사냥의 기념물은 집 방에 놓는다(집 꾸미기).
 */
import frostPiece from '../data/frostPiece.json';
import sandPieces from '../data/sandPieces.json';
import type { ContestDef, FairMaster, FairPrep, GameData } from '../data';
import { dayInSeason, daysUntilNextSeason, seasonOf } from './calendar';
import { todaysMeal } from './cooking';
import type { RejectReason } from './events';
import { fameTier } from './fame';
import { selfLevel } from './growth';
import { judged } from './court';
import { villageChanges } from './hunts';
import { companions, petGrade, petsOf } from './pets';
import type { GameState } from './state';
import { canSpendHours } from './time';

/** 예전 방의 자리: 벽 넷, 바닥 다섯 */
export const ROOM_SPOTS = 9;

export interface FairState {
  /** 마지막으로 나간 장날 */
  day: number;
  /** 그날 나간 횟수 */
  tries: number;
  /** 하고 있는 겨루기(겨루기나 명인의 ID) */
  at: string | null;
  /** 그날 이긴 상대 */
  won: string[];
  /** 겨루기·명인마다 이긴 횟수 */
  wins: Record<string, number>;
  /** 돈으로 산 꾸미개 */
  own: string[];
  /** 예전에 방의 아홉 자리에 놓았던 것. 이제는 `home.put`을 쓴다(M9-40b) */
  room: (string | null)[];
}
export const NEW_FAIR: FairState = {
  day: 0,
  tries: 0,
  at: null,
  won: [],
  wins: {},
  own: [],
  room: Array.from({ length: ROOM_SPOTS }, () => null),
};

export const isFairDay = (data: GameData, day: number): boolean =>
  dayInSeason(data, day) === data.game.calendar.seasonLength;

/** 다음 장날까지 남은 날(오늘이면 0) */
export const daysToFair = (data: GameData, day: number): number =>
  daysUntilNextSeason(data, day) - 1;

/** 이 철의 겨루기 */
export const contestOn = (data: GameData, day: number): ContestDef =>
  data.fair.contests.find((c) => c.season === seasonOf(data, day).id)!;

/** 오늘의 기록. 지난 장날의 것이면 빈 것 */
export const fairToday = (state: GameState): Pick<FairState, 'tries' | 'at' | 'won'> =>
  state.fair.day === state.clock.day ? state.fair : { tries: 0, at: null, won: [] };

/** 그 분야의 이름이 알려질수록 센 맞수가 나온다: 이웃 → 넉살 → 고장 으뜸 */
export const fairLevel = (state: GameState, data: GameData, contest: ContestDef): number =>
  Math.min(2, fameTier(state, data, contest.field));

export function isPrepared(state: GameState, data: GameData, prep: FairPrep): boolean {
  switch (prep.kind) {
    case 'tool':
      return (data.toolById[state.tools.equipped[prep.slot] ?? '']?.tier ?? 0) >= prep.tier;
    case 'items':
      return (
        state.inventory
          .filter(
            (l) =>
              l.quality >= prep.quality &&
              prep.categories.includes(data.itemById[l.itemId]?.category ?? ''),
          )
          .reduce((n, l) => n + l.qty, 0) >= prep.qty
      );
    case 'meal':
      return todaysMeal(state) !== null;
    case 'pets':
      return companions(state, data).length >= prep.count;
    case 'level':
      return selfLevel(state, data) >= prep.min;
  }
}

/** 갖춘 준비의 수 0~3 */
export const fairEdge = (state: GameState, data: GameData, contest: ContestDef): number =>
  contest.prep.filter((p) => isPrepared(state, data, p)).length;

export const hasMythicPet = (state: GameState, data: GameData): boolean =>
  petsOf(state, data).some((p) => petGrade(p.def) === 'mythic');

/** 온 고장의 으뜸은 나머지 명인을 모두 이겨야 나선다 */
export const isMasterOpen = (state: GameState, data: GameData, m: FairMaster): boolean =>
  hasMythicPet(state, data) &&
  (m.kind !== null || data.fair.masters.every((x) => x.kind === null || state.fair.wins[x.id]));

/** 상대 ID가 가리키는 겨루기. 명인은 제 종목으로, 으뜸은 그 철의 종목으로 겨룬다 */
export function matchOf(data: GameData, day: number, who: string) {
  const now = contestOn(data, day);
  if (who === now.id) return { contest: now, master: null };
  const master = data.fair.masters.find((m) => m.id === who);
  if (!master) return null;
  const contest = data.fair.contests.find((c) => c.kind === master.kind) ?? now;
  return { contest, master };
}

export function fairBlock(state: GameState, data: GameData, who: string): RejectReason | null {
  const { day } = state.clock;
  if (state.player.regionId !== data.fair.region || !isFairDay(data, day)) return 'nothing-here';
  const match = matchOf(data, day, who);
  if (!match || (match.master && !isMasterOpen(state, data, match.master))) return 'locked';
  if (state.jobs.active) return 'job-in-progress';
  if (fairToday(state).won.includes(who)) return 'already-done';
  return canSpendHours(state, data, data.fair.hours) ? null : 'not-enough-time';
}

// ── 집 꾸미기 ──────────────────────────────────────────────

export interface RoomPiece {
  id: string;
  emoji: string;
  name: string;
  owned: boolean;
  /** 돈으로 살 수 있으면 그 값 */
  price: number | null;
}

/** 놓을 수 있는 것과 앞으로 얻을 것 */
export function roomPieces(state: GameState, data: GameData): RoomPiece[] {
  const { contests, masters, decor } = data.fair;
  return [
    ...[...contests, ...masters].map(({ id, prize }) => ({
      ...prize,
      owned: !!state.fair.wins[id],
      price: null,
    })),
    ...data.inn.rivals.flatMap((r) =>
      r.prize ? { ...r.prize, owned: !!state.inn.wins[r.id], price: null } : [],
    ),
    ...data.cards.rivals.flatMap((r) =>
      r.piece ? { ...r.piece, owned: !!state.cards.wins[r.id], price: null } : [],
    ),
    ...data.feud.war.seasons.map(({ season, prize }) => ({
      ...prize,
      owned: !!state.feud.won[season],
      price: null,
    })),
    ...data.watch.levels.map(({ prize }, i) => ({
      ...prize,
      owned: state.watch.wins > i,
      price: null,
    })),
    ...data.night.rivals.map(({ prize }, i) => ({
      ...prize,
      owned: state.night.wins > i,
      price: null,
    })),
    ...data.notes.prizes.map(({ after, ...prize }) => ({
      ...prize,
      owned: state.note.found.length >= after,
      price: null,
    })),
    ...data.fete.list.map(({ id, prize }) => ({
      ...prize,
      owned: state.fete.went[id] !== undefined,
      price: null,
    })),
    ...data.ways.list.map(({ id, prize }) => ({
      ...prize,
      owned: state.ways.went[id] !== undefined,
      price: null,
    })),
    ...data.cases.list.map(({ id, prize }) => ({
      ...prize,
      owned: !!state.cases.done[id],
      price: null,
    })),
    ...data.court.prizes.map(({ after, ...piece }) => ({
      ...piece,
      owned: judged(state) >= after,
      price: null,
    })),
    {
      id: data.fete.guestbook.id,
      emoji: data.fete.guestbook.emoji,
      name: data.fete.guestbook.name,
      owned: state.feast.came.length >= data.fete.guestbook.after,
      price: null,
    },
    ...data.fete.isles.map(({ isle, ...piece }) => ({
      ...piece,
      owned: isle ? state.sail.found.includes(isle) : state.sail.found.length >= 10,
      price: null,
    })),
    {
      id: data.fete.palace.id,
      emoji: data.fete.palace.emoji,
      name: data.fete.palace.name,
      owned: state.palace.lit >= data.fete.palace.after,
      price: null,
    },
    ...sandPieces.map(({ water, ...piece }) => ({
      ...piece,
      owned: water > 0 ? state.sand.got.includes(piece.id) : state.sand.dug >= 5,
      price: null,
    })),
    {
      id: frostPiece.id,
      emoji: frostPiece.emoji,
      name: frostPiece.name,
      owned: state.frost.logs >= frostPiece.logs,
      price: null,
    },
    ...villageChanges(state, data).map((c) => ({
      id: `trophy.${c.door}`,
      ...c.trophy,
      owned: true,
      price: null,
    })),
    ...decor.map((d) => ({ ...d, owned: state.fair.own.includes(d.id) })),
  ];
}
