import { useEffect, useState } from 'preact/hooks';
import type { GameData } from '../data';
import { bootGame, newGameState, type BootDeps, type BootResult } from '../store/boot';
import { browserAutosaveEnv, browserStore, requestPersistentStorage } from '../store/browser';
import { GameContext } from '../store/useGame';
import { buildInfo } from './buildInfo';
import { RecoveryScreen } from './screens/RecoveryScreen';
import { Village } from './village/Village';
import { installTestHooks, isTestMode } from './testHooks';

function browserDeps(data: GameData): BootDeps {
  return {
    data,
    store: browserStore(),
    env: browserAutosaveEnv,
    appVersion: buildInfo.version,
    now: () => Date.now(),
    randomSeed: () => Math.floor(Math.random() * 2 ** 32),
  };
}

/** 이 기기에 저장이 없던 첫 실행이면 처음 안내를 띄운다. E2E에서는 `intro`가 있을 때만 */
function showIntroOnBoot(source: 'loaded' | 'new'): boolean {
  if (source !== 'new') return false;
  return !isTestMode() || new URLSearchParams(location.search).has('intro');
}

export function App({ data }: { data: GameData }) {
  const [deps] = useState(() => browserDeps(data));
  const [boot, setBoot] = useState<BootResult>(() => bootGame(deps));

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  useEffect(() => {
    if (boot.kind !== 'ready') return;
    const uninstall = installTestHooks(boot.game);
    return () => {
      uninstall();
      boot.game.dispose();
    };
  }, [boot]);

  if (boot.kind === 'corrupt') {
    return (
      <RecoveryScreen
        boot={boot}
        onNewGame={() => setBoot(boot.start(newGameState(deps)))}
        onRestore={(index) => {
          const backup = boot.backups.find((b) => b.index === index);
          if (backup?.result.ok) setBoot(boot.start(backup.result.file.state));
        }}
      />
    );
  }

  return (
    <GameContext.Provider
      value={{
        game: boot.game,
        data: deps.data,
        store: boot.store,
        storageOk: boot.storageOk,
        createNewGame: () => newGameState(deps),
      }}
    >
      <Village storageOk={boot.storageOk} firstRun={showIntroOnBoot(boot.source)} />
    </GameContext.Provider>
  );
}
