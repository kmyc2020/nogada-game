/** 게임 상태 → 마을 그림에 필요한 것만(순수). 같은 값이면 화면이 다시 그려지지 않는다 */
import { nightNear } from '../core/watchNight';
import { ledgerFull } from '../core/ledger';
import { gradeColor, rarityOf } from '../core/rarity';
import { lordBeaten } from '../core/abyss';
import {
  comingSkies,
  isMarketDay,
  mapNow,
  moonOn,
  seasonOf,
  skyOn,
  skySteps,
} from '../core/calendar';
import { farmPlots, isFarmUnlocked, ripeDay } from '../core/farm';
import { isUnlocked, statValue } from '../core/progression';
import { STAT } from '../core/statIds';
import { companions, petsOf, petGrade, petLook, soarOf, type PetLook, isWith } from '../core/pets';
import { postAt, postCrew } from '../core/posts';
import type { CalledSky, GameState } from '../core/state';
import { firstSteps, isNewcomer, todos, type Todo } from '../core/todo';
import {
  happeningDef,
  happeningHere,
  happeningParts,
  happeningSpots,
  isHappeningDone,
  twistJob,
  twistZones,
} from '../core/happenings';
import {
  currentFavor,
  favorBlock,
  isFavorHeard,
  isNeighborDone,
  showable,
  untoldHeart,
} from '../core/neighbors';
import { whereabouts, type Whereabouts } from '../core/whereabouts';
import { hoursLeftOf } from '../core/time';
import { firstRoundRate } from '../core/variety';
import { backBlock, backedStage } from '../core/trade';
import { crewAt, personOf } from '../core/workers';
import { eventsOn, isJobClosedByWeather, rumorsOn, weatherOn } from '../core/world';
import type { Condition, FeteDef, GameData, Look, Place, SkyDef } from '../data';
import { projectActive, projectStage } from '../core/works';
import type { PlotLook } from './art';
import { affairHere, affairKeeps } from '../core/affairs';
import { bottleAt } from '../core/notes';
import { isNightOn } from '../core/night';
import { bigNews, bigNow, bigToHelp, isBigReady, type BigNow } from '../core/bigWeather';
import { caseHere } from '../core/cases';
import { eveNow, innMarks, yardNow } from '../core/together';
import { togetherData } from '../data/together';
import { FIRST_PAGE, folkCall, sillyStall, stallCalls, treeGrowth } from '../core/folk';
import { folkData } from '../data/folk';
import { madeKey, rivalNow } from '../core/rivals';
import { rivalData } from '../data/rivals';
import type { BodyId } from '../core/body';
import { evoShown } from '../core/evolve';
import { bodyToday } from '../core/mealBody';
import { isNeighborMet } from '../core/neighbors';
import { riverData } from '../data/river';
import { batFriend, bearFriend, giantFriend, riverJunk, smeltFriend } from '../core/river';
import { sledData } from '../data/sled';
import { snowman } from '../core/sled';
import { rodData } from '../data/rod';
import { dockLook } from '../core/rod';
import type { FolkView } from './folk';
import { courtCalls, courtView, type CourtView } from '../core/court';
import { feteOn, isBirthday } from '../core/fete';
import {
  NOTE_GOAL,
  AFFAIR_GOAL,
  BIG_GOAL,
  CASE_GOAL,
  FOLK_GOAL,
  HAPPENING_GOAL,
  patchSpot,
  type HappeningView,
} from './happening';
import { daysToFair } from '../core/fair';
import { eggsOf } from '../core/eggs';
import { isRainbowUp, villageChanges, type VillageChange } from '../core/hunts';
import type { WorkLook } from './works';

export interface PlaceState {
  /** 아직 못 쓰는 곳(들어가면 언제 열리는지 알려 준다) */
  locked: boolean;
  /** 건물 위 풍선 그림 */
  mark: string | null;
  /** 밑천을 댄 단계(M9-30f) */
  backed: number;
}

export interface BigView {
  kind: string;
  phase: BigNow['phase'];
  ready: boolean;
}

