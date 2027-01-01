/**
 * 마을 사람의 말(M9-40d, IDEAS 27가). 사람마다 말투가 있고, 지금 맞는 말부터 한다.
 * 고르는 차례: 며칠 안에 듣지 않은 말 → 오늘·어제의 일 > 철·펫·때 > 오래가는 것 > 아무 때나 → 그 안에서 난수.
 */
import { togetherData } from '../data/together';
import { isClose } from './together';
import { evoShown } from './evolve';
import type { GameData } from '../data';
import { nicknameById, OVERHEARD, VOICES, WALKERS } from '../data/talk';
import { isMarketDay, moonOn, seasonOf, skyOn } from './calendar';
import { todaysMeal } from './cooking';
import { dayLog, hasBeenIdle } from './dayLog';
import type { GameEvent } from './events';
import { ripeDay } from './farm';
import { heartsOf } from './neighbors';
import { companions, petName, type Pet } from './pets';
import { isBroken } from './repair';
import { reputationTier } from './reputation';
import { createRng } from './rng';
import { RECORD } from './statIds';
import type { GameState } from './state';
import { isBuilt } from './works';
import { weatherOn } from './world';

/** 이만큼의 날 안에는 같은 말을 하지 않는다(할 말이 다 떨어지면 가장 오래된 것부터) */
export const QUIET_DAYS = 8;

interface Ctx {
  state: GameState;
  data: GameData;
  /** 말하는 사람(이웃 ID이거나 말투) */
  who: string;
  /** 곁에서 걷는 펫 */
  pets: Pet[];
  today: GameEvent[];
  yesterday: GameEvent[];
}

const did = (events: readonly GameEvent[], what: string): boolean =>
  events.some((e) => {
    switch (what) {
      case 'cook':
        return e.type === 'cook/made';
      case 'travel':
        return e.type === 'travel/arrived' || (e.type === 'cart/finished' && e.done && !!e.to);
      case 'promote':
        return e.type === 'grade/promoted';
      case 'boss':
        return e.type === 'field/fought' && !!e.firstWin && !!e.door;
      case 'lost':
        return (
          (e.type === 'field/fought' && e.outcome === 'lost') ||
          (e.type === 'job/completed' && !!e.trip?.lost)
        );
      default:
        return what === 'explore'
          ? e.type === 'field/entered'
          : e.type === 'job/completed' && e.jobId === `job.${what}` && !e.quick;
    }
  });

const hour = (c: Ctx) => c.state.clock.hour;
const least = (n: number, min: string | undefined) => n >= Number(min ?? 1);

