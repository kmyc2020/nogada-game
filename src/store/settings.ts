/** 기기별 설정(저장과 별개, 내보내기에 포함하지 않는다) */
import { SETTINGS_KEY, type KeyValueStore } from './storage';

export interface Settings {
  /** 마지막으로 저장을 내보낸 실제 시각(ms) */
  lastExportAt?: number;
}

export function readSettings(store: KeyValueStore): Settings {
  try {
    const raw = JSON.parse(store.getItem(SETTINGS_KEY) ?? '{}') as unknown;
    if (typeof raw !== 'object' || raw === null) return {};
    const lastExportAt = (raw as { lastExportAt?: unknown }).lastExportAt;
    return typeof lastExportAt === 'number' && Number.isFinite(lastExportAt)
      ? { lastExportAt }
      : {};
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
