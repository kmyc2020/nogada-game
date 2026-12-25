import '../core/reducerLate';
import { describe, expect, it } from 'vitest';
import { makeSaveFile } from '../core/save';
import { createInitialState } from '../core/state';
import { getGameData } from '../data';
import { bootGame } from './boot';
import {
  addSlot,
  deleteSlot,
  freeSlot,
  lastSlot,
  listSlots,
  readSlot,
  renameSlot,
  setLastSlot,
  slotName,
  slotStore,
  SLOT_COUNT,
  SLOTS_KEY,
  usedSlots,
} from './slots';
import {
  backupKey,
  createMemoryStore,
  readBackups,
  readMainSave,
  rotateBackups,
  SAVE_KEY,
  SETTINGS_KEY,
  writeSave,
  type KeyValueStore,
} from './storage';

const data = getGameData();
const fileOf = (day: number, savedAt = day) => {
  const s = structuredClone(createInitialState(data, { seed: `slot${day}`, now: 0 }));
  s.clock.day = day;
  return makeSaveFile(s, '1.0.0', savedAt);
};
const dayOf = (store: KeyValueStore, slot: number) => {
  const main = readMainSave(slotStore(store, slot), data);
  return main.status === 'ok' ? main.file.state.clock.day : main.status;
};
const boot = (store: KeyValueStore, slot: number) => {
  const result = bootGame({
    data,
    store: slotStore(store, slot),
    env: { setTimeout: () => 0, clearTimeout: () => {}, onLeave: () => () => {} },
    appVersion: '1.0.0',
    now: () => 5,
    randomSeed: () => 7,
  });
  if (result.kind !== 'ready') throw new Error('저장을 못 읽음');
  return result;
};

describe('저장 칸', () => {
  it('칸이 생기기 전의 저장은 옮기지 않아도 1번 칸이고, 이어 할 칸이다', () => {
    const store = createMemoryStore();
    writeSave(store, fileOf(40));
    expect(usedSlots(store)).toEqual([1]);
    expect(lastSlot(store)).toBe(1);
    expect(dayOf(store, 1)).toBe(40);
    expect(boot(store, 1).source).toBe('loaded');
  });

  it('새 칸에서 새로 시작하고 며칠을 지내도 다른 칸의 저장과 백업은 한 글자도 안 바뀐다', () => {
    const store = createMemoryStore();
    writeSave(store, fileOf(40));
    rotateBackups(store);
    const before = [store.getItem(SAVE_KEY), store.getItem(backupKey(0))];
    const slot = freeSlot(store)!;
    expect(slot).toBe(2);
    const { game, source } = boot(store, slot);
    expect(source).toBe('new');
    for (let i = 0; i < 4; i++) game.dispatch({ type: 'day/sleep' });
    expect(dayOf(store, 2)).toBe(5);
    expect(readBackups(slotStore(store, 2), data)).toHaveLength(3);
    expect([store.getItem(SAVE_KEY), store.getItem(backupKey(0))]).toEqual(before);
    expect(store.getItem(backupKey(1))).toBeNull();
  });

  it('기기 설정은 칸마다 따로 두지 않고, 키는 모두 접두어를 쓴다', () => {
    const store = createMemoryStore();
    slotStore(store, 3).setItem(SETTINGS_KEY, '{"a":1}');
    slotStore(store, 3).setItem(SAVE_KEY, 'x');
    renameSlot(store, 3, '이름');
    expect(slotStore(store, 1).getItem(SETTINGS_KEY)).toBe('{"a":1}');
    expect(Object.keys(store.dump()).every((k) => k.startsWith('nogada-game/'))).toBe(true);
  });

  it('마지막에 하던 칸을 기억하고, 그 칸을 지우면 남은 칸으로 간다', () => {
    const store = createMemoryStore();
    writeSave(store, fileOf(3));
    expect(addSlot(store, fileOf(9))).toBe(2);
    setLastSlot(store, 2);
    expect(lastSlot(store)).toBe(2);
    rotateBackups(slotStore(store, 2));
    renameSlot(store, 2, '둘째');
    deleteSlot(store, 2);
    expect(lastSlot(store)).toBe(1);
    expect(slotName(store, 2)).toBeNull();
    expect(Object.keys(store.dump()).filter((k) => k.includes('slot/2'))).toEqual([]);
  });

  it('목록은 최근에 저장한 것부터, 못 읽는 칸은 맨 뒤에 보인다', () => {
    const store = createMemoryStore();
    writeSave(store, fileOf(3, 100));
    addSlot(store, fileOf(9, 300), '  범 키우는 판  ');
    addSlot(store, fileOf(5, 200));
    slotStore(store, 4).setItem(SAVE_KEY, 'NG1.broken');
    const list = listSlots(store, data);
    expect(list.map((e) => e.slot)).toEqual([2, 3, 1, 4]);
    expect(list[0]!.name).toBe('범 키우는 판');
    expect(list[3]!.main.status).toBe('corrupt');
    expect(readSlot(store, data, 5)).toBeNull();
  });

  it('칸이 다 차면 더 넣지 않는다', () => {
    const store = createMemoryStore();
    for (let i = 1; i <= SLOT_COUNT; i++) expect(addSlot(store, fileOf(i))).toBe(i);
    expect(freeSlot(store)).toBeNull();
    expect(addSlot(store, fileOf(99))).toBeNull();
    expect(dayOf(store, 1)).toBe(1);
  });

  it('이름표가 깨져 있어도 저장은 그대로 열린다', () => {
    const store = createMemoryStore({ [SLOTS_KEY]: '{깨짐' });
    writeSave(store, fileOf(3));
    expect(lastSlot(store)).toBe(1);
    store.setItem(SLOTS_KEY, '{"last":99,"names":{"1":5}}');
    expect([lastSlot(store), slotName(store, 1)]).toEqual([1, null]);
  });

  it('자리가 모자라면 다른 칸의 오래된 백업을 비워서라도 하던 저장을 쓴다', () => {
    const inner = createMemoryStore();
    const size = () => Object.values(inner.dump()).reduce((n, v) => n + v.length, 0);
    const one = JSON.stringify(fileOf(1)).length;
    /** 저장 다섯 개쯤 들어가는 저장소 */
    const store: KeyValueStore = {
      ...inner,
      setItem(key, value) {
        if (size() - (inner.getItem(key)?.length ?? 0) + value.length > one * 5.4)
          throw new Error('QuotaExceededError');
        inner.setItem(key, value);
      },
    };
    writeSave(store, fileOf(10));
    for (let i = 0; i < 3; i++) rotateBackups(store);
    expect(readBackups(store, data)).toHaveLength(3);
    // 가져오기는 남의 백업을 밀어내지 않고 못 넣는다고 알린다
    expect(addSlot(store, fileOf(20))).toBe(2);
    expect(addSlot(store, fileOf(21))).toBeNull();
    expect(readBackups(store, data)).toHaveLength(3);
    // 하던 저장은 꼭 쓴다
    expect(writeSave(slotStore(store, 3), fileOf(30))).toBe(true);
    expect(dayOf(store, 3)).toBe(30);
    expect(dayOf(store, 1)).toBe(10);
    expect(dayOf(store, 2)).toBe(20);
    expect(readBackups(store, data).map((b) => b.index)).toEqual([0, 1]);
  });
});