export interface WorldView {
  regionId: string;
  /** 마을 밖에 나가 있으면 지금 있는 필드 */
  outAt: string | null;
  /** 걷는 빠르기 배율(M8-07b 날램) */
  walkMul: number;
  /** 오늘 먹은 것으로 바뀐 몸(M9-107) */
  body: BodyId | null;
  /** 진화한 모습(M9-89) */
  silver: boolean;
  day: number;
  hour: number;
  seasonId: string;
  weatherId: string;
  /** 보름·그믐과 오늘 온 하늘의 날(M8-07c) */
  moon: 'full' | 'new' | null;
  /** 해 먹는 어둠을 이겨 해와 달이 함께 뜨는 하늘(M8-11a) */
  twin: boolean;
  skies: SkyDef['look'][];
  /** 용이 부른 하늘(M8-06e). 지도가 본다 */
  called: CalledSky | null;
  /** 지은 하늘 나루의 단계 수(M8-11b). 지도가 본다 */
  steps: number;
  /** 비 갠 이튿날(M8-07f) */
  rainbow: boolean;
  marketDay: boolean;
  /** 처음 며칠 동안 다음에 갈 곳(길잡이 화살표) */
  guide: string | null;
  places: Record<string, PlaceState>;
  plots: { total: number; crops: PlotLook[] };
  /** 일터 ID → 일하는 사람 수 */
  crews: Record<string, Look[]>;
  shop: { spotId: string; goods: string[]; clerk: boolean } | null;
  /** 설비·마을 사업이 보일 모습 */
  works: Record<string, WorkLook>;
  /** 최종 보스를 이겨 이 마을에 남은 것(M8-06b) */
  changes: VillageChange[];
  /** 전설 장부를 다 채워 선 비석(M8-06e) */
  stele: boolean;
  /** 장날 무대에 걸린 등의 수. 장날이면 모두 켜진다(M8-04) */
  fair: number;
  /** 오늘의 명절(M9-40c). 이 마을에서 열릴 때만 */
  fete: FeteDef['kind'] | null;
  /** 큰 날씨의 며칠과, 마을이 함께 준비했는지(M9-50a) */
  big: BigView | null;
  /** 일손을 찾는 사람 */
  bigHelp: HappeningView | null;
  /** 마을이 고른 것과 원님이 정한 것(M9-40h) */
  court: CourtView | null;
  /** 그믐까지 남은 날(M9-20c). 멀었으면 null */
  night: number | null;
  /** 붙은 명장 시험의 수 */
  passed: number;
  /** 부뚜막 곁에서 품고 있는 알들의 빛깔(M8-06c) */
  eggs: string[];
  /** 뒤를 따라오는 동료들(M5-05·M8-08e): 그림, 별식으로 자란 모습, 등급의 빛 */
  pets: (PetLook & { name: string; soars: boolean; pace: number })[];
  /** 동료 마당: 단계와 쉬고 있는 동료들 */
  yard: { level: number; pets: PetLook[] };
  /** 이 마을의 일터에서 일하는 펫들(M8-08f) */
  posts: {
    x: number;
    y: number;
    pets: PetLook[];
  }[];
  /** 오늘의 일(M8-01). 이 마을에 없으면 null */
  happening: HappeningView | null;
  /** 이어지는 사건의 사람(M9-30h)과, 끝난 사건이 남긴 것 */
  affair: HappeningView | null;
  probe: HappeningView | null;
  /** 담 위에서 부르는 사람(M9-91)과, 그 일이 마을에 남긴 것 */
  call: HappeningView | null;
  folk: FolkView;
  /** 떠내려온 쪽지가 든 병(M9-30i)과, 쪽지를 지녀 땅을 파 볼 수 있는지 */
  bottle: HappeningView | null;
  dig: boolean;
  keeps: { emoji: string; x: number; y: number }[];
  /** 마을에 나와 있는 이름 있는 이웃(M8-01) */
  neighbors: NeighborView[];
  /** 주민을 누르면 하는 말 */
  gossip: string[];
}