/** 때: [얼마나 지금의 일인지(3 오늘·어제, 2 철·펫, 1 오래가는 것), 맞는지]. `:` 뒤는 a, b로 온다 */
export const WHEN: Record<string, [number, (c: Ctx, a: string, b?: string) => boolean]> = {
  name: [3, (c) => nicknameById(c.state.talk.name) !== null],
  sky: [
    3,
    ({ data, state }, a) => weatherOn(data, state.meta, state.clock.day).id === `weather.${a}`,
  ],
  moon: [3, ({ data, state }, a) => moonOn(data, state.clock.day) === a],
  eclipse: [
    3,
    ({ data, state }) => skyOn(data, state.meta, state.clock.day).some((s) => s.look === 'solar'),
  ],
  market: [3, ({ data, state }) => isMarketDay(data, state.clock.day)],
  eve: [3, ({ data, state }) => isMarketDay(data, state.clock.day + 1)],
  today: [3, (c, a) => did(c.today, a)],
  yest: [
    3,
    (c, a) =>
      a === 'idle'
        ? hasBeenIdle(c.state)
        : a === 'spoil'
          ? (c.state.lastReport?.spoiled.length ?? 0) > 0
          : did(c.yesterday, a),
  ],
  ate: [3, ({ state }) => todaysMeal(state) !== null],
  hungry: [3, (c) => todaysMeal(c.state) === null && hour(c) >= 14],
  broken: [3, ({ state }) => Object.values(state.tools.equipped).some((id) => isBroken(state, id))],
  broke: [3, ({ state }) => state.player.money < 50 && (state.stats[RECORD.earned] ?? 0) > 500],
  ripe: [
    3,
    ({ state, data }) => state.farm.plantings.some((p) => ripeDay(data, p) <= state.clock.day),
  ],
  late: [2, (c) => hour(c) >= 18],
  season: [2, ({ data, state }, a) => seasonOf(data, state.clock.day).id === `season.${a}`],
  pet: [2, ({ pets }, a) => (a ? pets.some((p) => p.def.id === a) : pets.length > 0)],
  alone: [2, ({ pets }) => pets.length === 0],
  lord: [
    1,
    ({ state: { lords } }, a) =>
      a === 'any' ? Object.values(lords.wins).some((n) => n > 0) : (lords.wins[a] ?? 0) > 0,
  ],
  boss: [1, ({ state }, a) => (state.fields.doors[a] ?? 0) > 0],
  trail: [1, ({ state }, a) => (state.explore[a]?.wins ?? 0) > 0],
  stat: [1, ({ state }, a, b) => least(state.stats[a] ?? 0, b)],
  hearts: [
    1,
    ({ state, data, who }, a) =>
      data.neighborById[who]
        ? least(heartsOf(state, data, who), a)
        : least(data.neighbors.people.filter((n) => heartsOf(state, data, n.id) > 0).length, a),
  ],
  grade: [1, ({ state }, a) => state.player.gradeId === `grade.g${a}`],
  rep: [
    1,
    ({ state, data }, a) => {
      const { tiers } = data.reputation;
      const now = tiers.findIndex((t) => t.id === reputationTier(state, data).id);
      return a === 'bad' ? now === 0 : now >= tiers.findIndex((t) => t.id === a);
    },
  ],
  evolved: [2, ({ state }) => evoShown(state)],
  rich: [1, ({ state }) => state.player.money + state.bank.deposit >= 1_000_000],
  shop: [1, ({ state }) => state.shop.spotId !== null],
  crew: [1, ({ state }) => state.workers.crew.length > 0],
  work: [1, ({ state, data }, a) => isBuilt(state, data, a)],
  asset: [1, ({ state }, a) => state.works.assets[a] !== undefined],
  room: [1, ({ state }, a) => least(Object.keys(state.home.put).length, a)],
  note: [1, ({ state }, a) => least(state.note.found.length, a)],
};

/** 들은 말의 표. 저장에 글을 통째로 적지 않으려고 짧게 줄인다 */
export function sayKey(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** 들은 날을 적고, 오래된 것은 지운다 */
export function noteSaid(draft: GameState, key: string): void {
  const { said } = draft.talk;
  const { day } = draft.clock;
  said[key] = day;
  for (const k of Object.keys(said)) if (day - said[k]! >= QUIET_DAYS) delete said[k];
}

const hasBatchim = (word: string): boolean => {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 !== 0;
};
/** {name}·{pet}을 채운다. {pet:이/가}는 받침을 보고 토씨를 고른다 */
const fill = (text: string, words: Record<string, string>): string =>
  text.replace(/\{(\w+)(?::([^/}]*)\/([^}]*))?\}/g, (_, key: string, a = '', b = '') => {
    const word = words[key] ?? '';
    return word + (hasBatchim(word) ? a : b);
  });

const speakerOf = (state: GameState, who: string | number): string =>
  typeof who === 'string' ? who : (WALKERS[state.player.regionId]?.[who] ?? '');

/** 달래는 말을 놓은 뒤로 다른 말을 한다(M9-76) */
const voiceOf = (state: GameState, id: string) =>
  VOICES[id === togetherData.neighbor && isClose(state) ? `${id}.close` : id];

export interface Said {
  key: string;
  text: string;
}

