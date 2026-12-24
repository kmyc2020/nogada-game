/**
 * 날씨·사건·소문 (PLAN §4.5, M2-05).
 *
 * 새 게임 처음 calm.days일은 정한 날씨로 고정하고 사건이 없다(처음 배우는 동안 흔들리지 않게).
 * 모두 저장 시드와 날짜만으로 정해진다(상태에 저장하지 않는다. 용이 부른 하늘 하나만 `meta.called`에 적힌다, M8-06e). 그래서 같은 날을 몇 번 계산해도 같고,
 * 저장 구조를 바꾸지 않는다. 플레이어 행동은 날씨·사건에 영향을 주지 않는다.
 *
 * - 날씨(M8-07c): 철마다 카드(한 철의 날 수만큼)를 섞어 하루에 한 장. 한 철에 몇 번 오는지가 정해져 있다.
 *   그날 능력치 효과(비: 미끼 +1 등), 닫히는 노가다(폭풍: 낚시), 시세와 상하는 빠르기가 있다.
 *   하늘의 날에는 노가다를 닫는 날씨가 오지 않는다(가까운 날의 카드와 바꾼다).
 *   내일 예보는 forecastAccuracy 확률로 맞고, 틀리면 다른 날씨 하나를 말한다.
 * - 사건: 날마다 startChance로 새 사건이 시작되어 duration일 이어진다(겹칠 수 있다). 시세에 배율을 곱한다.
 * - 소문: 진짜 사건은 chance 확률로 leadDays일 전에 소문이 된다. 날마다 falseChance로 헛소문이 생긴다.
 *   소문마다 출처가 있고, 출처의 신뢰도(진짜일 확률)는 데이터 값으로 계산해 화면에 그대로 보여 준다.
 */
import type { EventDef, GameData, PriceMul, WeatherDef } from '../data';
import { seasonOf, skyOn, type Fate } from './calendar';
import { createRng } from './rng';

const rngFor = (seed: string, purpose: string, day: number, key: string | number = '') =>
  createRng(seed, 'world', purpose, day, key);

// ── 날씨 ───────────────────────────────────────────────────

/** 저장 시드마다 철 하나의 카드 차례를 기억해 둔다(결과는 늘 같다) */
const deckCache = new WeakMap<GameData, Map<string, WeatherDef[]>>();
const DECK_CACHE_LIMIT = 16;

