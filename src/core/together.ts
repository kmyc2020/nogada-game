/**
 * 달래와 함께하는 저녁의 일(M9-76, design/START.md §4): 불 지피기 → 소금 붓기 → 의자 고치기 → 씨름꾼 쫓아내기 → (숲의 주인을 이기면) 엄니 거는 날
 * → (강아지가 자란 이튿날 낮, 마당에서) 빨래 줄다리기 → 간판 다는 날 → (비가 오면) 비 새는 밤.
 * 첫 부탁(고기 네 마리)을 들어준 뒤로 하루에 하나씩. 져도 잃는 것이 없고, 그날 저녁에 몇 번이고 다시 한다.
 */
import type { GameData } from '../data';
import { togetherData, type Eve, type EveId } from '../data/together';
import type { FavorDef } from '../data/schema';
import { favorCounts, neighborRecord } from './neighbors';
import type { GameState } from './state';
import { earn, type SettleStep } from './time';
import { weatherOn } from './world';

export interface TogetherState {
  /** 마친 일 → 그날 */
  done: Record<string, number>;
  /** 저녁 국을 마지막으로 먹은 날, 아침 도시락을 마지막으로 먹은 날 */
  soup: number;
  box: number;
  /** 처음 업혀 내려온 날(0 = 아직) */
  carried: number;
  /** 강아지가 처음 자란 날(0 = 아직) */
  grown: number;
  /** 간판에 적은 국 이름. 1부터, 0은 아직 */
  sign: number;
}
export const NEW_TOGETHER: TogetherState = {
  done: {},
  soup: 0,
  box: 0,
  carried: 0,
  grown: 0,
  sign: 0,
};

/** 허리춤에 든 달래의 도시락. 창고의 물건이 아니다 */
export const BOX = 'box';

export const isEveDone = (state: GameState, id: EveId): boolean =>
  state.together.done[id] !== undefined;

/** 그 일에 쓸 것을 건네는 부탁으로 본다(섞어 내고, 오래된 것부터) */
export const eveFavor = (eve: Eve): FavorDef => ({
  ask: '',
  thanks: '',
  needs: eve.needs ? [{ items: [...eve.needs.items], qty: eve.needs.qty }] : [],
});

export interface NextEve {
  eve: Eve;
  /** now = 지금 시작 / evening = 저녁에 / tomorrow = 오늘 일은 끝났다, 다음 저녁에 */
  when: 'now' | 'evening' | 'tomorrow';
  /** 쓸 것을 가진 수. needs가 없으면 0 */
  have: number;
  ready: boolean;
}

/** 저녁의 일만. 마당의 빨래는 차례에도 하루 하나에도 들지 않는다 */
const evenings = togetherData.eves.filter((e) => !e.morning);
const lastEvening = ({ together }: GameState): number =>
  Math.max(0, ...evenings.map((e) => together.done[e.id] ?? 0));

export type Wait = 'boar' | 'pup' | 'laundry' | 'rain';
/** 다음 저녁의 일이 기다리는 것 */
function waitOf(state: GameState, data: GameData, eve: Eve): Wait | null {
  const { clock, together } = state;
  if (eve.after && !state.fields.doors[eve.after]) return 'boar';
  if (eve.then && !isEveDone(state, eve.then)) return together.grown ? 'laundry' : 'pup';
  // 오늘 저녁 일을 마쳤으면 내일 날씨는 모른다
  const last = lastEvening(state);
  if (eve.rain && clock.day < last + eve.rain)
    return clock.day > last && weatherOn(data, state.meta, clock.day).wet ? null : 'rain';
  return null;
}

/** 다음 저녁의 일. 아직 첫 부탁을 안 들어줬거나, 기다리는 것이 있거나, 다 했으면 null */
export function nextEve(state: GameState, data: GameData): NextEve | null {
  const { neighbor, region, fromDay, hour } = togetherData;
  if (state.player.regionId !== region || neighborRecord(state, neighbor).step < 1) return null;
  const eve = evenings.find((e) => !isEveDone(state, e.id));
  if (!eve || waitOf(state, data, eve)) return null;
  const { clock } = state;
  const last = lastEvening(state);
  const have = eve.needs ? favorCounts(state, data, eveFavor(eve))[0]! : 0;
  const when =
    clock.day < fromDay || last >= clock.day ? 'tomorrow' : clock.hour < hour ? 'evening' : 'now';
  return { eve, when, have, ready: when === 'now' && have >= (eve.needs?.qty ?? 0) };
}

