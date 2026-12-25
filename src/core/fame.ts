/**
 * 분야 명성과 비법 행위 (M8-07d, LOOP §4).
 * 숙련이 손이라면 명성은 이름이다. 판을 되풀이하는 것으로는 오르지 않고 자랑거리(처음 얻은 귀한 것,
 * 좋은 품질, 그 분야의 의뢰, 우두머리)로만 오른다. 내려가지 않는다.
 */
import type { FameField, GameData, Rarity } from '../data';
import type { GameEvent } from './events';
import { rarityOf } from './rarity';
import type { GameState } from './state';

export interface FameState {
  /** 분야 ID → 명성 */
  points: Record<string, number>;
  /** 자랑해 본 것(물건 ID, 만든 것은 `물건 ID@등급`) */
  seen: Record<string, true>;
}
export const NEW_FAME: FameState = { points: {}, seen: {} };

export const fameOf = (state: GameState, fieldId: string): number =>
  state.fame.points[fieldId] ?? 0;

/** 명성의 단(0 = 아직 이름이 없음 … 4) */
export const fameTierFor = (data: GameData, points: number): number =>
  data.fame.tiers.filter((t) => points >= t.min).length;

export const fameTier = (state: GameState, data: GameData, fieldId: string): number =>
  fameTierFor(data, fameOf(state, fieldId));

/** '소문난 어부'처럼 부르는 이름. 아직 이름이 없으면 null */
export function fameTitle(data: GameData, field: FameField, tier: number): string | null {
  return data.fame.tiers[tier - 1]?.title.replace('{0}', field.name) ?? null;
}

/** 그 노가다의 비법 행위를 할 수 있는지. tier = 몇째 단의 것인지 */
export function hasTrick(state: GameState, data: GameData, jobId: string, tier = 1): boolean {
  const field = data.fameByJob[jobId];
  return !!field && fameTier(state, data, field.id) >= tier;
}

/** 요리는 노가다가 아니라 따로 묻는다 */
export const cookTier = (state: GameState, data: GameData): number => {
  const field = data.fameByCategory[MEAL];
  return field ? fameTier(state, data, field.id) : 0;
};
export const canSwap = (state: GameState, data: GameData): boolean => cookTier(state, data) > 0;
const MEAL = 'meal';

export interface FameGain {
  field: string;
  points: number;
}

/** 이번 행동의 자랑거리. fresh = 처음 얻은 것(seen에 적을 열쇠) */
interface Boast {
  field: string;
  points: number;
  fresh?: string;
}

function boastsOf(state: GameState, data: GameData, events: readonly GameEvent[]): Boast[] {
  const { points, fineQuality } = data.fame;
  const out: Boast[] = [];
  const seen = new Set(Object.keys(state.fame.seen));
  const show = (field: string | undefined, key: string, grade: Rarity | null) => {
    if (!field || !grade) return;
    if (seen.has(key)) out.push({ field, points: points.again[grade] });
    else {
      seen.add(key);
      out.push({ field, points: points.first[grade], fresh: key });
    }
  };
  for (const e of events) {
    if (e.type === 'job/completed') {
      const field = data.fameByJob[e.jobId]?.id;
      if (!field) continue;
      for (const f of e.finds ?? [])
        show(
          field,
          f.grade === rarityOf(data, f.itemId) ? f.itemId : `${f.itemId}@${f.grade}`,
          f.grade,
        );
      if ((e.quality ?? 0) >= fineQuality) out.push({ field, points: points.fine });
      if (e.trip?.won) out.push({ field, points: points.boss });
    } else if (e.type === 'field/fought' && e.rank) {
      const field = data.fameByJob[data.jobs.explore.id]?.id;
      if (field && e.outcome === 'won') out.push({ field, points: points[e.rank] });
    } else if (e.type === 'farm/harvested') {
      const field = data.fameByJob[data.jobs.farmcare.id]?.id;
      for (const f of e.finds ?? []) show(field, f.itemId, f.grade);
    } else if (e.type === 'cook/made') {
      const grade = data.cooking.tiers[e.tier]?.rarity ?? null;
      show(data.fameByCategory[MEAL]?.id, `${e.itemId}@${grade}`, grade);
    }
  }
  return out;
}

/** 그 의뢰가 어느 분야의 일인지 */
export const fieldOfItem = (data: GameData, itemId: string): FameField | undefined =>
  data.fameByCategory[data.itemById[itemId]?.category ?? ''];

/**
 * 이번 행동으로 오른 명성을 더한다(초안을 바꾼다). 처음이 아닌 자랑은 분야마다 하루 한도가 있다.
 * delivered = 이번에 납품한 의뢰의 물건
 */
export function gainFame(
  draft: GameState,
  data: GameData,
  events: readonly GameEvent[],
  delivered: string | null,
): FameGain[] {
  const gains = new Map<string, number>();
  const add = (field: string, n: number) => {
    if (n <= 0) return;
    draft.fame.points[field] = fameOf(draft, field) + n;
    gains.set(field, (gains.get(field) ?? 0) + n);
  };
  for (const b of boastsOf(draft, data, events)) {
    if (b.fresh) {
      draft.fame.seen[b.fresh] = true;
      add(b.field, b.points);
      continue;
    }
    const today = draft.today.fame[b.field] ?? 0;
    const n = Math.min(b.points, data.fame.repeatPerDay - today);
    if (n <= 0) continue;
    draft.today.fame[b.field] = today + n;
    add(b.field, n);
  }
  for (const e of events)
    if (
      e.type === 'fair/finished' ||
      e.type === 'inn/finished' ||
      e.type === 'wander/finished' ||
      e.type === 'tavern/finished'
    )
      add(e.field, e.fame);
  const field = delivered && fieldOfItem(data, delivered);
  if (field) add(field.id, data.fame.points.quest);
  return [...gains].map(([id, points]) => ({ field: id, points }));
}
