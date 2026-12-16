/** 기기별 설정(저장과 별개, 내보내기에 포함하지 않는다) */
import type { HaggleLotKey } from '../core/jobs/haggle';
import { SETTINGS_KEY, type KeyValueStore } from './storage';

export interface Settings {
  /** 마지막으로 저장을 내보낸 실제 시각(ms) */
  lastExportAt?: number;
  /** 좌판 흥정에서 마지막으로 고른 진열(새로고침 뒤 같은 판을 이어 할 때도 쓴다) */
  haggleDisplay?: HaggleLotKey[];
  /** 낚시에서 마지막으로 고른 미끼(소모품 물건 ID, null = 미끼 없이) */
  fishingBait?: string | null;
}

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
    const { lastExportAt, haggleDisplay, fishingBait } = raw as Record<string, unknown>;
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