/** nth번째 철(0부터, 해가 바뀌어도 이어 센다)의 날씨 차례. 길이 = 한 철의 날 수 */
export function weatherDeck(data: GameData, seed: string, nth: number): readonly WeatherDef[] {
  let cache = deckCache.get(data);
  if (!cache) deckCache.set(data, (cache = new Map()));
  const key = `${nth}|${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const deck = shuffleDeck(data, seed, nth);
  if (cache.size >= DECK_CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  cache.set(key, deck);
  return deck;
}

/** 부른 하늘을 빼고 시드가 정한 것만 */
const SEEDED = { called: null };

function shuffleDeck(data: GameData, seed: string, nth: number): WeatherDef[] {
  const { calm, weather } = data.world;
  const start = nth * data.game.calendar.seasonLength + 1;
  const deck = weather.kinds.flatMap((k) =>
    Array.from({ length: weather.cards[seasonOf(data, start).id]?.[k.id] ?? 0 }, () => k),
  );
  const swap = (a: number, b: number) => {
    [deck[a], deck[b]] = [deck[b]!, deck[a]!];
  };
  const rng = rngFor(seed, 'weather.deck', nth);
  for (let i = deck.length - 1; i > 0; i--) swap(i, rng.int(0, i));
  // 새 게임 처음 며칠은 정한 날씨
  for (let i = 0; i < deck.length && start + i <= calm.days; i++) {
    if (deck[i]!.id === calm.weather) continue;
    const j = deck.findIndex((w, k) => k > i && w.id === calm.weather);
    if (j > 0) swap(i, j);
  }
  // 하늘의 날에 일을 막는 날씨가 걸리면 가장 가까운 다른 날과 바꾼다
  const shuts = (w: WeatherDef) => (w.closes ?? []).length > 0;
  for (let i = 0; i < deck.length; i++) {
    if (!shuts(deck[i]!) || skyOn(data, SEEDED, start + i).length === 0) continue;
    const others = deck
      .map((w, k) => ({ k, ok: !shuts(w) && start + k > calm.days }))
      .filter((o) => o.ok && skyOn(data, SEEDED, start + o.k).length === 0)
      .sort((a, b) => Math.abs(a.k - i) - Math.abs(b.k - i) || b.k - a.k);
    if (others[0]) swap(i, others[0].k);
  }
  return deck;
}

export function weatherOn(data: GameData, fate: Fate, day: number): WeatherDef {
  const { seed, called } = fate;
  const { kinds } = data.world.weather;
  const call = called?.day === day && kinds.find((w) => w.id === called.id);
  if (call) return call;
  const { seasonLength } = data.game.calendar;
  const nth = Math.floor((day - 1) / seasonLength);
  const own = weatherDeck(data, seed, nth)[(day - 1) % seasonLength]!;
  // 용이 하늘의 날을 부른 날에는 일을 막는 날씨가 갠다(저절로 오는 하늘의 날은 weatherDeck이 비켜 준다)
  return called?.day === day && own.closes?.length ? kinds.find((w) => !w.closes?.length)! : own;
}

/** 높은 산의 그날 날씨(M8-08c): 마을에 비가 오거나 흐리면 산에는 눈이 온다 */
export function peakWeatherOn(data: GameData, fate: Fate, day: number): WeatherDef {
  const below = weatherOn(data, fate, day);
  const { high, kinds } = data.world.weather;
  return kinds.find((w) => w.id === high[below.id]) ?? below;
}

/** 무지개 뜨는 날(M8-07f): 어제 비가 왔고 오늘은 갰다 */
export const isRainbowDay = (data: GameData, fate: Fate, day: number): boolean =>
  day > 1 && !!weatherOn(data, fate, day - 1).wet && !weatherOn(data, fate, day).wet;

/** 이번 철에 내일부터 남은 날씨 카드(날씨 차례대로) */
export function weatherLeft(
  data: GameData,
  seed: string,
  day: number,
): { weather: WeatherDef; count: number }[] {
  const { seasonLength } = data.game.calendar;
  const rest = weatherDeck(data, seed, Math.floor((day - 1) / seasonLength)).slice(
    ((day - 1) % seasonLength) + 1,
  );
  return data.world.weather.kinds
    .map((weather) => ({ weather, count: rest.filter((w) => w.id === weather.id).length }))
    .filter((c) => c.count > 0);
}

/** 그날 날씨가 시세에 곱하는 배율 */
export function weatherPriceMultiplier(
  data: GameData,
  fate: Fate,
  day: number,
  itemId: string,
): number {
  return priceMul(weatherOn(data, fate, day).prices ?? [], data, itemId);
}

function priceMul(prices: readonly PriceMul[], data: GameData, itemId: string): number {
  const category = data.itemById[itemId]?.category;
  return prices.reduce(
    (mul, p) => (('item' in p ? p.item === itemId : p.category === category) ? mul * p.mul : mul),
    1,
  );
}

/** day에 보는 내일(day + 1) 예보. 맞을 확률 forecastAccuracy */
export function forecastFor(data: GameData, fate: Fate, day: number): WeatherDef {
  const actual = weatherOn(data, fate, day + 1);
  // 용이 부른 날씨는 틀림없이 온다
  if (fate.called?.day === day + 1 && fate.called.id === actual.id) return actual;
  const rng = rngFor(fate.seed, 'forecast', day);
  if (rng.chance(data.world.weather.forecastAccuracy)) return actual;
  // 틀린 예보도 그 철에 있는 날씨를 말한다
  const cards = data.world.weather.cards[seasonOf(data, day + 1).id] ?? {};
  const others = data.world.weather.kinds.filter((k) => k.id !== actual.id && cards[k.id]);
  return rng.pick(others) ?? actual;
}

/** 그날 날씨 때문에 할 수 없는 노가다인지 */
export function isJobClosedByWeather(
  data: GameData,
  fate: Fate,
  day: number,
  jobId: string,
): boolean {
  return (weatherOn(data, fate, day).closes ?? []).includes(jobId);
}

// ── 사건 ───────────────────────────────────────────────────

export interface WorldEvent {
  def: EventDef;
  /** 시작한 날 */
  start: number;
  /** 이어지는 일수 */
  days: number;
}

/** day에 새로 시작하는 사건(없으면 null) */
export function eventStartingOn(data: GameData, seed: string, day: number): WorldEvent | null {
  if (day <= Math.max(0, data.world.calm.days)) return null;
  const { startChance, kinds } = data.world.events;
  const rng = rngFor(seed, 'event', day);
  if (!rng.chance(startChance)) return null;
  const def = kinds[Math.max(0, rng.weightedIndex(kinds.map((k) => k.weight)))]!;
  return { def, start: day, days: rng.int(def.duration[0], def.duration[1]) };
}

const maxDuration = (data: GameData) =>
  Math.max(...data.world.events.kinds.map((k) => k.duration[1]));

/** 같은 시드·날의 사건 목록은 시세 계산마다 다시 쓰이므로 조금 기억해 둔다(결과는 늘 같다) */
const eventCache = new Map<string, WorldEvent[]>();
const EVENT_CACHE_LIMIT = 64;
const cacheOwner = new WeakMap<GameData, number>();
let nextDataId = 1;

/** day에 이어지고 있는 사건들(시작한 날 순) */
export function eventsOn(data: GameData, seed: string, day: number): WorldEvent[] {
  let dataId = cacheOwner.get(data);
  if (dataId === undefined) {
    dataId = nextDataId++;
    cacheOwner.set(data, dataId);
  }
  const key = `${dataId}|${seed}|${day}`;
  const hit = eventCache.get(key);
  if (hit) return hit;
  const out = computeEventsOn(data, seed, day);
  if (eventCache.size >= EVENT_CACHE_LIMIT) eventCache.delete(eventCache.keys().next().value!);
  eventCache.set(key, out);
  return out;
}

function computeEventsOn(data: GameData, seed: string, day: number): WorldEvent[] {
  const out: WorldEvent[] = [];
  for (let s = day - maxDuration(data) + 1; s <= day; s++) {
    const ev = eventStartingOn(data, seed, s);
    if (ev && day < ev.start + ev.days) out.push(ev);
  }
  return out;
}

/** 사건이 시세에 곱하는 배율(그날 이어지는 사건의 곱) */
export function eventPriceMultiplier(
  data: GameData,
  seed: string,
  day: number,
  itemId: string,
): number {
  let mul = 1;
  for (const ev of eventsOn(data, seed, day)) mul *= priceMul(ev.def.prices, data, itemId);
  return mul;
}

// ── 소문 ───────────────────────────────────────────────────

export interface Rumor {
  /** 소문이 말하는 사건 */
  def: EventDef;
  /** 소문이 말하는 시작 날 */
  day: number;
  /** 소문이 돌기 시작한 날 */
  heard: number;
  sourceId: string;
  /** 진짜인지(화면에 보여 주지 않는다. 테스트·시뮬용) */
  isTrue: boolean;
}

function pickSource(data: GameData, rng: ReturnType<typeof createRng>, truthful: boolean) {
  const sources = data.world.rumors.sources;
  const weights = sources.map((s) => (truthful ? s.trueWeight : s.falseWeight));
  return sources[Math.max(0, rng.weightedIndex(weights))]!.id;
}

/** start에 시작하는 진짜 사건의 소문(소문이 안 나면 null) */
function trueRumor(data: GameData, seed: string, ev: WorldEvent): Rumor | null {
  const { leadDays, chance } = data.world.rumors;
  const rng = rngFor(seed, 'rumor.true', ev.start);
  if (!rng.chance(chance)) return null;
  const lead = rng.int(leadDays[0], leadDays[1]);
  return {
    def: ev.def,
    day: ev.start,
    heard: ev.start - lead,
    sourceId: pickSource(data, rng, true),
    isTrue: true,
  };
}

/** heard에 생기는 헛소문(없으면 null). 말한 날에 같은 사건이 실제로 시작하면 진짜로 본다 */
function falseRumor(data: GameData, seed: string, heard: number): Rumor | null {
  const { leadDays, falseChance } = data.world.rumors;
  const rng = rngFor(seed, 'rumor.false', heard);
  if (!rng.chance(falseChance)) return null;
  const kinds = data.world.events.kinds;
  const def = kinds[Math.max(0, rng.weightedIndex(kinds.map((k) => k.weight)))]!;
  const day = heard + rng.int(leadDays[0], leadDays[1]);
  const real = eventStartingOn(data, seed, day);
  return {
    def,
    day,
    heard,
    sourceId: pickSource(data, rng, false),
    isTrue: real?.def.id === def.id,
  };
}

/** day에 들리는 소문들: 이미 돈 소문 중 말한 날이 아직 오지 않은 것(말한 날 순) */
export function rumorsOn(data: GameData, seed: string, day: number): Rumor[] {
  const maxLead = data.world.rumors.leadDays[1];
  const out: Rumor[] = [];
  for (let start = day + 1; start <= day + maxLead; start++) {
    const ev = eventStartingOn(data, seed, start);
    if (!ev) continue;
    const r = trueRumor(data, seed, ev);
    if (r && r.heard <= day) out.push(r);
  }
  for (let heard = day - maxLead + 1; heard <= day; heard++) {
    const r = falseRumor(data, seed, heard);
    if (r && r.day > day && !out.some((o) => o.def.id === r.def.id && o.day === r.day)) out.push(r);
  }
  return out.sort((a, b) => a.day - b.day || a.heard - b.heard);
}

/**
 * 출처의 신뢰도 = 그 출처로 도는 소문이 진짜일 확률(데이터 값으로 계산).
 * 진짜 소문이 생기는 비율 = startChance × chance × 출처 비중,
 * 헛소문이 생기는 비율 = falseChance × 출처 비중(헛소문이 우연히 맞는 경우는 작아서 무시).
 */
export function sourceReliability(data: GameData, sourceId: string): number {
  const { rumors, events } = data.world;
  const totalTrue = rumors.sources.reduce((n, s) => n + s.trueWeight, 0);
  const totalFalse = rumors.sources.reduce((n, s) => n + s.falseWeight, 0);
  const source = rumors.sources.find((s) => s.id === sourceId);
  if (!source) return 0;
  const t =
    totalTrue > 0 ? events.startChance * rumors.chance * (source.trueWeight / totalTrue) : 0;
  const f = totalFalse > 0 ? rumors.falseChance * (source.falseWeight / totalFalse) : 0;
  return t + f > 0 ? t / (t + f) : 0;
}
