/**
 * 내 레벨과 스탯 (M8-07b, LOOP §4.1).
 *   경험치: 노가다·의뢰·사냥·처음 해 본 것이 모두 한 레벨로 모인다. 레벨은 저장하지 않고 경험치에서 센다.
 *   점수: 레벨이 오를 때마다 하나. 다섯 스탯에 찍고, 집 거울 앞에서 언제든 공짜로 다시 찍는다.
 *   재주: 스탯이 10·25·50점에 닿으면 하나씩. 효과는 모두 능력치(stats.json)로 나간다.
 */
import type { Effect, GameData, SelfStat, SelfStatDef, TalentDef } from '../data';
import { floorXp } from './abyss';
import type { GameEvent } from './events';
import type { GameState } from './state';

export interface SelfState {
  xp: number;
  points: Record<SelfStat, number>;
  /** 레벨이 오르면 알아서 고르게 찍는다 */
  auto: boolean;
}

export const NEW_SELF: SelfState = {
  xp: 0,
  points: { might: 0, body: 0, nimble: 0, craft: 0, eye: 0 },
  auto: false,
};

/** 그 레벨이 되기까지 모은 경험치 */
export function xpForLevel(data: GameData, level: number): number {
  const { base, perLevel } = data.level.next;
  const n = level - 1;
  return base * n + (perLevel * n * (n + 1)) / 2;
}

export function levelForXp(data: GameData, xp: number): number {
  const { base, perLevel } = data.level.next;
  // perLevel/2·n² + (base + perLevel/2)·n ≤ xp 인 가장 큰 n
  const b = base + perLevel / 2;
  const n = Math.floor((-b + Math.sqrt(b * b + 2 * perLevel * xp)) / perLevel + 1e-9);
  return n + 1;
}

export const selfLevel = (state: GameState, data: GameData): number =>
  levelForXp(data, state.self.xp);

/** 지금 레벨에서 모은 것과 다음 레벨까지 필요한 것 */
export function levelProgress(state: GameState, data: GameData) {
  const level = selfLevel(state, data);
  const from = xpForLevel(data, level);
  return { level, got: state.self.xp - from, need: xpForLevel(data, level + 1) - from };
}

const spent = (self: SelfState) => Object.values(self.points).reduce((n, v) => n + v, 0);

/** 아직 찍지 않은 점수 */
export const pointsLeft = (state: GameState, data: GameData): number =>
  Math.max(0, selfLevel(state, data) - 1 - spent(state.self));

/** 한 점마다의 효과를 점수만큼 */
export function pointEffects(def: SelfStatDef, points: number): Effect[] {
  if (points <= 0) return [];
  return def.per.map((e): Effect => {
    if ('add' in e) return { stat: e.stat, add: Math.min(e.cap ?? Infinity, e.add * points) };
    return { stat: e.stat, mul: 1 + Math.min(e.cap ?? Infinity, e.mul * points) };
  });
}

/** 지금 가진 재주 */
export const talentsOf = (state: GameState, def: SelfStatDef): TalentDef[] =>
  def.talents.filter((t) => state.self.points[def.id] >= t.at);

export function selfEffects(state: GameState, data: GameData): Effect[] {
  return data.level.stats.flatMap((def) => [
    ...pointEffects(def, state.self.points[def.id]),
    ...talentsOf(state, def).flatMap((t) => t.effects),
  ]);
}

/** 스탯으로만 정해지는 능력치(기본값 0에 더하는 것). 다른 능력치를 다 셈하지 않는다 */
export function selfStat(state: GameState, data: GameData, statId: string): number {
  return selfEffects(state, data).reduce(
    (n, e) => (e.stat === statId && 'add' in e ? n + e.add : n),
    0,
  );
}

/** 남은 점수를 가장 낮은 스탯부터 고르게 찍는다 */
export function autoSpend(draft: GameState, data: GameData): void {
  const { points } = draft.self;
  for (let left = pointsLeft(draft, data); left > 0; left--) {
    const low = data.level.stats.reduce((a, b) => (points[b.id] < points[a.id] ? b : a));
    points[low.id] += 1;
  }
}

// ── 경험치 ──────────────────────────────────────────────────

/** 제 손으로 얻었다는 기록의 접두어. 사고판 것은 '처음 해 본 것'으로 치지 않는다 */
const HANDS_ON = ['caught.', 'mined.', 'harvested.', 'crafted.', 'looted.', 'gathered.', 'found.'];

const itemsMet = (stats: GameState['stats']): Set<string> => {
  const out = new Set<string>();
  for (const key of Object.keys(stats)) {
    const prefix = HANDS_ON.find((p) => key.startsWith(p));
    if (prefix && stats[key]! > 0) out.add(key.slice(prefix.length));
  }
  return out;
};

