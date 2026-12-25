/** 맛보기: 내 배로 바다(M9-60a). 주소 `?try=sail`, 다 찾은 바다는 `?try=sail.found`, 섬 하나의 곁은 `?try=sail.cat` 꼴, 짐 나르기는 `?try=sail.cargo` */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { cargoToday, SEA_COLS, SEA_ROWS } from '../../core/sail';
import { addToInventory } from '../../core/inventory';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { SAIL } from '../../data/sail';
import { createGameStore } from '../../store/gameStore';
import { createMemoryStore } from '../../store/storage';
import { GameContext, useGame, useGameContext } from '../../store/useGame';
import { sailText as t } from '../sailText';
import { installTestHooks } from '../testHooks';
import { SailRun } from '../windows/sail';

export function TrySail({ data, fieldId }: { data: GameData; fieldId: string | null }) {
  const cargo = !!fieldId?.startsWith('sail.cargo');
  const context = useMemo(() => {
    const make = () => {
      const s = structuredClone(createInitialState(data, { seed: 'sail', now: 0 }));
      s.player.gradeId = SAIL.grade;
      s.clock.day = 12;
      for (const { want } of Object.values(SAIL.deals).flat())
        addToInventory(s.inventory, want[0], want[1]);
      if (fieldId === 'sail.found' || cargo) {
        s.sail.found = SAIL.isles.map((i) => i.id);
        s.sail.won = s.sail.found.slice(0, 5);
        s.sail.fog = Array.from({ length: SEA_ROWS }, () => 2 ** SEA_COLS - 1);
      }
      return s;
    };
    return {
      game: createGameStore(data, make()),
      data,
      store: createMemoryStore(),
      storageOk: true,
      createNewGame: make,
    };
  }, []);
  useEffect(() => installTestHooks(context.game), []);
  return (
    <GameContext.Provider value={context}>
      <Sea data={data} cargo={cargo} start={`isle.${fieldId?.split('.')[1]}`} />
    </GameContext.Provider>
  );
}

function Sea({ data, start, cargo }: { data: GameData; start: string; cargo: boolean }) {
  const { game } = useGameContext();
  const state = useGame((s) => s);
  const [note, setNote] = useState<string | null>(null);
  // 맛보기는 하루에 몇 번이든 나른다
  const order = cargo ? cargoToday(state).find((o) => o.kind.weak === 'imp') : undefined;
  if (note === null)
    return (
      <SailRun
        state={state}
        data={data}
        start={start}
        {...(order && { order })}
        onDone={(message) => {
          game.replaceState({ ...game.getState(), sail: { ...game.getState().sail, cargo: 0 } });
          setNote(message);
        }}
      />
    );
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p>{note}</p>
      <button
        type="button"
        class="button button--primary"
        onClick={() => setNote(null)}
        data-testid="sail-again"
      >
        ⛵ {t.open}
      </button>
    </main>
  );
}
