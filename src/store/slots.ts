/**
 * 저장 칸 여러 개(M9-01). 1번 칸은 예전부터 쓰던 자리(`v1/save`) 그대로이고, 나머지는 `v1/slot/<번호>/…`에 둔다.
 * 게임은 `slotStore`가 돌려준 저장소만 보므로 어느 칸을 하고 있는지 모른다(저장·백업 코드는 하나).
 */
import type { SaveFile } from '../core/save';
import type { GameData } from '../data';
import {
  BACKUP_COUNT,
  backupKey,
  clearSaves,
  KEY_PREFIX,
  readMainSave,
  SAVE_KEY,
  writeSave,
  type KeyValueStore,
  type MainSaveStatus,
} from './storage';

/** 아이폰의 저장 한도(약 250만 자) 안에 백업까지 들어가는 수 */
export const SLOT_COUNT = 6;
export const NAME_MAX = 16;
export const SLOTS_KEY = `${KEY_PREFIX}v1/slots`;

const V1 = `${KEY_PREFIX}v1/`;
const ALL = Array.from({ length: SLOT_COUNT }, (_, i) => i + 1);
const keyIn = (slot: number, key: string) =>
  slot === 1 || !key.startsWith(V1) ? key : `${V1}slot/${slot}/${key.slice(V1.length)}`;

/** 그 칸만 보이는 저장소. 기기 설정처럼 칸과 상관없는 것은 함께 쓴다 */
export function slotStore(store: KeyValueStore, slot: number): KeyValueStore {
  /** 자리가 모자라면 버려도 되는 순서: 다른 칸의 오래된 백업부터, 끝으로 이 칸의 백업 */
  const spare = () => {
    const old = Array.from({ length: BACKUP_COUNT }, (_, i) => backupKey(BACKUP_COUNT - 1 - i));
    const others = old.flatMap((key) => ALL.filter((s) => s !== slot).map((s) => keyIn(s, key)));
    return [...others, ...old.map((key) => keyIn(slot, key))];
  };
  return {
    getItem: (key) => store.getItem(keyIn(slot, key)),
    removeItem: (key) => store.removeItem(keyIn(slot, key)),
    setItem(key, value) {
      const at = keyIn(slot, key);
      try {
        store.setItem(at, value);
        return;
      } catch (error) {
        // 백업은 하던 저장보다 덜 귀하다. 백업끼리는 밀어내지 않는다
        if (key !== SAVE_KEY) throw error;
      }
      for (const old of spare()) {
        if (store.getItem(old) === null) continue;
        store.removeItem(old);
        try {
          store.setItem(at, value);
          return;
        } catch {
          // 하나 더 비워 본다
        }
      }
      throw new Error('저장할 자리가 없습니다');
    },
  };
}

interface SlotIndex {
  /** 마지막으로 하던 칸 */
  last: number;
  names: Record<string, string>;
}

function readIndex(store: KeyValueStore): SlotIndex {
  const out: SlotIndex = { last: 1, names: {} };
  try {
    const raw = JSON.parse(store.getItem(SLOTS_KEY) ?? '{}') as Partial<SlotIndex> | null;
    if (ALL.includes(raw?.last as number)) out.last = raw!.last!;
    for (const slot of ALL) {
      const name = raw?.names?.[slot];
      if (typeof name === 'string' && name) out.names[slot] = name.slice(0, NAME_MAX);
    }
  } catch {
    // 이름표가 깨져도 저장은 그대로 쓸 수 있다
  }
  return out;
}

function writeIndex(store: KeyValueStore, index: SlotIndex): void {
  try {
    store.setItem(SLOTS_KEY, JSON.stringify(index));
  } catch {
    // 이름을 못 적어도 저장은 그대로다
  }
}

export const isUsed = (store: KeyValueStore, slot: number) =>
  store.getItem(keyIn(slot, SAVE_KEY)) !== null;
export const usedSlots = (store: KeyValueStore) => ALL.filter((s) => isUsed(store, s));
/** 비어 있는 첫 칸. 모두 찼으면 null */
export const freeSlot = (store: KeyValueStore) => ALL.find((s) => !isUsed(store, s)) ?? null;

/** 이어 할 칸: 마지막에 하던 칸, 그것이 없어졌으면 남은 첫 칸 */
export function lastSlot(store: KeyValueStore): number {
  const { last } = readIndex(store);
  return isUsed(store, last) ? last : (usedSlots(store)[0] ?? 1);
}
export const setLastSlot = (store: KeyValueStore, slot: number) =>
  writeIndex(store, { ...readIndex(store), last: slot });

/** 지어 준 이름. 없으면 null */
export const slotName = (store: KeyValueStore, slot: number) =>
  readIndex(store).names[slot] ?? null;
/** 빈 이름이면 원래 이름으로 돌아간다 */
export function renameSlot(store: KeyValueStore, slot: number, name: string): void {
  const index = readIndex(store);
  const next = name.trim().slice(0, NAME_MAX);
  if (next) index.names[slot] = next;
  else delete index.names[slot];
  writeIndex(store, index);
}

export interface SlotEntry {
  slot: number;
  name: string | null;
  main: Exclude<MainSaveStatus, { status: 'none' }>;
}

export function readSlot(store: KeyValueStore, data: GameData, slot: number): SlotEntry | null {
  const main = readMainSave(slotStore(store, slot), data);
  return main.status === 'none' ? null : { slot, name: slotName(store, slot), main };
}

/** 가장 최근에 저장한 것부터. 읽지 못하는 칸은 맨 뒤 */
export function listSlots(store: KeyValueStore, data: GameData): SlotEntry[] {
  const at = (e: SlotEntry) => (e.main.status === 'ok' ? e.main.file.savedAt : -1);
  return ALL.flatMap((s) => readSlot(store, data, s) ?? []).sort((a, b) => at(b) - at(a));
}

/** 저장과 그 백업·이름까지 지운다 */
export function deleteSlot(store: KeyValueStore, slot: number): void {
  clearSaves(slotStore(store, slot));
  renameSlot(store, slot, '');
}

/** 빈 칸에 저장을 넣는다(가져오기). 빈 칸이나 자리가 없으면 null */
export function addSlot(store: KeyValueStore, file: SaveFile, name = ''): number | null {
  const slot = freeSlot(store);
  if (slot === null) return null;
  // 다른 칸의 백업을 밀어내지 않게 바로 쓴다
  const into: KeyValueStore = {
    getItem: (key) => store.getItem(keyIn(slot, key)),
    setItem: (key, value) => store.setItem(keyIn(slot, key), value),
    removeItem: (key) => store.removeItem(keyIn(slot, key)),
  };
  if (!writeSave(into, file)) return null;
  renameSlot(store, slot, name);
  return slot;
}
