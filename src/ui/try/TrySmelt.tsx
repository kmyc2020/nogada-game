/** 맛보기: 큰 빙어(M9-62). 주소 `?try=ice.boss`, 둘째 고비는 `?try=ice.boss.2` */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { HordePlan, HordeResult } from '../../minigames/horde';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { hordeText as h } from '../hordeText';
import { smeltText as t } from '../smeltText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const ROOMS = [0, 1] as const;
type Room = (typeof ROOMS)[number];

export function TrySmelt({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const make = (from: Room, only = false): HordePlan => ({
    seed: seed(),
    from,
    only,
    ice: true,
    smelt: true,
  });
  const [plan, setPlan] = useState(() => {
    const at = ROOMS.find((r) => `${r + 1}` === (fieldId ?? '').split('.')[2]);
    return make(at ?? 0);
  });
  /** 처음 여는 판에서만 설명이 나온다 */
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<HordeResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'smelt', now: 0 }))),
    [],
  );
  const go = (from: Room, only = false) => {
    setEnd(null);
    setFirst(false);
    setPlan(make(from, only));
  };
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.hordeMinigame}
        plan={plan}
        labels={withHow(t.labels, 'smelt', first)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🐟 {t.done}</h2>
        <p class="center">
          <strong>{h.best(end.best)}</strong> · {h.flown(end.flown)}
        </p>
        <p class="center">{t.after}</p>
        <p class="small center">{t.only}</p>
        <div class="button-row">
          {ROOMS.map((r) => (
            <button
              key={r}
              type="button"
              class="button"
              onClick={() => go(r, true)}
              data-testid={`try-only-${r + 1}`}
            >
              {t.part(r)}
            </button>
          ))}
        </div>
        <p class="muted small center">{h.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(0)}
            data-testid="try-again"
          >
            {h.again}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {h.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
