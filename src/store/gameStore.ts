/**
 * 게임 상태 저장소: 상태 보관 → 액션 디스패치 → 구독자 알림 → 자동 저장.
 * UI(Preact 훅)는 M1-10에서 이 저장소에 연결한다.
 */
import type { Action } from '../core/actions';
import type { GameEvent } from '../core/events';
import { reduce } from '../core/reducerBase';
import { makeSaveFile, type SaveFile } from '../core/save';
import type { GameState } from '../core/state';
import type { GameData } from '../data';
import { createAutosaver, type AutosaveEnv } from './autosave';
import { rotateBackups, writeSave, type KeyValueStore } from './storage';

export interface PersistenceOptions {
  store: KeyValueStore;
  env: AutosaveEnv;
  appVersion: string;
  /** 실제 시각(ms) — 저장 파일의 savedAt */
  now(): number;
  /** 저장 실패(용량 초과 등) 알림 */
  onSaveError?(): void;
}

export interface GameStore {
  getState(): GameState;
  dispatch(action: Action): GameEvent[];
  /** 새 게임·불러오기·백업 복구로 상태를 통째로 바꾼다(현재 저장은 백업으로 돌린다) */
  replaceState(state: GameState): void;
  subscribe(listener: (state: GameState, events: readonly GameEvent[]) => void): () => void;
  /** 현재 상태의 저장 파일(내보내기용) */
  toSaveFile(): SaveFile;
  /** 대기 중인 자동 저장을 바로 쓴다 */
  flush(): void;
  dispose(): void;
}

export function createGameStore(
  data: GameData,
  initial: GameState,
  persistence?: PersistenceOptions,
): GameStore {
  let state = initial;
  const listeners = new Set<(state: GameState, events: readonly GameEvent[]) => void>();

  const toSaveFile = () =>
    makeSaveFile(state, persistence?.appVersion ?? '0.0.0', persistence?.now() ?? 0);
  const saveNow = () => {
    if (!persistence) return;
    if (!writeSave(persistence.store, toSaveFile())) persistence.onSaveError?.();
  };
  const autosaver = persistence ? createAutosaver(saveNow, persistence.env) : undefined;

  const notify = (events: readonly GameEvent[]) => {
    for (const listener of listeners) listener(state, events);
  };

  return {
    getState: () => state,
    dispatch(action) {
      const result = reduce(state, action, data);
      const changed = result.state !== state;
      const settled = result.events.some((e) => e.type === 'day/settled');
      if (settled && persistence) {
        // 정산 직전 저장을 백업으로 돌린 뒤 정산 결과를 바로 저장한다
        autosaver?.flushPending();
        rotateBackups(persistence.store);
      }
      state = result.state;
      if (changed) {
        if (settled) autosaver?.flush();
        else autosaver?.schedule();
      }
      if (changed || result.events.length > 0) notify(result.events);
      return result.events;
    },
    replaceState(next) {
      if (persistence) {
        autosaver?.flushPending();
        rotateBackups(persistence.store);
      }
      state = next;
      autosaver?.flush();
      notify([]);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    toSaveFile,
    flush: () => autosaver?.flushPending(),
    dispose: () => {
      autosaver?.dispose();
      listeners.clear();
    },
  };
}