export interface NeighborView {
  id: string;
  name: string;
  look: Look;
  /** 지금 있는 자리와 거기 함께 있는 이웃(core/whereabouts) */
  at: readonly [number, number];
  mate: string | null;
  /** 머리 위 표시: 지금 건넬 수 있음 ❗, 하트가 찼음 💗, 새 부탁 💬, 자랑할 것이 있음 ✨ */
  mark: string | null;
  /** 부탁이 없으면 하는 말. null이면 부탁을 듣는 창을 연다 */
  lines: string[] | null;
}

const TODO_MARK: Record<Todo['kind'], string> = {
  ending: '🎆',
  legend: '⭐',
  evolve: '🌙',
  spoil: '⏰',
  'quest-ready': '🎁',
  promote: '⭐',
  'night-boat': '🏮',
  fair: '🎏',
  'day-over': '🌙',
  ripe: '🧺',
  'quest-due': '⌛',
  'loan-due': '💸',
  sell: '💰',
  points: '🪞',
  'first-favor': '🐟',
  'first-job': '❗',
  weapon: '⚒️',
  repair: '🔧',
  explore: '🧭',
  'second-job': '⛏️',
  'first-tool': '🛠️',
  'first-bank': '🐷',
  'first-farm': '🌱',
  'first-craft': '🐟',
  'first-cook': '🍳',
  meal: '🍲',
  fresh: '☀️',
  more: '🎣',
};

/** 지금 하면 좋은 일 가운데 이 마을에서 할 수 있는 첫 번째(마을 위쪽 '할 일'과 길잡이 화살표가 함께 쓴다) */
export function nextTodo(state: GameState, data: GameData): { todo: Todo; placeId: string } | null {
  const { places } = mapNow(state, data);
  const fresh = freshPlaces(state, data);
  // 덤이 붙는 새 일이 있으면 '한 판 더' 대신 그것을 권한다
  const steps = firstSteps(state, data).filter((t) => t.kind !== 'more' || fresh.length === 0);
  for (const todo of [...todos(state, data), ...steps]) {
    const place = places.find(
      (p) => p.window.type === todo.at && (!todo.site || p.window.site === todo.site),
    );
    if (place) return { todo, placeId: place.id };
    // 전설이 다른 마을에 있으면 마을 어귀로 이끈다
    const gate = todo.kind === 'legend' && places.find((p) => p.window.type === 'travel');
    if (gate) return { todo, placeId: gate.id };
  }
  const first = fresh[0];
  if (!first) return null;
  const { type, site } = first.window;
  return { todo: { kind: 'fresh', at: type, ...(site && { site }), count: 1 }, placeId: first.id };
}

/** 이 마을에서 지금 직접 하면 하루 첫 판 덤이 붙는 자리(M8-02a). 덤이 큰 것부터 */
export function freshPlaces(state: GameState, data: GameData): Place[] {
  if (state.jobs.active || !Object.keys(state.stats).some((k) => k.startsWith('rounds.')))
    return [];
  const left = hoursLeftOf(state, data);
  const { day } = state.clock;
  const rated = mapNow(state, data).places.flatMap((place) => {
    const { type } = place.window;
    const jobId =
      type === 'stall'
        ? data.jobs.haggle.id
        : type === 'field'
          ? data.jobs.explore.id
          : `job.${type}`;
    const job = data.jobById[jobId];
    const rate = job ? firstRoundRate(state, data, jobId) : 0;
    if (!job || rate <= 0 || job.hours > left || isPlaceLocked(state, data, place)) return [];
    if (job.toolSlot && !state.tools.equipped[job.toolSlot]) return [];
    if (isJobClosedByWeather(data, state.meta, day, jobId)) return [];
    if (
      jobId === data.jobs.haggle.id &&
      !state.inventory.some((l) => data.itemById[l.itemId]?.category !== 'supply')
    )
      return [];
    return [{ place, rate }];
  });
  return rated.sort((a, b) => b.rate - a.rate).map((r) => r.place);
}

