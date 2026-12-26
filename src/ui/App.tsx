import { useEffect, useState } from 'preact/hooks';
import { isFreshStart, type GameState } from '../core/state';
import type { GameData } from '../data';
import { bootGame, newGameState, type BootDeps, type BootResult } from '../store/boot';
import { browserAutosaveEnv, browserStore, requestPersistentStorage } from '../store/browser';
import {
  addSlot,
  freeSlot,
  lastSlot,
  setLastSlot,
  slotName,
  slotStore,
  usedSlots,
} from '../store/slots';
import { probeStorage, SAVE_KEY, type KeyValueStore } from '../store/storage';
import { GameContext, type SlotActions } from '../store/useGame';
import { buildInfo } from './buildInfo';
import { ChunkWait, titleChunk } from './chunks';
import { close, parseHash } from './router';
import { RecoveryScreen } from './screens/RecoveryScreen';
import { text } from './text.ko';
import { Village } from './village/Village';
import { installTestHooks, isTestMode } from './testHooks';

function browserDeps(data: GameData): Omit<BootDeps, 'store'> {
  return {
    data,
    env: browserAutosaveEnv,
    appVersion: buildInfo.version,
    now: () => Date.now(),
    randomSeed: () => Math.floor(Math.random() * 2 ** 32),
  };
}

const inQuery = (name: string) => new URLSearchParams(location.search).has(name);

/** 새 게임이면 첫 5분(M9-72)부터 한다. E2E에서는 `intro`가 있을 때만 */
const startsStory = (state: GameState): boolean =>
  isFreshStart(state) && (!isTestMode() || inQuery('intro'));

/**
 * 시작 화면부터 열까(M9-01). 저장이 하나도 없으면 바로 새 게임, 장소를 가리키는 주소면 바로 그 앞이다.
 * 하나뿐인 저장이 깨졌으면 복구 화면이 먼저다. E2E에서는 `title`이 있을 때만
 */
export function opensTitle(store = usableStore()): boolean {
  if (!store || (isTestMode() && !inQuery('title'))) return false;
  if (parseHash(location.hash).kind !== 'world') return false;
  const used = usedSlots(store);
  if (used.length === 0) return false;
  return used.length > 1 || slotStore(store, used[0]!).getItem(SAVE_KEY)!.startsWith('{');
}

/** 칸을 나눌 수 있는 저장소. 시크릿 모드처럼 못 쓰면 null */
function usableStore(): KeyValueStore | null {
  const store = browserStore();
  return store && probeStorage(store) ? store : null;
}

interface Playing {
  slot: number;
  boot: BootResult;
  /** 새로 열 때마다 바뀐다(마을을 처음부터 다시 만든다) */
  round: number;
}

export function App({ data }: { data: GameData }) {
  const [deps] = useState(() => browserDeps(data));
  const [store] = useState(usableStore);
  const enter = (slot: number, round: number): Playing => {
    if (store) setLastSlot(store, slot);
    return {
      slot,
      round,
      boot: bootGame({ ...deps, store: store ? slotStore(store, slot) : undefined }),
    };
  };
  const [now, setNow] = useState<Playing | null>(() =>
    opensTitle(store) ? null : enter(store ? lastSlot(store) : 1, 0),
  );
  const boot = now?.boot ?? null;

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  useEffect(() => {
    if (boot?.kind !== 'ready') return;
    const uninstall = installTestHooks(boot.game);
    return () => {
      uninstall();
      boot.game.dispose();
    };
  }, [boot]);

  if (!now || !boot) {
    return (
      <Title
        data={data}
        store={store!}
        newState={() => newGameState(deps)}
        onPlay={(slot) => setNow(enter(slot, Date.now()))}
      />
    );
  }

  if (boot.kind === 'corrupt') {
    return (
      <RecoveryScreen
        boot={boot}
        onNewGame={() => setNow({ ...now, boot: boot.start(newGameState(deps)) })}
        onRestore={(index) => {
          const backup = boot.backups.find((b) => b.index === index);
          if (backup?.result.ok) setNow({ ...now, boot: boot.start(backup.result.file.state) });
        }}
        {...(store && usedSlots(store).length > 1 && { onTitle: () => setNow(null) })}
      />
    );
  }

  const { game } = boot;
  /** 하던 것을 바로 쓰고 창을 닫는다. 다음 화면이 저장을 읽기 전에 해야 한다 */
  const leave = () => {
    game.flush();
    close();
  };
  const slots: SlotActions | undefined = store
    ? {
        name: slotName(store, now.slot) ?? text.boot.slotName(now.slot),
        toTitle() {
          leave();
          setNow(null);
        },
        newGame() {
          const slot = freeSlot(store);
          if (slot === null) return false;
          leave();
          setNow(enter(slot, now.round + 1));
          return true;
        },
        copy() {
          game.flush();
          const slot = addSlot(store, game.toSaveFile());
          return slot === null ? null : text.boot.slotName(slot);
        },
      }
    : undefined;

  return (
    <GameContext.Provider
      value={{
        game,
        data: deps.data,
        store: boot.store,
        storageOk: boot.storageOk,
        ...(slots && { slots }),
        createNewGame: () => newGameState(deps),
      }}
    >
      <Village key={now.round} storageOk={boot.storageOk} firstRun={startsStory(game.getState())} />
    </GameContext.Provider>
  );
}

type TitleProps = Parameters<typeof import('./title/TitleScreen').TitleScreen>[0];

function Title(props: TitleProps) {
  const title = titleChunk.use();
  if (title === null || title === 'failed') return <ChunkWait failed={title === 'failed'} />;
  return <title.TitleScreen {...props} />;
}
