import '../core/reducerLate';
import { describe, expect, it, vi } from 'vitest';
import { makeSaveFile, saveFileToJson } from '../core/save';
import { createInitialState, type GameState } from '../core/state';
import { getGameData } from '../data';
import { createAutosaver, type AutosaveEnv } from './autosave';
import { createGameStore } from './gameStore';
import {
  backupKey,
  createMemoryStore,
  probeStorage,
  readBackups,
  readMainSave,
  rotateBackups,
  SAVE_KEY,
  writeSave,
  type KeyValueStore,
} from './storage';

const data = getGameData();
const newState = (seed = 'store'): GameState => {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.inventory.push({ itemId: 'fish.goby', qty: 10, age: 0, quality: 0 });
  return s;
};

/** 가짜 타이머·이벤트 환경 */
function fakeEnv() {
  const leave = new Set<() => void>();
  const env: AutosaveEnv = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    onLeave: (listener) => {
      leave.add(listener);
      return () => leave.delete(listener);
    },
  };
  return { env, leave: () => leave.forEach((l) => l()), listeners: leave };
}

describe('저장 슬롯', () => {
  it('키는 nogada-game/ 접두어를 쓴다', () => {
    expect(SAVE_KEY).toBe('nogada-game/v1/save');
    expect(backupKey(2)).toBe('nogada-game/v1/backup/2');
  });

  it('쓰고 읽기 · 없음 · 손상', () => {
    const store = createMemoryStore();
    expect(readMainSave(store, data)).toEqual({ status: 'none' });
    const file = makeSaveFile(newState(), '0.1.0', 1);
    expect(writeSave(store, file)).toBe(true);
    expect(readMainSave(store, data)).toEqual({ status: 'ok', file });
    store.setItem(SAVE_KEY, '{"format":"nogada-save", 깨짐');
    expect(readMainSave(store, data)).toMatchObject({ status: 'corrupt' });
  });

  it('백업은 3개까지 돌아간다', () => {
    const store = createMemoryStore();
    for (let day = 1; day <= 5; day++) {
      const s = newState();
      s.clock.day = day;
      rotateBackups(store);
      writeSave(store, makeSaveFile(s, '0', day));
    }
    const days = readBackups(store, data).map((b) =>
      b.result.ok ? b.result.file.state.clock.day : -1,
    );
    expect(days).toEqual([4, 3, 2]);
    expect(readMainSave(store, data)).toMatchObject({
      status: 'ok',
      file: { state: { clock: { day: 5 } } },
    });
  });

  it('저장소를 쓸 수 없는 환경을 감지한다', () => {
    const broken: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(probeStorage(broken)).toBe(false);
    expect(probeStorage(undefined)).toBe(false);
    expect(probeStorage(createMemoryStore())).toBe(true);
    expect(writeSave(broken, makeSaveFile(newState(), '0', 0))).toBe(false);
  });
});

describe('자동 저장 시점', () => {
  it('1초 안의 변경은 한 번으로 묶고, 화면을 떠나면 바로 쓴다', () => {
    vi.useFakeTimers();
    try {
      const { env, leave } = fakeEnv();
      const save = vi.fn();
      const autosaver = createAutosaver(save, env, 1000);
      autosaver.schedule();
      vi.advanceTimersByTime(500);
      autosaver.schedule();
      vi.advanceTimersByTime(999);
      expect(save).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(save).toHaveBeenCalledTimes(1);

      autosaver.schedule();
      leave();
      expect(save).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(2000);
      expect(save).toHaveBeenCalledTimes(2);

      leave(); // 대기 중인 저장이 없으면 아무것도 안 한다
      expect(save).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('게임 저장소', () => {
  function setup() {
    vi.useFakeTimers();
    const store = createMemoryStore();
    const fake = fakeEnv();
    let now = 1000;
    const game = createGameStore(data, newState(), {
      store,
      env: fake.env,
      appVersion: '0.1.0',
      now: () => now++,
    });
    return { store, game, ...fake };
  }

  it('행동 뒤 1초 뒤에 저장하고, 저장된 내용은 현재 상태와 같다', () => {
    const { store, game } = setup();
    try {
      game.dispatch({ type: 'market/sell', itemId: 'fish.goby', age: 0, qty: 2 });
      expect(store.getItem(SAVE_KEY)).toBeNull();
      vi.advanceTimersByTime(1000);
      const saved = readMainSave(store, data);
      expect(saved.status === 'ok' && saved.file.state).toEqual(game.getState());
    } finally {
      vi.useRealTimers();
    }
  });

  it('잠자기(정산)는 이전 저장을 백업으로 돌리고 바로 저장한다', () => {
    const { store, game } = setup();
    try {
      game.dispatch({ type: 'market/sell', itemId: 'fish.goby', age: 0, qty: 2 });
      game.dispatch({ type: 'day/sleep' });
      // 판매 직후 상태(1일)가 백업 0, 정산 결과(2일)가 현재 저장
      const backups = readBackups(store, data);
      expect(backups[0]?.result).toMatchObject({
        ok: true,
        file: { state: { clock: { day: 1 } } },
      });
      expect(readMainSave(store, data)).toMatchObject({ file: { state: { clock: { day: 2 } } } });
    } finally {
      vi.useRealTimers();
    }
  });

  it('상태 교체(불러오기·새 게임)는 현재 저장을 백업하고 바로 저장한다', () => {
    const { store, game } = setup();
    try {
      game.dispatch({ type: 'day/sleep' });
      const other = newState('other');
      game.replaceState(other);
      expect(game.getState()).toBe(other);
      expect(readMainSave(store, data)).toMatchObject({
        file: { state: { meta: { seed: 'other' } } },
      });
      expect(readBackups(store, data)[0]?.result).toMatchObject({
        file: { state: { meta: { seed: 'store' } } },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('구독자는 변경·이벤트를 받고, 거부된 액션은 저장을 예약하지 않는다', () => {
    const { store, game } = setup();
    try {
      const seen: string[] = [];
      const off = game.subscribe((_, events) => seen.push(events.map((e) => e.type).join(',')));
      game.dispatch({ type: 'bank/withdraw', amount: 5 });
      vi.advanceTimersByTime(2000);
      expect(store.getItem(SAVE_KEY)).toBeNull();
      game.dispatch({ type: 'bank/deposit', amount: 100 });
      off();
      game.dispatch({ type: 'bank/deposit', amount: 1 });
      expect(seen).toEqual(['action/rejected', 'bank/deposited']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('dispose는 대기 중인 저장을 쓰고 이벤트 등록을 푼다', () => {
    const { store, game, listeners } = setup();
    try {
      game.dispatch({ type: 'bank/deposit', amount: 50 });
      game.dispose();
      expect(store.getItem(SAVE_KEY)).not.toBeNull();
      expect(listeners.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('저장 파일 내보내기용 JSON은 다시 읽을 수 있다', () => {
    const { game } = setup();
    try {
      const text = saveFileToJson(game.toSaveFile());
      expect(JSON.parse(text).state).toEqual(game.getState());
    } finally {
      vi.useRealTimers();
    }
  });
});
