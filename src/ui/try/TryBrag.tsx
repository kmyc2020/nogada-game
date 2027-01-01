/** 맛보기: 우기는 잔치(M9-110). 주소 `?try=brag`, 넉살이 우기는 데부터 `brag.2`, 솔깃 `brag.3`, 내 허풍 `brag.4` */
import { withHow } from '../howText';
import { useEffect, useRef, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { BragPlan, BragResult } from '../../minigames/brag';
import { drawPicture, type Picture } from '../../minigames/brag/art';
import { createGameStore } from '../../store/gameStore';
import { bragText as t } from '../bragText';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);

function Frame({ picture }: { picture: Picture }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    g.setTransform(3, 0, 0, 3, 0, 0);
    drawPicture(g, picture);
  }, []);
  return (
    <canvas
      ref={ref}
      width={300}
      height={390}
      style={{ width: '31%', maxWidth: '130px', height: 'auto' }}
      role="img"
      aria-label={t.wall}
    />
  );
}

export function TryBrag({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [plan, setPlan] = useState<BragPlan>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { seed: seed(), from: at === 2 || at === 3 || at === 4 ? at : 1, seen: [] };
  });
  const [first, setFirst] = useState(true);
  const [end, setEnd] = useState<BragResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'brag', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  const go = (from: BragPlan['from']) => {
    setFirst(false);
    setPlan({ seed: seed(), from, seen: end?.seen ?? [] });
    setEnd(null);
  };
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.bragMinigame}
        plan={plan}
        labels={withHow(t.labels, 'brag', first)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  const pictures: Picture[] = [
    ...(end.market === null ? [] : [{ kind: 'market' as const, won: end.market }]),
    ...(end.road === null ? [] : [{ kind: 'road' as const, won: end.road }]),
    ...(end.boast ? [{ kind: 'boast' as const, ...end.boast }] : []),
  ];
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">{t.done}</h2>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          {pictures.map((p) => (
            <Frame key={p.kind} picture={p} />
          ))}
        </div>
        {end.boast && (
          <p class="center">
            <strong>{t.boast(end.boast.count, end.boast.tool)}</strong>
          </p>
        )}
        {end.market !== null || end.road !== null ? (
          <p class="center">{t.counts(end.denied, end.caught)}</p>
        ) : null}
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
          <button type="button" class="button" onClick={() => go(4)}>
            {t.only}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
