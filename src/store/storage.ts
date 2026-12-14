/**
 * localStorage 저장 슬롯 (PLAN §7.7).
 * 같은 출처(kmyc2020.github.io)를 다른 사이트와 공유하므로 키에 반드시 접두어를 붙인다.
 * 저장소는 인터페이스로 받아 테스트에서 메모리 저장소로 바꿀 수 있다.
 */
import type { GameData } from '../data';
import { readSaveText, saveFileToJson, type LoadResult, type SaveFile } from '../core/save';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const KEY_PREFIX = 'nogada-game/';
export const SAVE_KEY = `${KEY_PREFIX}v1/save`;
export const BACKUP_COUNT = 3;
export const backupKey = (index: number) => `${KEY_PREFIX}v1/backup/${index}`;
export const SETTINGS_KEY = `${KEY_PREFIX}settings`;

/** 저장소를 실제로 쓸 수 있는지(일부 시크릿 모드·용량 초과 감지) */
export function probeStorage(store: KeyValueStore | undefined): boolean {
  if (!store) return false;
  const key = `${KEY_PREFIX}probe`;
  try {
    store.setItem(key, '1');
    const ok = store.getItem(key) === '1';
    store.removeItem(key);
    return ok;
  } catch {
    return false;
  }
}

/** 현재 저장을 쓴다. 실패(용량 초과 등)하면 false */
export function writeSave(store: KeyValueStore, file: SaveFile): boolean {
  try {
    store.setItem(SAVE_KEY, saveFileToJson(file, false));
    return true;
  } catch {
    return false;
  }
}

export type MainSaveStatus =
  | { status: 'none' }
  | { status: 'ok'; file: SaveFile }
  | { status: 'corrupt'; error: Exclude<LoadResult, { ok: true }> };

export function readMainSave(store: KeyValueStore, data: GameData): MainSaveStatus {
  let text: string | null;
  try {
    text = store.getItem(SAVE_KEY);
  } catch {
    text = null;
  }
  if (text === null) return { status: 'none' };
  const result = readSaveText(text, data);
  return result.ok ? { status: 'ok', file: result.file } : { status: 'corrupt', error: result };
}

/**
 * 백업 돌리기: backup/1 → backup/2, backup/0 → backup/1, 현재 저장 → backup/0.
 * 하루 정산 직전과 불러오기로 교체하기 직전에 부른다.
 */
export function rotateBackups(store: KeyValueStore): void {
  try {
    const current = store.getItem(SAVE_KEY);
    if (current === null) return;
    for (let i = BACKUP_COUNT - 1; i > 0; i--) {
      const older = store.getItem(backupKey(i - 1));
      if (older === null) store.removeItem(backupKey(i));
      else store.setItem(backupKey(i), older);
    }
    store.setItem(backupKey(0), current);
  } catch {
    // 백업 실패는 현재 저장에 영향을 주지 않는다
  }
}

export interface BackupEntry {
  index: number;
  result: LoadResult;
}

/** 백업 목록(복구 화면용). 없는 칸은 빠진다 */
export function readBackups(store: KeyValueStore, data: GameData): BackupEntry[] {
  const out: BackupEntry[] = [];
  for (let i = 0; i < BACKUP_COUNT; i++) {
    let text: string | null = null;
    try {
      text = store.getItem(backupKey(i));
    } catch {
      text = null;
    }
    if (text !== null) out.push({ index: i, result: readSaveText(text, data) });
  }
  return out;
}

/** 모든 저장·백업을 지운다(설정은 남긴다) */
export function clearSaves(store: KeyValueStore): void {
  store.removeItem(SAVE_KEY);
  for (let i = 0; i < BACKUP_COUNT; i++) store.removeItem(backupKey(i));
}

/** 테스트·저장소를 못 쓰는 환경용 메모리 저장소 */
export function createMemoryStore(initial: Record<string, string> = {}): KeyValueStore & {
  dump(): Record<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    dump: () => Object.fromEntries(map),
  };
}