/** 그 장소를 쓰기 위한 조건(없으면 처음부터 열려 있음) */
export function placeUnlock(data: GameData, place: Place): Condition | null {
  const { type, site } = place.window;
  switch (type) {
    case 'fishing':
      return data.zoneById[site!]!.unlock;
    case 'mining':
      return data.layerById[site!]!.unlock;
    case 'dive':
      return data.reefById[site!]!.unlock;
    case 'stall':
      return data.stallById[site!]!.unlock;
    case 'workshop':
      return data.jobs.workshop.unlock;
    case 'farm':
      return data.farm.unlock;
    case 'yard':
    case 'ring':
    case 'waystone':
      return data.jobs.explore.unlock;
    case 'kitchen':
      return data.cooking.unlock;
    case 'exams':
      return { grade: data.exams.grade };
    case 'cart':
      return data.fieldById['field.bamboo']!.unlock;
    case 'rod':
      return data.neighborById[rodData.neighbor]!.unlock;
    case 'watch':
      return { grade: data.watch.grade };
    case 'shop':
      return data.shop.unlock;
    case 'workers':
      return data.workers.unlock;
    case 'works':
      return site ? data.projectById[site]!.unlock : data.works.unlock;
    case 'board':
      return data.quests.unlock;
    case 'bank':
      return data.bank.deposit.unlock;
    case 'spa':
    case 'river':
    case 'icecave':
    case 'ridge':
    case 'sled':
    case 'field':
      return data.fieldById[site!]!.unlock;
    case 'travel':
      // 돌아가는 길은 늘 열려 있다
      return site && site !== data.game.start.regionId
        ? (data.regionById[site]?.unlock ?? null)
        : null;
    default:
      return null;
  }
}

export function workLook(state: GameState, data: GameData, id: string): WorkLook {
  const own = state.works.assets[id];
  if (own) return own.resting ? 'rest' : 'done';
  const project = data.projectById[id];
  if (!project) return 'none';
  const stage = projectStage(state, project);
  if (stage === 'building') return 'building';
  if (stage !== 'done') return 'none';
  return project.lastDays !== undefined && projectActive(state, project) ? 'party' : 'done';
}

export function isPlaceLocked(state: GameState, data: GameData, place: Place): boolean {
  const unlock = placeUnlock(data, place);
  return unlock !== null && !isUnlocked(state, data, unlock);
}

/** 가만히 서서 말을 걸기만 하는 것 */
const STANDING = {
  parts: 1,
  done: [],
  open: true,
  perches: [],
  pen: null,
  fence: false,
  points: [],
  thing: '',
  hits: 0,
  helper: false,
};

/** 이어지는 사건: 이야기를 들려줄 사람이 서 있다 */
function affairView(state: GameState, data: GameData): HappeningView | null {
  const here = affairHere(state, data);
  if (!here) return null;
  const { def, step } = here;
  return {
    ...STANDING,
    key: `${state.meta.seed}/${def.id}/${state.affair.step}`,
    kind: 'tale',
    emoji: step.emoji,
    x: step.at[0],
    y: step.at[1],
    look: def.look,
  };
}

/** 큰 날씨: 일손을 찾는 사람 */
function bigHelpView(state: GameState, data: GameData): HappeningView | null {
  const big = bigToHelp(state, data);
  if (!big) return null;
  const { def, start } = big;
  const [x, y] = def.at;
  const key = `${state.meta.seed}/${def.id}/${start}`;
  return { ...STANDING, key, kind: 'ready', emoji: def.things, x, y, look: def.look };
}

/** 수상한 사건: 부탁할 사람이 서 있다 */
function caseView(state: GameState, data: GameData): HappeningView | null {
  const def = caseHere(state, data);
  return (
    def && {
      ...STANDING,
      key: `${state.meta.seed}/${def.id}`,
      kind: 'case',
      emoji: def.emoji,
      x: def.at[0],
      y: def.at[1],
      look: def.look,
    }
  );
}

/** 담 위에서 부르는 사람(M9-91). 그림은 world/folk.ts가 맡는다 */
function callView(state: GameState): HappeningView | null {
  const call = folkCall(state);
  const [x, y] = folkData.wall.at;
  return call?.id === folkData.wall.id
    ? {
        ...STANDING,
        key: `${state.meta.seed}/${call.id}/${state.clock.day}`,
        kind: 'folk',
        emoji: '🤫',
        x,
        y,
      }
    : null;
}

