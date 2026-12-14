/**
 * 게임 시작: 저장을 불러오고, 없으면 새 게임을 만들고, 손상됐으면 복구를 기다린다.
 * 브라우저 의존(저장소·시각·난수)은 주입받는다.
 */
import { seedToString } from '../core/rng';
import type { LoadResult } from '../core/save';
import { createInitialState, type GameState } from '../core/state';
import type { GameData } from '../data';
import type { AutosaveEnv } from './autosave';
import { createGameStore, type GameStore } from './gameStore';
import {
  createMemoryStore,
  probeStorage,
  readBackups,
  readMainSave,
  type BackupEntry,
  type KeyValueStore,
} from './storage';

export interface BootDeps {
  data: GameData;
  /** 없거나 쓸 수 없으면 메모리 저장소로 진행하고 경고한다 */
  store: KeyValueStore | undefined;
  env: AutosaveEnv;
  appVersion: string;
  now(): number;
  /** 새 게임 시드용 난수(0 이상 2^32 미만 정수) */
  randomSeed(): number;
}

export type BootResult =
  | {
      kind: 'ready';
      game: GameStore;
      source: 'loaded' | 'new';
      /** false면 저장되지 않는 환경(시크릿 모드 등) */
      storageOk: boolean;
      /** 실제로 쓰는 저장소(저장소를 못 쓰면 메모리 저장소) */
      store: KeyValueStore;
    }
  | {
      kind: 'corrupt';
      error: Exclude<LoadResult, { ok: true }>;
      backups: BackupEntry[];
      /** 복구 방법을 고른 뒤 게임을 시작한다(손상된 저장은 그때 백업으로 밀려난다) */
      start(state: GameState): BootResult & { kind: 'ready' };
    };

export function newGameState(deps: Pick<BootDeps, 'data' | 'now' | 'randomSeed'>): GameState {
  return createInitialState(deps.data, {
    seed: seedToString(deps.randomSeed()),
    now: deps.now(),
  });
}

export function bootGame(deps: BootDeps): BootResult {
  const storageOk = probeStorage(deps.store);
  const store = storageOk && deps.store ? deps.store : createMemoryStore();
  const persistence = {
    store,
    env: deps.env,
    appVersion: deps.appVersion,
    now: deps.now,
  };
  const ready = (state: GameState, source: 'loaded' | 'new') =>
    ({
      kind: 'ready',
      game: createGameStore(deps.data, state, persistence),
      source,
      storageOk,
      store,
    }) as const;

  const main = readMainSave(store, deps.data);
  if (main.status === 'ok') return ready(main.file.state, 'loaded');
  if (main.status === 'none') {
    const result = ready(newGameState(deps), 'new');
    result.game.replaceState(result.game.getState()); // 새 게임을 바로 저장
    return result;
  }
  return {
    kind: 'corrupt',
    error: main.error,
    backups: readBackups(store, deps.data),
    start(state) {
      const result = ready(state, 'loaded');
      // 손상된 저장을 백업으로 밀어내고 고른 상태를 저장한다
      result.game.replaceState(state);
      return result;
    },
  };
}
