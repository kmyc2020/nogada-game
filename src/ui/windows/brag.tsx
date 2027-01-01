/** 넉살의 사건(M9-111): 좌판을 들고 튀는 그날, 이틀 뒤 저녁의 할머니 장부 첫 장. 규칙은 core/folk */
import { useEffect, useRef, useState } from 'preact/hooks';
import { withOnce } from '../howText';
import { FIRST_PAGE, STALL_TALE } from '../../core/folk';
import { seedToString } from '../../core/rng';
import { folkData } from '../../data/folk';
import type { BragPlan, BragResult } from '../../minigames/brag';
import { drawPicture, type Picture } from '../../minigames/brag/art';
import { useGame, useGameContext } from '../../store/useGame';
import { bragText } from '../bragText';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { stallText as t } from '../folkText';
import { Portrait } from './neighbor';

export function BragPicture({ picture, label }: { picture: Picture; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    g.setTransform(3, 0, 0, 3, 0, 0);
    drawPicture(g, picture);
  }, [JSON.stringify(picture)]);
  return (
    <canvas
      ref={ref}
      width={300}
      height={390}
      style={{ width: '31%', maxWidth: '130px', height: 'auto' }}
      role="img"
      aria-label={label}
    />
  );
}

type End =
  { kind: 'day'; won: boolean; paid: number } | { kind: 'page'; won: boolean; mine: boolean };

/** again이면 장터의 그림 앞에서 다시 우기는 것이라 바로 시작한다 */
export function BragCall({ onClose, again }: { onClose(): void; again?: boolean }) {
  const { game, data } = useGameContext();
  // 판을 마치면 부르던 것이 사라지므로, 처음 열 때의 것을 붙든다
  const [start] = useState(() => {
    const s = game.getState();
    return {
      page: s.folk.tales[STALL_TALE] !== undefined,
      loud: (s.folk.who[folkData.stall.id]?.put ?? 0) > 0,
    };
  });
  const makePlan = (): BragPlan => {
    const s = game.getState();
    const page = s.folk.pages[FIRST_PAGE];
    return {
      seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      from: start.page ? 2 : 1,
      seen: page?.seen ?? [],
      only: true,
      won: s.folk.tales[STALL_TALE]?.won ?? true,
    };
  };
  const [plan, setPlan] = useState<BragPlan | null>(() => (again ? makePlan() : null));
  const [end, setEnd] = useState<End | null>(null);
  const def = data.neighborById[folkData.stall.neighbor]!;
  const w = start.page ? t.page : t.day;

  const finish = (r: BragResult) => {
    const won = start.page ? r.market : r.day;
    // 도중에 그만두면 없던 일이다. 그날 안에는 다시 부른다
    if (won === null) return onClose();
    setPlan(null);
    if (start.page) {
      const e = game
        .dispatch({ type: 'folk/page', mine: won, seen: r.seen })
        .find((x) => x.type === 'folk/paged');
      return e?.type === 'folk/paged' ? setEnd({ kind: 'page', won, mine: e.mine }) : onClose();
    }
    const e = game.dispatch({ type: 'folk/stall', won }).find((x) => x.type === 'folk/stalled');
    return e?.type === 'folk/stalled' ? setEnd({ kind: 'day', won, paid: e.paid }) : onClose();
  };

  if (plan)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.bragMinigame}
        plan={plan}
        labels={withOnce(bragText.labels, 'brag')}
        title={start.page ? t.wall : t.stall}
        help={bragText.help}
        fluid
        onFinish={finish}
      />
    );
  if (end?.kind === 'day')
    return (
      <Dialog label={t.name} testId="brag-day" onClose={onClose}>
        <h2 class="dialog__title center">{end.won ? `🎉 ${t.won}` : t.lost}</h2>
        <p class="talk__say">{end.won ? t.coin : t.draw}</p>
        {end.paid > 0 && <p class="center">{t.paid(end.paid)}</p>}
        <p class="talk__say">{t.above}</p>
        <button
          type="button"
          class="button button--primary button--go"
          onClick={onClose}
          data-autofocus
          data-testid="brag-close"
        >
          {t.close}
        </button>
      </Dialog>
    );
  if (end)
    return (
      <Dialog label={t.wall} testId="brag-page" onClose={onClose}>
        <h2 class="dialog__title center">📖 {end.won ? t.mine : t.his}</h2>
        <div class="center">
          <BragPicture
            picture={{ kind: 'market', won: end.won }}
            label={end.won ? t.picture.mine : t.picture.his}
          />
        </div>
        <p class="talk__say">{end.won ? t.end.mine : t.end.his}</p>
        <p class="muted small center">{end.mine && !end.won ? t.kept : t.hung}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={onClose}
            data-autofocus
            data-testid="brag-close"
          >
            {t.close}
          </button>
          <button
            type="button"
            class="button"
            onClick={() => {
              setEnd(null);
              setPlan(makePlan());
            }}
            data-testid="brag-again"
          >
            {t.again}
          </button>
        </div>
      </Dialog>
    );
  return (
    <Dialog label={w.title} testId="brag-call" onClose={onClose}>
      <div class="talk">
        <Portrait def={def} happy={false} />
        <div class="talk__who">
          <h2 class="dialog__title">{w.title}</h2>
        </div>
      </div>
      {start.loud && <p class="center">{w.loud}</p>}
      {w.quiet.map((line) => (
        <p key={line} class="talk__say">
          {line}
        </p>
      ))}
      <p>{w.what}</p>
      <p class="muted small">{w.long}</p>
      <div class="button-row button-row--big">
        <button
          type="button"
          class="button button--primary"
          onClick={() => setPlan(makePlan())}
          data-autofocus
          data-testid="brag-go"
        >
          {w.go}
        </button>
        <button
          type="button"
          class="button"
          onClick={() => {
            game.dispatch({ type: 'folk/later' });
            onClose();
          }}
          data-testid="brag-later"
        >
          {t.later}
        </button>
      </div>
    </Dialog>
  );
}

/** 장터 창에서: 걸린 그림을 보고 다시 우긴다 */
export function BragWall() {
  const mine = useGame((s) =>
    s.player.regionId === folkData.stall.region ? (s.folk.pages[FIRST_PAGE]?.mine ?? null) : null,
  );
  const [open, setOpen] = useState(false);
  if (mine === null) return null;
  return (
    <section class="paper stack stack--tight" data-testid="brag-wall">
      <strong>📖 {t.wall}</strong>
      <div class="center">
        <BragPicture
          picture={{ kind: 'market', won: mine }}
          label={mine ? t.picture.mine : t.picture.his}
        />
      </div>
      <button type="button" class="button" onClick={() => setOpen(true)} data-testid="brag-retry">
        {t.again}
      </button>
      {open && <BragCall again onClose={() => setOpen(false)} />}
    </section>
  );
}
