/** 맛보기: 도적 옷(M9-109). 주소 `?try=mask`, 두목의 방부터 `mask.2`, 달아나기부터 `mask.3` */
import { useEffect, useRef, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { fillFieldProps } from '../../data/fieldProps';
import type { MaskPlan, MaskResult } from '../../minigames/mask';
import { drawLid } from '../../minigames/mask/art';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { maskText as t } from '../maskText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

function Lid() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    g.scale(2, 2);
    drawLid(g, 48, 46, 40);
  }, []);
  return (
    <canvas
      ref={ref}
      width={192}
      height={184}
      style={{ width: '96px', height: '92px', display: 'block', margin: '0 auto' }}
      role="img"
      aria-label={t.lid}
    />
  );
}

export function TryMask({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<MaskPlan>(() => {
    const at = (fieldId ?? '').split('.')[1];
    fillFieldProps(data);
    return {
      seed: seed(),
      field: data.fields.fields.find((f) => f.id === 'field.den')!,
      from: at === '2' ? 'room' : at === '3' ? 'run' : 'start',
    };
  });
  /** 처음 여는 판에서만 설명이 나온다 */
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<MaskResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'mask', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.maskMinigame}
        plan={plan}
        labels={withHow(t.labels, 'mask', first)}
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
        <Lid />
        <p class="center">
          <strong>{t.bows(end.bows)}</strong> · <strong>{t.throws(end.throws)}</strong>
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              setEnd(null);
              setFirst(false);
              setPlan({ ...plan, seed: seed(), from: 'start' });
            }}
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
