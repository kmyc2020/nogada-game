/** 맛보기: 무리 싸움(M9-97). 주소 `?try=horde`, 뒤의 방은 `?try=horde.2`~`?try=horde.4` */
import { withHow } from '../howText';
import { useEffect, useRef, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { HordePlan, HordeResult } from '../../minigames/horde';
import { drawCounter } from '../../minigames/horde/art';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { hordeText as t } from '../hordeText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const ROOMS = [0, 1, 2, 3] as const;
type Room = (typeof ROOMS)[number];

/** 수 세는 이가 손가락을 꼽는다 */
function Counter() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    let id = 0;
    const tick = (now: number) => {
      g.setTransform(2, 0, 0, 2, 0, 0);
      drawCounter(g, now);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <canvas
      ref={ref}
      width={240}
      height={220}
      style={{ width: '120px', display: 'block', margin: '0 auto' }}
      aria-hidden="true"
    />
  );
}

export function TryHorde({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const make = (from: Room, only = false): HordePlan => ({ seed: seed(), from, only });
  const [plan, setPlan] = useState(() => {
    const at = ROOMS.find((r) => `${r + 1}` === (fieldId ?? '').split('.')[1]);
    return make(at ?? 0);
  });
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<HordeResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'horde', now: 0 }))),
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
        labels={withHow(t.labels, 'horde', first)}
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
        <h2 class="dialog__title center">{t.done}</h2>
        <Counter />
        <p class="center">“{t.counter(end.best)}”</p>
        <p class="center">
          <strong>{t.best(end.best)}</strong> · {t.flown(end.flown)}
        </p>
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
              {t.room(r)}
            </button>
          ))}
        </div>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(0)}
            data-testid="try-again"
          >
            {t.again}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
