/** 맛보기: 먹으면 바뀌는 몸(M9-107). 주소 `?try=eat`, 그 몸으로 바로 시작하면 `?try=eat.dough`처럼 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { BODY_IDS, type BodyId } from '../../core/body';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { dress } from '../../gfx/body';
import { drawFigure, HERO } from '../../gfx/figure';
import type { EatPlan, EatResult } from '../../minigames/eat';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { eatText as t } from '../eatText';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const CELL = { w: 46, h: 62 } as const;

/** 입어 본 몸이 한 줄로 선다. 안 해 본 것은 그림자 */
function Line({ worn }: { worn: readonly BodyId[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    // 한 사람씩 따로 그려 옮긴다. 안 해 본 것은 까맣게 덮는다(사파리에는 filter가 없다)
    const cell = document.createElement('canvas');
    [cell.width, cell.height] = [CELL.w * 4, CELL.h * 2];
    const c = cell.getContext('2d')!;
    let raf = 0;
    const draw = (now: number) => {
      g.clearRect(0, 0, canvas.width, canvas.height);
      for (const [i, id] of BODY_IDS.entries()) {
        c.setTransform(2, 0, 0, 2, 0, 0);
        c.clearRect(0, 0, CELL.w * 2, CELL.h);
        c.save();
        c.translate(CELL.w, CELL.h - 5);
        dress(c, id, { tall: 44, wide: 27, moving: false, face: 1 }, now + i * 400, () => {
          c.save();
          c.translate(0, -13);
          drawFigure(c, HERO);
          c.restore();
        });
        c.restore();
        if (!worn.includes(id)) {
          c.globalCompositeOperation = 'source-in';
          c.fillStyle = 'rgba(59,42,30,0.22)';
          c.fillRect(0, 0, CELL.w * 2, CELL.h);
          c.globalCompositeOperation = 'source-over';
        }
        g.drawImage(cell, CELL.w * (i - 0.5) * 2, 0);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <canvas
      ref={ref}
      width={CELL.w * 12}
      height={CELL.h * 2}
      style={{ width: '100%', maxWidth: `${CELL.w * 6}px`, display: 'block', margin: '0 auto' }}
      role="img"
      aria-label={`${t.worn}: ${worn.map((id) => t.body[id]).join(', ')}`}
    />
  );
}

export function TryEat({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<EatPlan>(() => {
    const at = (fieldId ?? '').split('.')[1] as BodyId;
    return { seed: seed(), body: BODY_IDS.includes(at) ? at : null };
  });
  /** 처음 여는 판에서만 설명이 나온다 */
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<EatResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'eat', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.eatMinigame}
        plan={plan}
        labels={withHow(t.labels, 'eat', first)}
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
        <h2 class="dialog__title center">🍲 {t.done}</h2>
        <Line worn={end.bodies} />
        <p class="center">
          <strong>{t.pots(end.pots)}</strong> · <strong>{t.bells(end.bells)}</strong>
        </p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              setEnd(null);
              setFirst(false);
              setPlan({ seed: seed(), body: null });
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