/** 떠내려온 쪽지: 물가에서 까딱거리는 병 */
function bottleView(state: GameState, data: GameData): HappeningView | null {
  const at = bottleAt(state, data);
  return (
    at && {
      ...STANDING,
      key: `${state.meta.seed}/${state.note.id}`,
      kind: 'note',
      emoji: '🍾',
      x: at[0],
      y: at[1],
    }
  );
}

function happeningView(state: GameState, data: GameData): HappeningView | null {
  const def = happeningHere(state, data);
  if (!def) return null;
  const { play } = def;
  const spots = happeningSpots(state, data, def).map(([x, y]) => ({ x, y }));
  const at = spots[0]!;
  /** 일이 있는 곳에서 이만큼쯤 떨어진 다른 빈자리 */
  const away = (far: number) =>
    spots
      .slice(1)
      .map((p) => ({ p, off: Math.abs(Math.hypot(p.x - at.x, p.y - at.y) - far) }))
      .sort((a, b) => a.off - b.off)[0]!.p;
  const { places } = mapNow(state, data);
  const parts = happeningParts(def);
  return {
    key: `${state.meta.seed}/${state.clock.day}/${def.id}/${state.player.regionId}`,
    kind: play.kind === 'herd' ? 'calf' : play.kind,
    emoji: def.emoji,
    ...at,
    parts,
    done: [...state.happening.done],
    open: !isHappeningDone(state, data),
    perches: (def.spots?.[state.player.regionId]?.places ?? []).flatMap((id) => {
      const p = places.find((x) => x.id === id);
      return p ? [{ x: p.art.x + p.art.w * 0.93, y: p.art.y + 24 }] : [];
    }),
    pen:
      play.kind === 'calf'
        ? { x: play.pen[0], y: play.pen[1] }
        : play.kind === 'herd'
          ? away(280)
          : play.kind === 'lead'
            ? away(420)
            : null,
    fence: play.kind === 'calf' || (play.kind === 'herd' && !play.away),
    hits: 'hits' in play ? play.hits : 0,
    helper: play.kind === 'magpie' && isWith(state, play.pet),
    points:
      play.kind === 'hide'
        ? spots.slice(1, parts + 1)
        : play.kind === 'gather' && play.wide
          ? spots.slice(0, parts)
          : play.kind === 'gather' || play.kind === 'mushroom'
            ? Array.from({ length: parts }, (_, i) => patchSpot(at, i))
            : [],
    thing: 'thing' in play ? play.thing : def.emoji,
  };
}

/** 오늘의 일로 판이 바뀐 자리인지(건물 위에 그 그림을 띄운다) */
function isTodaysPlace(state: GameState, data: GameData, place: Place): boolean {
  const def = happeningDef(state, data);
  if (!def) return false;
  const { type, site } = place.window;
  if (def.play.kind === 'mushroom') return site === def.play.site;
  if (state.happening.done.length > 0) return false;
  const job = twistJob(data, def.play);
  return site ? twistZones(def.play).includes(site) : job === `job.${type}`;
}

/** 하늘의 날 이야기: 오늘이면 오늘 이야기, 며칠 안이면 다가온다는 이야기 */
function skyTalk(data: GameData, { meta }: GameState, day: number): string[] {
  return [
    ...skyOn(data, meta, day).flatMap((s) => s.today),
    ...comingSkies(data, day).flatMap((c) => c.sky.hint),
  ];
}

/** 명절날이나 큰 날씨가 가까운 날이면 다들 그 이야기뿐이다 */
function feteTalk(data: GameData, state: GameState): string[] {
  const fete = feteOn(data, state.clock.day);
  const big = bigNews(state, data);
  return [...(fete ? [fete.news] : []), ...(big ? [big] : [])];
}

