/** 이웃과 이야기(M8-01): 얼굴을 보며 부탁을 듣고, 물건을 건네고, 다 들어주면 새 능력을 받는다 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { companion } from '../../core/pets';
import {
  currentFavor,
  favorBlock,
  favorCounts,
  isFavorHeard,
  neighborRecord,
} from '../../core/neighbors';
import type { GameState } from '../../core/state';
import type { FavorDef, GameData, NeighborDef } from '../../data';
import { drawFigure, shadow } from '../../gfx/figure';
import { useGame, useGameContext } from '../../store/useGame';
import { Dialog } from '../components/Dialog';
import { text } from '../text.ko';
import { Chip, itemEmoji } from '../village/kit';

const t = text.village.neighbor;
const W = 132;
const H = 118;

/** 이웃의 모습. 기뻐하면 폴짝인다 */
function Portrait({ def, happy }: { def: NeighborDef; happy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#cfe3b4';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#a9c98a';
    g.fillRect(0, 92, W, H);
    g.translate(W / 2, 66);
    g.scale(2.4, 2.4);
    shadow(g, 0, 14, 12);
    if (happy) g.translate(0, -3);
    drawFigure(g, def.look, { step: happy ? 0.8 : 0, blink: happy });
  }, [def, happy]);
  return <canvas ref={ref} class="talk__face" aria-hidden="true" />;
}

/** 부탁하는 물건과 가진 수 */
export function FavorNeeds(p: {
  state: GameState;
  data: GameData;
  favor: FavorDef;
  center?: boolean;
}) {
  const { state, data, favor } = p;
  const counts = favorCounts(state, data, favor);
  const friend = companion(state, data);
  return (
    <div class={`chips${p.center ? ' chips--center' : ''}`} data-testid="favor-needs">
      {favor.needs.map((need, i) => (
        <Chip key={i} tone={counts[i]! >= need.qty ? 'good' : 'warn'}>
          {need.items.map((x) => `${itemEmoji(data, x)} ${data.itemById[x]!.name}`).join(t.or)}{' '}
          <strong>
            {counts[i]}/{need.qty}
          </strong>
        </Chip>
      ))}
      {favor.withPet && (
        <Chip tone={friend ? 'good' : 'warn'}>
          {friend?.emoji ?? '🐾'} {t.withPet}
        </Chip>
      )}
    </div>
  );
}

export function NeighborDialog({ id, onClose }: { id: string; onClose(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const def = data.neighborById[id]!;
  /** 방금 들어준 부탁 */
  const [helped, setHelped] = useState<{ favor: FavorDef; finished: boolean } | null>(null);
  const favor = currentFavor(state, def);
  useEffect(() => {
    if (favor && !isFavorHeard(state, def)) game.dispatch({ type: 'neighbor/hear', id });
  }, []);
  if (!favor && !helped) return null;

  const give = () => {
    const e = game
      .dispatch({ type: 'neighbor/help', id })
      .find((x) => x.type === 'neighbor/helped');
    if (favor && e?.type === 'neighbor/helped') setHelped({ favor, finished: e.finished });
  };
  const { reward } = def;
  const ready = favor !== null && favorBlock(state, data, favor) === null;
  return (
    <Dialog label={def.name} testId="neighbor" onClose={onClose}>
      <div class="talk">
        <Portrait def={def} happy={helped !== null} />
        <div class="talk__who">
          <h2 class="dialog__title">
            {def.emoji} {def.name}
          </h2>
          <p class="muted">
            {def.title} · {t.step(neighborRecord(state, id).step, def.favors.length)}
          </p>
        </div>
      </div>
      <p class="talk__say" data-testid="neighbor-say">
        {helped ? helped.favor.thanks : favor!.ask}
      </p>
      {helped?.finished && (
        <div class="talk__gift" data-testid="neighbor-reward">
          <span class="talk__emoji" aria-hidden="true">
            {reward.emoji}
          </span>
          <span>
            <strong>{reward.name}</strong>
            <br />
            {reward.text}
          </span>
        </div>
      )}
      {!helped && favor && (
        <>
          <FavorNeeds state={state} data={data} favor={favor} center />
          {favor.lost && !ready && (
            <p class="muted center">{t.lost(data.trailById[favor.lost.site]!.name)}</p>
          )}
        </>
      )}
      <div class="button-row">
        {!helped && (
          <button
            type="button"
            class="button button--primary button--go"
            disabled={!ready}
            onClick={give}
            data-testid="neighbor-give"
          >
            🎁 {t.hand}
          </button>
        )}
        <button
          type="button"
          class="button"
          onClick={onClose}
          data-autofocus
          data-testid="neighbor-close"
        >
          {helped ? t.bye : t.later}
        </button>
      </div>
    </Dialog>
  );
}
