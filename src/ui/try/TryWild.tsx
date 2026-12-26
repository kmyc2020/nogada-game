/** 맛보기: 숲의 주인(M9-96). 주소 `?try=wild`, 둘째·셋째 장면은 `?try=wild.2`·`?try=wild.3` */
import { useEffect, useRef, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import { combatOf } from '../../data/foes';
import type { WildPlan, WildResult } from '../../minigames/wild';
import { drawCard } from '../../minigames/wild/art';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { installTestHooks } from '../testHooks';
import { wildText as t } from '../wildText';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const labels = { ...lateText.arena.labels, ...packText.labels, ...t.labels };
const ACTS = [1, 2, 3] as const;
type Act = (typeof ACTS)[number];

/** 세 장면의 나를 나란히: 살아 움직이는 작은 그림 */
function Card({ nth, onAgain }: { nth: Act; onAgain: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    let id = 0;
    const tick = (now: number) => {
      g.setTransform(2, 0, 0, 2, 0, 0);
      drawCard(g, nth, now);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <figure style={{ margin: 0, textAlign: 'center' }}>
      <canvas
        ref={ref}
        width={200}
        height={260}
        style={{ width: '100%', maxWidth: '100px', borderRadius: '10px', display: 'block' }}
        aria-hidden="true"
      />
      <figcaption class="small">{t.part(nth)}</figcaption>
      <button type="button" class="button" onClick={onAgain} data-testid={`try-only-${nth}`}>
        {t.only}
      </button>
    </figure>
  );
}

export function TryWild({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  fillFieldProps(data);
  const [config] = useState(() => combatOf(data.combat));
  const make = (from: Act, only = false): WildPlan => ({
    seed: seed(),
    config,
    field: data.fields.fields.find((f) => f.id === 'field.bamboo')!,
    from,
    only,
  });
  const [plan, setPlan] = useState(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return make(at === 2 || at === 3 ? at : 1);
  });
  const [end, setEnd] = useState<WildResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'wild', now: 0 }))),
    [],
  );
  const go = (from: Act, only = false) => {
    setEnd(null);
    setPlan(make(from, only));
  };
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.wildMinigame}
        plan={plan}
        labels={labels}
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
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          {ACTS.map((n) => (
            <Card key={n} nth={n} onAgain={() => go(n, true)} />
          ))}
        </div>
        {end.best > 0 && (
          <p class="center">
            <strong>{t.best(end.best)}</strong>
          </p>
        )}
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => go(1)}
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