function neighborView(
  state: GameState,
  data: GameData,
  { id, at, mate }: Whereabouts,
): NeighborView {
  const def = data.neighborById[id]!;
  const { name, look } = def;
  // 할 이야기가 있어 부르고 있다(M9-111)
  if (id === folkData.stall.neighbor && stallCalls(state))
    return { id, name, look, at, mate, mark: '📣', lines: null };
  const rival = rivalNow(state, id);
  const duel = rival && rival.ready && !rival.done ? rival.def.emoji : null;
  // 이긴 날과 진 날은 저녁까지 그 이야기, 쉬는 날은 다음 판 이야기(M9-82)
  const taunt = !rival
    ? null
    : rival.forfeit === 'him'
      ? rival.def.won
      : rival.forfeit === 'me' && !duel
        ? rival.def.lost
        : null;
  // 아직 모르는 사이인 맞수는 겨루기만 한다
  if (rival && !isNeighborMet(state, data, def))
    return {
      id,
      name,
      look,
      at,
      mate,
      mark: duel,
      lines: rival.ready ? null : [...(taunt ?? rival.def.calm)],
    };
  const favor = currentFavor(state, def);
  const lines = isNeighborDone(state, def) ? def.friend : def.later;
  const heard = favor !== null && isFavorHeard(state, def);
  const proud = showable(state, data, def).length > 0;
  const heart = untoldHeart(state, data, def) !== null;
  // 가게에 밑천을 댈 수 있으면 창에서 이야기한다(M9-30f)
  const back = backBlock(state, data, id) === null;
  const cake = isBirthday(state, data, id);
  const mark = cake
    ? '🎂'
    : heard && favorBlock(state, data, favor) === null
      ? '❗'
      : duel
        ? duel
        : heart
          ? '💗'
          : favor && !heard
            ? '💬'
            : proud
              ? '✨'
              : back
                ? '🏮'
                : null;
  return {
    id,
    name,
    look,
    at,
    mate,
    mark,
    // 오늘이 하늘의 날이거나 가까우면 그 이야기부터 한다
    lines:
      cake || favor || heart || proud || back || duel
        ? null
        : [
            ...(taunt ?? []),
            ...feteTalk(data, state),
            ...skyTalk(data, state, state.clock.day).slice(0, 1),
            ...lines,
          ],
  };
}

/** 찾아가면 좋은 이웃: 부탁을 들어줄 수 있거나 아직 못 들은 부탁이 있다 */
export function neighborToVisit(
  state: GameState,
  data: GameData,
): { id: string; name: string; mark: string } | null {
  const list = whereabouts(state, data).map((n) => neighborView(state, data, n));
  const found = ['❗', '💗', '💬'].flatMap((m) => list.filter((n) => n.mark === m))[0];
  return found ? { id: found.id, name: found.name, mark: found.mark! } : null;
}

/** 아직 남은 오늘의 일로 가는 자리: 노가다를 바꾸는 일이면 그 문 앞. 없으면 null */
export function todaysGoal(
  state: GameState,
  data: GameData,
): { emoji: string; name: string; placeId: string } | null {
  // 부르는 사람은 그날 저녁뿐이라 맨 먼저다
  if (stallCalls(state))
    return {
      emoji: '📣',
      name: '넉살이 부르는 소리',
      placeId: `@${folkData.stall.neighbor}`,
    };
  if (folkCall(state)) return { emoji: '🤫', name: '누가 부르는 소리', placeId: FOLK_GOAL };
  // 달래가 기다리는 것도 그날 저녁뿐이다(M9-76)
  if (eveNow(state, data))
    return { emoji: '🍲', name: '달래와 저녁의 일', placeId: togetherData.place };
  if (yardNow(state))
    return { emoji: '🐐', name: '주막 마당이 시끄럽다', placeId: togetherData.place };
  const def = happeningHere(state, data);
  if (!def || isHappeningDone(state, data)) {
    // 이어지는 사건은 기다려 주므로 오늘의 일 다음이다
    const big = bigToHelp(state, data);
    if (big) return { emoji: big.def.emoji, name: big.def.name, placeId: BIG_GOAL };
    const tale = affairHere(state, data);
    if (tale) return { emoji: tale.def.emoji, name: tale.def.name, placeId: AFFAIR_GOAL };
    const odd = caseHere(state, data);
    if (odd) return { emoji: '🔍', name: odd.name, placeId: CASE_GOAL };
    return bottleAt(state, data) && { emoji: '🍾', name: data.notes.name, placeId: NOTE_GOAL };
  }
  const { emoji, name } = def;
  if (happeningParts(def) > 0) return { emoji, name, placeId: HAPPENING_GOAL };
  const place = mapNow(state, data).places.find((p) => {
    const unlock = placeUnlock(data, p);
    return isTodaysPlace(state, data, p) && (!unlock || isUnlocked(state, data, unlock));
  });
  return place ? { emoji, name, placeId: place.id } : null;
}

