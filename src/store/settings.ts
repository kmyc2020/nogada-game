/** 기기별 설정(저장과 별개, 내보내기에 포함하지 않는다) */
import type { HaggleLotKey } from '../core/jobs/haggle';
import { readComfort, type Comfort } from '../gfx/comfort';
import { SETTINGS_KEY, type KeyValueStore } from './storage';

export interface Settings {
  /** 마지막으로 저장을 내보낸 실제 시각(ms) */
  lastExportAt?: number;
  /** 좌판 흥정에서 마지막으로 고른 진열(새로고침 뒤 같은 판을 이어 할 때도 쓴다) */
  haggleDisplay?: HaggleLotKey[];
  /** 낚시에서 마지막으로 고른 미끼(소모품 물건 ID, null = 미끼 없이) */
  fishingBait?: string | null;
  /** 탐험에서 마지막으로 챙긴 것(먹을 것 ID·화약 수·출발한 갈림길) */
  explorePack?: ExplorePack;
  /** 시작 전 안내를 이미 본 노가다 ID(M2-15) */
  seenGuides?: string[];
  /** 조합 사전에 별표 해 둔 것(M8-07f) */
  comboStars?: string[];
  /** 보기·조작 편의(M7-04) */
  comfort?: Comfort;
}

export interface ExplorePack {
  foods: string[];
  bombs: number;
  start: number;
}

const isPack = (x: unknown): x is ExplorePack => {
  const p = x as Partial<ExplorePack> | null;
  return (
    typeof p === 'object' &&
    p !== null &&
    Array.isArray(p.foods) &&
    p.foods.every((f) => typeof f === 'string') &&
    Number.isInteger(p.bombs) &&
    Number.isInteger(p.start)
  );
};

const isLotKey = (x: unknown): x is HaggleLotKey =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as HaggleLotKey).itemId === 'string' &&
  Number.isInteger((x as HaggleLotKey).age) &&
  Number.isInteger((x as HaggleLotKey).quality);

export function readSettings(store: KeyValueStore): Settings {
  try {
    const raw = JSON.parse(store.getItem(SETTINGS_KEY) ?? '{}') as unknown;
    if (typeof raw !== 'object' || raw === null) return {};
    const {
      lastExportAt,
      haggleDisplay,
      fishingBait,
      seenGuides,
      explorePack,
      comfort,
      comboStars,
    } = raw as Record<string, unknown>;
    const out: Settings = {};
    if (typeof lastExportAt === 'number' && Number.isFinite(lastExportAt))
      out.lastExportAt = lastExportAt;
    if (Array.isArray(haggleDisplay) && haggleDisplay.every(isLotKey))
      out.haggleDisplay = haggleDisplay.map(({ itemId, age, quality }) => ({
        itemId,
        age,
        quality,
      }));
    if (fishingBait === null || typeof fishingBait === 'string') out.fishingBait = fishingBait;
    if (isPack(explorePack))
      out.explorePack = {
        foods: [...explorePack.foods],
        bombs: explorePack.bombs,
        start: explorePack.start,
      };
    if (Array.isArray(seenGuides) && seenGuides.every((x) => typeof x === 'string'))
      out.seenGuides = [...seenGuides];
    if (Array.isArray(comboStars) && comboStars.every((x) => typeof x === 'string'))
      out.comboStars = [...comboStars];
    if (comfort !== undefined) out.comfort = readComfort(comfort);
    return out;
  } catch {
    return {};
  }
}

export function writeSettings(store: KeyValueStore, patch: Partial<Settings>): Settings {
  const next = { ...readSettings(store), ...patch };
  try {
    store.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // 설정 저장 실패는 무시한다
  }
  return next;
}

/** 노가다 시작 전 안내를 이미 봤는지 */
export function hasSeenGuide(store: KeyValueStore, jobId: string): boolean {
  return readSettings(store).seenGuides?.includes(jobId) ?? false;
}

/** 노가다 시작 전 안내를 본 것으로 남긴다 */
export function markGuideSeen(store: KeyValueStore, jobId: string): void {
  const seen = readSettings(store).seenGuides ?? [];
  if (!seen.includes(jobId)) writeSettings(store, { seenGuides: [...seen, jobId] });
}
