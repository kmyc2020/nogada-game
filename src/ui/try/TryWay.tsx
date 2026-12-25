/** 맛보기: 철에만 열리는 길(M9-50b). 주소 `?try=way.raft`, `?try=way.ice`, `?try=way.leaf`. 그 철의 숲, 들머리 앞에 선다 */
import { useMemo, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { roadOf, gatesOf } from '../../core/field';
import { createInitialState } from '../../core/state';
import { isJobClosedByWeather } from '../../core/world';
import { isWayOpen } from '../../core/ways';
import type { GameData } from '../../data';
import { createGameStore } from '../../store/gameStore';
import type { KeyValueStore } from '../../store/storage';
import { GameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { FieldScreen } from '../field/FieldScreen';
import { wayText } from '../wayText';

const t = wayText.try;
const NOWHERE: KeyValueStore = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

export function TryWay({ data, fieldId }: { data: GameData; fieldId: string | null }) {
  const way = data.ways.list.find((w) => w.id === fieldId) ?? data.ways.list[0]!;
  const [round, setRound] = useState(0);
  const [ended, setEnded] = useState(false);
  const context = useMemo(() => {
    const make = () => {
      const s = structuredClone(
        createInitialState(data, {
          seed: seedToString(Math.floor(Math.random() * 2 ** 32)),
          now: 0,
        }),
      );
      const field = data.fieldById[way.field]!;
      s.player.gradeId = 'grade.g5';
      s.player.regionId = data.trailById[field.site]!.region;
      s.tools.owned.push('tool.weapon.sword3');
      s.tools.equipped[data.jobs.explore.toolSlot] = 'tool.weapon.sword3';
      const { clock, meta } = s;
      while (
        !isWayOpen(data, way, clock.day) ||
        isJobClosedByWeather(data, meta, clock.day, data.jobs.explore.id)
      )
        clock.day += 1;
      return s;
    };
    const game = createGameStore(data, make());
    const { regionId } = game.getState().player;
    const { site } = data.fieldById[way.field]!;
    const gate = gatesOf(data, regionId).find((f) => f.site === site)!;
    game.dispatch({ type: 'field/enter', to: gate.id, foods: [], bombs: 0 });
    for (const { id, side } of roadOf(data, way.field, regionId)) {
      if (game.getState().fields.out?.at === way.field) break;
      if (data.fieldById[id] && (!side || id === way.field))
        game.dispatch({ type: 'field/go', to: id });
    }
    return { game, data, store: NOWHERE, storageOk: true, createNewGame: make };
  }, [round]);
  const goHome = () => location.assign(location.pathname);
  return (
    <GameContext.Provider value={context}>
      {!ended && (
        <FieldScreen
          key={round}
          covered={false}
          arrive={way.id}
          onHome={() => setEnded(true)}
          onReport={() => {}}
        />
      )}
      {ended && (
        <Dialog label={t.title} testId="try-result" onClose={goHome}>
          <h2 class="dialog__title">
            {way.emoji} {t.title}
          </h2>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => {
                setEnded(false);
                setRound(round + 1);
              }}
              data-testid="try-again"
            >
              {t.again}
            </button>
            <button type="button" class="button" onClick={goHome} data-testid="try-back">
              {t.home}
            </button>
          </div>
        </Dialog>
      )}
    </GameContext.Provider>
  );
}