export function worldView(state: GameState, data: GameData): WorldView {
  const day = state.clock.day;
  const seed = state.meta.seed;
  const regionId = state.player.regionId;
  const map = mapNow(state, data);
  const list = todos(state, data);
  const next = nextTodo(state, data);
  const fresh = new Set(freshPlaces(state, data).map((p) => p.id));
  const weather = weatherOn(data, state.meta, day);
  const active = state.jobs.active;
  const today = happeningHere(state, data);
  const night = nightNear(data, day);
  const big = regionId === data.world.big.region ? bigNow(data, seed, day) : null;
  const fete = regionId === data.fete.region ? feteOn(data, day) : undefined;
  const places: Record<string, PlaceState> = {};
  for (const place of map.places) {
    const todo = list.find(
      (t) => t.at === place.window.type && (!t.site || t.site === place.window.site),
    );
    const { type, site } = place.window;
    const closed =
      type === 'fishing' && isJobClosedByWeather(data, state.meta, day, data.jobs.fishing.id);
    const locked = isPlaceLocked(state, data, place);
    places[place.id] = {
      locked,
      backed: backedStage(
        state,
        data.trade.backing.find((b) => b.place === place.id)?.neighbor ?? '',
      ),
      mark: locked
        ? null
        : active && active.zoneId === site
          ? '▶️'
          : fete && type === 'fair' && state.fete.went[fete.id] !== day
            ? fete.emoji
            : closed
              ? weather.emoji
              : todo
                ? TODO_MARK[todo.kind]
                : next?.placeId === place.id
                  ? TODO_MARK[next.todo.kind]
                  : today && isTodaysPlace(state, data, place)
                    ? today.emoji
                    : type === 'inn' && (eveNow(state, data) || yardNow(state))
                      ? yardNow(state)
                        ? '🐐'
                        : '🍲'
                      : type === 'hall' && courtCalls(state, data)
                        ? '⚖️'
                        : place.window.type === 'watch' && night === 0 && state.watch.won !== day
                          ? '🌑'
                          : fresh.has(place.id)
                            ? TODO_MARK.fresh
                            : null,
    };
  }
  const soar = soarOf(state, data);
  const beside = state.pets.with.slice(0, data.pets.company);
  const call = callView(state);
  return {
    regionId,
    outAt: state.fields.out?.at ?? null,
    walkMul: statValue(state, data, STAT.walkSpeed),
    body: bodyToday(state),
    silver: evoShown(state),
    day,
    hour: state.clock.hour,
    seasonId: seasonOf(data, day).id,
    weatherId: weather.id,
    moon: moonOn(data, day),
    skies: skyOn(data, state.meta, day).map((s) => s.look),
    called: state.meta.called,
    steps: skySteps(state, data),
    twin: lordBeaten(state),
    rainbow: isRainbowUp(state, data, day),
    marketDay: isMarketDay(data, day),
    guide: isNewcomer(state, data) ? (next?.placeId ?? null) : null,
    places,
    plots: isFarmUnlocked(state, data)
      ? {
          total: farmPlots(state, data),
          crops: state.farm.plantings.map((p) => {
            const crop = data.cropById[p.cropId];
            const ripe = ripeDay(data, p);
            return {
              emoji: data.itemById[crop?.item ?? '']?.emoji ?? '🌱',
              growth: Math.min(1, (day - p.sownDay) / Math.max(1, ripe - p.sownDay)),
              ...(p.find && { glow: gradeColor(data, rarityOf(data, p.find)) }),
            };
          }),
        }
      : { total: 0, crops: [] },
    crews: Object.fromEntries(
      Object.keys(map.crews).map((siteId) => [
        siteId,
        crewAt(state, siteId).flatMap((w) => personOf(data, w.who)?.look ?? []),
      ]),
    ),
    shop: state.shop.spotId
      ? {
          spotId: state.shop.spotId,
          goods: state.shop.slots.flatMap((s) =>
            s ? [data.itemById[s.itemId]?.emoji ?? '📦'] : [],
          ),
          clerk: state.shop.clerk,
        }
      : null,
    works: Object.fromEntries(
      [...data.works.assets, ...data.works.projects].map((w) => [
        w.id,
        workLook(state, data, w.id),
      ]),
    ),
    eggs: eggsOf(state, data).map((e) => data.itemById[e.itemId]!.color ?? '#fff'),
    stele: ledgerFull(state, data),
    fete: fete?.kind ?? null,
    big: big && { kind: big.def.id, phase: big.phase, ready: isBigReady(state, big) },
    bigHelp: bigHelpView(state, data),
    court: regionId === data.court.region ? courtView(state, data) : null,
    night,
    passed: state.exams.passed.length,
    fair: fete ? data.fair.lanterns : Math.max(0, data.fair.lanterns - daysToFair(data, day)),
    changes: villageChanges(state, data).filter((c) => c.region === map.region),
    pets: [...companions(state, data), ...(soar ? [soar] : [])].map((p) => ({
      ...petLook(data, p),
      name: p.def.name,
      soars: !!p.def.soar,
      pace: data.pets.grades[petGrade(p.def)].pace,
    })),
    posts: data.pets.posts.flatMap((post) => {
      const crew = postCrew(state, data, post.id);
      if (post.region !== map.region || crew.length === 0) return [];
      // 가게를 돕는 펫은 빌린 가게 앞에 있다
      const shop =
        post.kind === 'shop' && map.places.find((p) => p.window.site === state.shop.spotId);
      const [x, y] = shop ? [shop.at[0], shop.at[1] + 30] : post.spot;
      const pets = crew.map((p) => petLook(data, p));
      return [{ x, y, pets }];
    }),
    yard: {
      level: state.pets.yard,
      pets: petsOf(state, data)
        .filter((p) => !p.def.soar && !beside.includes(p.own.no) && !postAt(state, p.own.no))
        .map((p) => petLook(data, p)),
    },
    happening: happeningView(state, data),
    affair: affairView(state, data),
    probe: caseView(state, data),
    call,
    folk: {
      manor: regionId === folkData.wall.region,
      put: call && folkCall(state)!.put,
      silly: regionId === folkData.stall.region ? sillyStall(state) : 0,
      page: state.folk.pages[FIRST_PAGE]?.mine ?? null,
      inn: regionId === togetherData.region ? innMarks(state) : null,
      tree: regionId === folkData.wall.region ? treeGrowth(state, data) : null,
      bear: regionId === riverData.region && bearFriend(state) ? riverJunk(state.clock.day) : null,
      bat: regionId === riverData.region && batFriend(state),
      smelt: regionId === riverData.region && smeltFriend(state),
      giant: regionId === riverData.region && giantFriend(state),
      snowman: regionId === sledData.region ? snowman(state) : null,
      dock: regionId === rodData.region ? dockLook(state) : null,
      rivals: rivalData.list
        .filter((r) => data.neighborById[r.id]?.region === regionId)
        .map(({ id, at, record }) => ({
          id,
          at,
          made: state.stats[madeKey(record)] ?? 0,
          forfeit: rivalNow(state, id)!.forfeit,
        })),
    },
    bottle: bottleView(state, data),
    dig: state.note.held,
    keeps:
      regionId === data.affairs.region
        ? affairKeeps(state, data).map(({ emoji, at: [x, y] }) => ({ emoji, x, y }))
        : [],
    neighbors: whereabouts(state, data).map((n) => neighborView(state, data, n)),
    gossip: [
      ...feteTalk(data, state),
      ...skyTalk(data, state, day),
      ...(today && !isHappeningDone(state, data) ? [today.news] : []),
      ...(isNightOn(data, seed, day) && state.night.gone !== day ? [data.night.news] : []),
      ...(bottleAt(state, data) ? [data.notes.news] : []),
      ...rumorsOn(data, seed, day).map((r) => r.def.rumor),
      ...eventsOn(data, seed, day).map((e) => e.def.news),
    ],
  };
}