interface Line extends Said {
  tier: number;
  pet?: string;
}
/** 때가 모두 맞으면 얼마나 지금의 일인지. 안 맞으면 null */
function fits(c: Ctx, when: string): { tier: number; pet?: string } | null {
  let tier = 0;
  let pet: string | undefined;
  for (const term of when.split(' ').filter(Boolean)) {
    const [id, a = '', ...rest] = term.split(':');
    const [heat, on] = WHEN[id!]!;
    if (!on(c, a, rest[0])) return null;
    tier = Math.max(tier, heat);
    if (id === 'pet') pet = a;
  }
  return { tier, ...(pet !== undefined && { pet }) };
}
/** 며칠 안에 듣지 않은 것 가운데 가장 지금 맞는 것. 다 들었으면 가장 오래된 것부터(again) */
function choose<T extends Line>({ state, who }: Ctx, all: T[], again: boolean): T | null {
  const { day } = state.clock;
  const { said } = state.talk;
  const fresh = all.filter((l) => said[l.key] === undefined || day - said[l.key]! >= QUIET_DAYS);
  let pool: T[] = [];
  if (fresh.length > 0) {
    const top = Math.max(...fresh.map((l) => l.tier));
    pool = fresh.filter((l) => l.tier === top);
  } else if (again) {
    const oldest = Math.min(...all.map((l) => said[l.key]!));
    pool = all.filter((l) => said[l.key] === oldest);
  }
  const rng = createRng(state.meta.seed, 'talk', day, state.stats['odd.chat'] ?? 0, who);
  return rng.pick(pool) ?? null;
}

/**
 * 한자리에 있는 두 이웃이 나누는 말(M9-40g). 며칠 안에 다 들었으면 null.
 * lines = [이웃 ID, 말]의 차례
 */
export function pickOverheard(
  state: GameState,
  data: GameData,
  a: string,
  b: string,
): { key: string; lines: [string, string][] } | null {
  const [one, two] = OVERHEARD[`${a}+${b}`] ? [a, b] : [b, a];
  const c: Ctx = { state, data, who: one, pets: companions(state, data), ...dayLog(state) };
  const all = [`${one}+${two}`, '*'].flatMap((key) =>
    (OVERHEARD[key] ?? []).flatMap(([when, ...words]) => {
      const fit = fits(c, when!);
      const text = words.join('|');
      return fit ? [{ key: sayKey(text), text, words, ...fit }] : [];
    }),
  );
  const found = choose(c, all, false);
  return (
    found && { key: found.key, lines: found.words.map((w, i) => [i % 2 === 0 ? one : two, w]) }
  );
}

/**
 * 한마디. who = 이웃 ID이거나 그 마을에서 몇째로 걷는 사람. news = 오늘의 소식(가장 알맞은 말로 친다),
 * idle = 아무 때나 하는 말. 할 말이 없으면 null.
 */
export function pickSay(
  state: GameState,
  data: GameData,
  who: string | number,
  news: readonly string[] = [],
  idle: readonly string[] = [],
): Said | null {
  const speaker = speakerOf(state, who);
  const voice = voiceOf(state, speaker);
  if (!voice) return null;
  const pets = companions(state, data);
  const c: Ctx = { state, data, who: speaker, pets, ...dayLog(state) };
  const plain = (tier: number) => (text: string) => ({ key: sayKey(text), text, tier });
  const all: Line[] = [
    ...news.map(plain(3)),
    ...idle.map(plain(0)),
    ...voice.lines.flatMap(([when, text]) => {
      const fit = fits(c, when);
      return fit ? [{ key: sayKey(text), text, ...fit }] : [];
    }),
  ];
  const line = choose(c, all, true);
  if (!line) return null;
  const friend = line.pet ? pets.find((p) => p.def.id === line.pet) : pets[0];
  return {
    key: line.key,
    text: fill(line.text, {
      name: nicknameById(state.talk.name)?.name ?? '',
      pet: friend ? petName(friend) : '',
    }),
  };
}

/** 별명을 달고 찾아가면 창에서 부르는 말. 달지 않았으면 null */
export function callOf(state: GameState, id: string): string | null {
  const name = nicknameById(state.talk.name)?.name;
  const call = voiceOf(state, id)?.call;
  return name && call ? fill(call, { name }) : null;
}
