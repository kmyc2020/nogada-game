/**
 * 그림일기(M9-50a, IDEAS 35가): 처음 해낸 일 서른 가지가 그 순간의 그림 한 장으로 남는다.
 * 해냈는지는 늘 이미 있는 기록에서 센다. 방금 처음 해냈을 때만 그날의 모습(날·날씨·옷·펫)을 적는다.
 * 그래서 오래 한 저장도 이미 해낸 일은 날짜 없이 저절로 담긴다.
 */
import type { GameData } from '../data';
import { wearsRobe } from './abyss';
import type { DiaryPage } from './diaryState';
import { heartsOf } from './neighbors';
import { companions, petForm } from './pets';
import { rarityOf } from './rarity';
import type { GameState } from './state';
import { weatherOn } from './world';

/** 처음 것의 ID. 딱히 무엇이랄 것이 없으면 빈 글, 아직이면 null */
type Got = string | null;

const yes = (done: boolean): Got => (done ? '' : null);
/** 기록에 처음 적힌 것(적힌 차례가 곧 한 차례다) */
const key = (o: Record<string, number>, ok: (id: string) => boolean = () => true): Got => {
  for (const id in o) if (o[id]! > 0 && ok(id)) return id;
  return null;
};
const stat = (s: GameState, prefix: string, ok: (id: string) => boolean = () => true): Got => {
  const id = key(s.stats, (k) => k.startsWith(prefix) && ok(k.slice(prefix.length)));
  return id && id.slice(prefix.length);
};
const count = (s: GameState, id: string): Got => yes((s.stats[id] ?? 0) > 0);

const FIRSTS: Record<string, (s: GameState, data: GameData) => Got> = {
  catch: (s, data) => stat(s, 'caught.', (id) => data.itemById[id]?.category === 'fish'),
  big: (s, data) =>
    stat(s, 'caught.', (id) => data.itemById[id]?.category === 'fish' && !!rarityOf(data, id)),
  carry: (s) => count(s, 'rounds.job.carry'),
  haggle: (s) => count(s, 'rounds.job.haggle'),
  mine: (s) => stat(s, 'mined.'),
  harvest: (s) => stat(s, 'harvested.'),
  craft: (s) => stat(s, 'crafted.'),
  dish: (s) => Object.keys(s.kitchen.known)[0] ?? null,
  quest: (s) => count(s, 'quests.completed'),
  grade: (s, data) => (s.player.gradeId === data.game.start.gradeId ? null : s.player.gradeId),
  path: (s) => Object.keys(s.fields.days)[0] ?? null,
  boss: (s) => {
    for (const id in s.explore) if (s.explore[id]!.wins > 0) return id;
    return null;
  },
  pet: (s) => s.pets.owned[0]?.kind ?? stat(s, 'pets.sent.'),
  grown: (s, data) =>
    s.pets.owned.find((own) => {
      const def = data.petById[own.kind];
      return def && petForm(data, { own, def }) > 0;
    })?.kind ?? null,
  travel: (s, data) =>
    (s.stats['travel.trips'] ?? 0) > 0
      ? s.player.regionId === data.game.start.regionId
        ? (Object.keys(s.depots).find((id) => id !== data.game.start.regionId) ?? '')
        : s.player.regionId
      : null,
  shop: (s) => s.shop.spotId ?? count(s, 'shop.sold'),
  worker: (s) => s.workers.crew[0]?.who ?? count(s, 'workers.hired'),
  friend: (s, data) => data.neighbors.people.find((n) => heartsOf(s, data, n.id) >= 4)?.id ?? null,
  birthday: (s) => key(s.fete.greeted),
  fete: (s) => key(s.fete.went),
  fair: (s) => key(s.fair.wins),
  inn: (s) => key(s.inn.wins),
  lord: (s) => key(s.lords.wins),
  note: (s) => yes(s.note.found.length > 0),
  home: (s) => yes(s.home.wide > 0),
  exam: (s) => s.exams.passed[0] ?? null,
  watch: (s) => yes(s.watch.wins > 0),
  goblin: (s) => yes(s.night.wins > 0),
  abyss: (s) => yes(s.fields.abyss > 0),
  legend: (s, data) =>
    data.legends.legends.find((l) => (s.stats[`legends.${l.id}`] ?? 0) > 0)?.item ?? null,
};
export const DIARY_IDS: readonly string[] = Object.keys(FIRSTS);

/** 이미 해냈으면 처음 것의 ID(없으면 빈 글), 아직이면 null */
export const firstOf = (state: GameState, data: GameData, id: string): string | null =>
  FIRSTS[id]!(state, data);

/** 지금의 모습 */
export function snapshot(state: GameState, data: GameData, what: string): DiaryPage {
  const { worn } = state.outfit;
  return {
    day: state.clock.day,
    hour: state.clock.hour,
    weather: weatherOn(data, state.meta, state.clock.day).id,
    region: state.player.regionId,
    ...(what && { what }),
    wear: [worn.hat ?? null, worn.top ?? null, worn.feet ?? null],
    ...(wearsRobe(state) && { robe: true as const }),
    pets: companions(state, data)
      .slice(0, 3)
      .map((p) => ({ kind: p.own.kind, form: petForm(data, p), coat: p.own.coat ?? null })),
  };
}

/** 방금 처음 해낸 일들을 적는다. 그날의 일이라 자고 난 뒤에 알게 된 것도 하던 날로 적는다 */
export function keepDiary(before: GameState, after: GameState, data: GameData): GameState {
  let pages = after.diary.pages;
  for (const id of DIARY_IDS) {
    if (pages[id]) continue;
    const what = firstOf(after, data, id);
    if (what === null || firstOf(before, data, id) !== null) continue;
    pages = {
      ...pages,
      [id]: snapshot(before.clock.day < after.clock.day ? before : after, data, what),
    };
  }
  return pages === after.diary.pages ? after : { ...after, diary: { ...after.diary, pages } };
}

/** 그날 새로 생긴 장들 */
export const pagesOn = (state: GameState, day: number): string[] =>
  DIARY_IDS.filter((id) => state.diary.pages[id]?.day === day);