/** 이번 행동으로 처음 얻은 물건 수 */
function newItems(before: GameState, after: GameState): number {
  if (before.stats === after.stats) return 0;
  const fresh = Object.keys(after.stats).filter(
    (k) => before.stats[k] === undefined && HANDS_ON.some((p) => k.startsWith(p)),
  );
  if (fresh.length === 0) return 0;
  const known = itemsMet(before.stats);
  return [...itemsMet(after.stats)].filter((id) => !known.has(id)).length;
}

/**
 * 직접 한 판을 얼마나 잘했나(0~1). 요즘 이 자리에서 하던 만큼(최근 판들의 평균 값)이면 1이다.
 * 견줄 판이 없으면 1.
 */
function roundScore(
  before: GameState,
  data: GameData,
  e: Extract<GameEvent, { type: 'job/completed' }>,
): number {
  if (e.trip) return e.trip.lost ? 0 : 1;
  if (e.care) return e.care.score;
  const worth = (items: Iterable<readonly [string, number]>, money: number) => {
    let n = money;
    for (const [id, qty] of items) n += (data.itemById[id]?.basePrice ?? 0) * qty;
    return n;
  };
  // 펫이 보탠 몫은 내 솜씨가 아니고, 최근 판들의 기록에도 없다(M8-08e)
  const help = e.help ?? [];
  const got =
    worth(
      e.items.map((i) => [i.itemId, i.qty] as const),
      e.money ?? 0,
    ) -
    worth(
      help.flatMap((h) => h.items.map((i) => [i.itemId, i.qty] as const)),
      help.reduce((n, h) => n + h.money, 0),
    );
  if (got <= 0) return 0;
  const recent = before.jobs.recent[`${e.jobId}/${e.zoneId}`] ?? [];
  if (recent.length === 0) return 1;
  const usual =
    recent.reduce((n, r) => n + worth(Object.entries(r.items), r.money), 0) / recent.length;
  return usual > 0 ? Math.min(1, got / usual) : 1;
}

/** 이번 행동으로 얻는 경험치 */
export function xpFrom(
  before: GameState,
  after: GameState,
  data: GameData,
  events: readonly GameEvent[],
): number {
  const { xp } = data.level;
  let n = 0;
  for (const e of events) {
    if (e.type === 'job/completed') {
      if (e.quick) n += xp.quick;
      else {
        const [low, high] = xp.round;
        n += Math.round(low + (high - low) * roundScore(before, data, e));
        const won = e.trip?.won ? 1 : 0;
        const key = 'explore.fights';
        const fights = (after.stats[key] ?? 0) - (before.stats[key] ?? 0);
        n += (fights - won) * xp.fight + won * xp.boss;
        n += (e.met ?? []).filter((m) => m.friend).length * xp.first;
      }
    } else if (e.type === 'abyss/cleared') n += floorXp(e.floor);
    else if (e.type === 'cart/finished') n += e.done ? xp.happening : 0;
    else if (e.type === 'tavern/finished') n += e.hits > 0 ? xp.happening : 0;
    else if (e.type === 'grove/gathered') n += xp.happening;
    else if (e.type === 'auction/finished') n += e.gain > 0 ? xp.happening : 0;
    else if (e.type === 'feud/finished') n += e.season ? xp.boss : e.won ? xp.happening : 0;
    else if (e.type === 'fair/finished') n += e.won ? xp.boss : xp.happening;
    else if (
      e.type === 'inn/finished' ||
      e.type === 'card/finished' ||
      e.type === 'watch/finished' ||
      e.type === 'wander/finished' ||
      e.type === 'ring/finished' ||
      e.type === 'lord/finished'
    )
      n += e.first ? xp.boss : e.won ? xp.happening : 0;
    else if (e.type === 'field/fought' && e.rank) {
      // 싸움 한 번 몫(fight)은 돌아왔을 때 다른 싸움과 함께 센다
      if (e.outcome === 'won') n += xp[e.rank] - xp.fight;
    } else if (e.type === 'quest/delivered') {
      const order = data.gradeById[before.player.gradeId]?.order ?? 1;
      n += Math.min(xp.quest.max, xp.quest.base + xp.quest.perGrade * (order - 1));
    } else if (
      (e.type === 'gear/gemmed' && e.fresh) ||
      // 내 요리는 지우고 다시 지을 수 있으니 처음 쓰는 재료가 있을 때만 친다
      (e.type === 'cook/made' &&
        e.fresh &&
        (!data.cooking.own.items.includes(e.itemId) ||
          after.kitchen.tasted.length > before.kitchen.tasted.length)) ||
      (e.type === 'field/secret-taken' && e.first)
    )
      n += xp.first;
  }
  // 오늘의 일은 그날 처음 손댄 때 한 번
  if (
    after.happening.id === before.happening.id &&
    before.happening.done.length === 0 &&
    after.happening.done.length > 0
  )
    n += xp.happening;
  return n + newItems(before, after) * xp.first;
}