/** 다음 저녁의 일이 무엇을 기다리는지. 기다리는 것이 없으면 null */
export function eveWait(state: GameState, data: GameData): Wait | null {
  const eve = evenings.find((e) => !isEveDone(state, e.id));
  return eve && isClose(state) ? waitOf(state, data, eve) : null;
}

/** 염소가 마당의 빨래를 물고 있다: 말을 놓은 뒤, 강아지가 자란 이튿날부터 저녁 전까지 */
export const yardNow = (state: GameState): boolean =>
  isClose(state) &&
  !isEveDone(state, 'laundry') &&
  state.together.grown > 0 &&
  state.together.grown < state.clock.day &&
  state.clock.hour < togetherData.hour &&
  state.player.regionId === togetherData.region &&
  !state.fields.out &&
  !state.jobs.active;

/** 간판을 단 이튿날부터 밤마다, 낮에 남긴 돈의 한 몫 */
export const innStep: SettleStep = {
  order: 1,
  name: '주막 몫',
  run(draft, { day, report }) {
    if ((draft.together.done.sign ?? day) >= day) return;
    const share = Math.floor((draft.today.earned - draft.today.spent) * togetherData.share);
    if (share <= 0) return;
    earn(draft, share);
    report.inn = share;
  },
};

/** 지금 주막에서 바로 시작할 수 있는 저녁의 일 */
export function eveNow(state: GameState, data: GameData): EveId | null {
  if (state.fields.out || state.jobs.active) return null;
  const next = nextEve(state, data);
  return next?.ready ? next.eve.id : null;
}

/** 저녁마다 솥에 국이 있다. 불을 지핀 뒤로 하루 한 그릇 */
export const soupReady = (state: GameState): boolean =>
  isEveDone(state, 'fire') &&
  !state.fields.out &&
  state.player.regionId === togetherData.region &&
  state.clock.hour >= togetherData.hour &&
  state.together.soup < state.clock.day;

/** 오늘 아침에 받은 도시락이 아직 있다. 소금을 부은 이튿날부터 */
export const hasBox = ({ together, clock }: GameState): boolean =>
  (together.done.salt ?? clock.day) < clock.day && together.box < clock.day;

/** 이 마을에서 나섰다 쓰러지면 달래가 업으러 온다 */
export const isFetched = (state: GameState): boolean =>
  state.player.regionId === togetherData.region;

/** 쓰러지면 그날 저녁에 깬다. 그때까지 흐를 시간(분) */
export const minutesToEvening = ({ clock }: GameState): number =>
  Math.max(0, togetherData.hour * 60 - (clock.hour * 60 + clock.minute));

/** 국을 먹는다: 다친 펫이 말끔히 낫는다(쓰러진 펫은 약이 있어야 한다). 나은 수 */
export function soothe(draft: GameState): number {
  const hurt = draft.pets.owned.filter((p) => p.hp > 0 && p.hp < 1);
  for (const p of hurt) p.hp = 1;
  return hurt.length;
}

/** 달래와 말을 놓았다 */
export const isClose = (state: GameState): boolean => isEveDone(state, 'brawl');

/** 저녁 일이 주막 밖에 남긴 것. 아직 없으면 null. 손님은 저녁에만 앉아 있다 */
export interface InnMarks {
  chairs: boolean;
  guests: number;
  hole: boolean;
  tusk: boolean;
  /** 강아지 그릇 */
  bowl: boolean;
  /** 간판에 적은 국 이름(0 = 간판 없음) */
  sign: number;
  /** 지금 염소가 빨래를 먹고 있다 */
  goat: boolean;
}
export function innMarks(state: GameState): InnMarks | null {
  if (!isEveDone(state, 'fire')) return null;
  const chairs = isEveDone(state, 'chair');
  const evening = state.clock.hour >= togetherData.hour;
  const tusk = isEveDone(state, 'tusk');
  return {
    chairs,
    guests: !evening ? 0 : tusk ? 6 : chairs ? 4 : 2,
    hole: isEveDone(state, 'brawl'),
    tusk,
    bowl: state.together.grown > 0,
    sign: state.together.sign,
    goat: yardNow(state),
  };
}
