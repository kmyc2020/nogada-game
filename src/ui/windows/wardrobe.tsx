/** 일옷(M9-20b): 도구점에서 사고, 집 거울 앞에서도 갈아입는다 */
import { useEffect, useRef } from 'preact/hooks';
import {
  dressedIn,
  OUTFIT_PARTS,
  outfitOpen,
  ownedParts,
  ownsPart,
  partPrice,
  wearsAll,
} from '../../core/outfit';
import type { GameState } from '../../core/state';
import type { GameData, OutfitDef, OutfitPart } from '../../data';
import { drawFigure, HERO, shadow } from '../../gfx/figure';
import { useGameContext } from '../../store/useGame';
import { formatMoney } from '../format';
import { maskText } from '../maskText';
import { townText } from '../townText';
import { conditionText, effectText, useSay } from '../village/kit';

const t = townText.wear;
const SIZE = 84;

/** 그 옷을 다 갖춰 입은 모습 */
function Model({ set }: { set: OutfitDef }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    ref.current!.width = SIZE * dpr;
    ref.current!.height = SIZE * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    shadow(g, SIZE / 2, 78, 20);
    g.translate(SIZE / 2, 52);
    g.scale(1.75, 1.75);
    drawFigure(g, HERO, { look: 0.4, wear: set.look });
  }, [set]);
  return <canvas ref={ref} class="wear__pic" aria-hidden="true" />;
}

function useDress() {
  const { game } = useGameContext();
  const { rejected } = useSay();
  return (setId: string | null) => rejected(game.dispatch({ type: 'outfit/wear', setId }));
}

function Guise({ state }: { state: GameState }) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  if (!state.outfit.guises.includes('bandit')) return null;
  return (
    <article class="notice stack">
      <strong>🏴 {maskText.title}</strong>
      <span class="small">{maskText.about}</span>
      <button
        type="button"
        class="button"
        data-testid="guise"
        aria-pressed={!!state.outfit.guise}
        onClick={() =>
          rejected(
            game.dispatch({
              type: 'outfit/guise',
              guise: state.outfit.guise ? null : 'bandit',
            }),
          )
        }
      >
        {state.outfit.guise ? maskText.remove : maskText.wear}
      </button>
    </article>
  );
}

export function Wardrobe({ state, data }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const dress = useDress();
  const buy = (set: OutfitDef, part: OutfitPart) => {
    if (rejected(game.dispatch({ type: 'outfit/buy', setId: set.id, part }))) return;
    const full = ownedParts(game.getState(), set.id).length === OUTFIT_PARTS.length;
    say(full ? { message: t.fullNow(set.name), celebrate: true } : t.bought(set.parts[part].name));
  };
  return (
    <section class="stack" data-testid="wardrobe">
      <p class="muted small center">{t.lead}</p>
      <Guise state={state} />
      <AutoDress state={state} />
      {data.outfits.map((set) => {
        const job = data.jobById[set.job]!;
        const open = outfitOpen(state, data, set);
        const got = ownedParts(state, set.id).length;
        const all = wearsAll(state, set.id);
        return (
          <article key={set.id} class={`wear${all ? ' is-on' : ''}`} data-testid={set.id}>
            <Model set={set} />
            <div class="wear__head">
              <h3>
                {set.emoji} {set.name}
              </h3>
              <small class="muted">
                {job.emoji} {job.name}
              </small>
              <small class={all ? 'accent' : 'muted'}>
                {all ? '✔ ' : ''}
                {t.full}: {set.full.desc}
              </small>
            </div>
            {open || got > 0 ? (
              <ul class="wear__parts">
                {OUTFIT_PARTS.map((part) => {
                  const x = set.parts[part];
                  const owned = ownsPart(state, set.id, part);
                  const price = partPrice(state, data, set, part);
                  return (
                    <li key={part}>
                      <span>
                        {x.emoji} <strong>{x.name}</strong>
                        <br />
                        <small class="muted">
                          {x.effects.map((e) => effectText(e, data)).join(', ')}
                        </small>
                      </span>
                      {owned ? (
                        <span class="accent">✔</span>
                      ) : (
                        <button
                          type="button"
                          class="button"
                          disabled={state.player.money < price || !!state.jobs.active}
                          onClick={() => buy(set, part)}
                          data-testid={`buy-${set.id}-${part}`}
                        >
                          {formatMoney(price)}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p class="wear__parts muted small">🔒 {conditionText(data, set.unlock)}</p>
            )}
            {got > 0 && (
              <button
                type="button"
                class="button wear__put"
                disabled={dressedIn(state, set.id)}
                onClick={() => dress(set.id)}
                data-testid={`put-${set.id}`}
              >
                {dressedIn(state, set.id) ? `✔ ${t.on}` : t.put}
              </button>
            )}
          </article>
        );
      })}
    </section>
  );
}

function AutoDress({ state }: { state: GameState }) {
  const { game } = useGameContext();
  const { auto } = state.outfit;
  return (
    <button
      type="button"
      class="button"
      aria-pressed={auto}
      onClick={() => game.dispatch({ type: 'outfit/auto', on: !auto })}
      data-testid="outfit-auto"
    >
      {auto ? '✅' : '⬜'} {t.auto}
    </button>
  );
}

/** 거울 앞: 가진 옷을 한 번에 갈아입는다 */
export function Closet({ state, data }: { state: GameState; data: GameData }) {
  const dress = useDress();
  const mine = data.outfits.filter((x) => ownedParts(state, x.id).length > 0);
  return (
    <section class="stack stack--tight" data-testid="closet">
      <h3 class="section-title">👕 {t.closet}</h3>
      <Guise state={state} />
      {mine.length === 0 ? (
        <p class="muted small">{t.none}</p>
      ) : (
        <>
          <div class="button-row">
            {mine.map((set) => (
              <button
                key={set.id}
                type="button"
                class="button"
                aria-pressed={dressedIn(state, set.id)}
                onClick={() => dress(set.id)}
                data-testid={`put-${set.id}`}
              >
                {dressedIn(state, set.id) ? '✔' : set.emoji} {set.name}
              </button>
            ))}
            <button type="button" class="button" onClick={() => dress(null)} data-testid="undress">
              {t.off}
            </button>
          </div>
          <AutoDress state={state} />
        </>
      )}
    </section>
  );
}
