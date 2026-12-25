/**
 * 며칠 이어지는 사건(M9-30h, IDEAS 11나): 장면을 보고 어떻게 할지 고른다.
 * 어떤 것은 짧은 놀이판을 풀어야 하고, 풀지 못하면 고르던 자리로 돌아온다. 갈래와 보상은 core/affairs
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { affairBlock, affairHave, affairHere, affairShare } from '../../core/affairs';
import type { GameEvent } from '../../core/events';
import type { AffairDef } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import { useGame, useGameContext } from '../../store/useGame';
import { affairText as t, affairWords, type AffairScene } from '../affairText';
import { Dialog } from '../components/Dialog';
import { formatMoney } from '../format';
import { text } from '../text.ko';
import { drawAffair, H, W } from './affairArt';
import { choreScene } from './happening';

const HARD_RANK = 4;

function SceneArt({ scene, emoji }: { scene: AffairScene; emoji: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr;
    c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const calm = isCalm();
    let raf = 0;
    let last = -1e9;
    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (now - last < (calm ? 400 : 33)) return;
      last = now;
      drawAffair(g, scene, emoji, calm ? 0 : now);
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [scene, emoji]);
  return <canvas ref={canvas} class="affair__canvas" aria-hidden="true" />;
}

/** 고른 뒤: 내일로 넘어감 / 끝남. 보던 장면을 그대로 둔다 */
type After = {
  def: AffairDef;
  step: string;
  ended: Extract<GameEvent, { type: 'affair/ended' }> | null;
};

export function AffairWindow({ onClose }: { onClose(): void }) {
  const { game, data } = useGameContext();
  const state = useGame((s) => s);
  const [after, setAfter] = useState<After | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const here = affairHere(state, data);
  const def = after?.def ?? here?.def;
  if (!def) return null;
  const stepId = after?.step ?? state.affair.step;
  const step = def.steps[stepId]!;
  const words = affairWords[def.id]!;
  const scene = words.steps[stepId]!;

  const choose = (pick: number) => {
    const events = game.dispatch({ type: 'affair/pick', step: stepId, pick });
    const no = events.find((e) => e.type === 'action/rejected');
    setProblem(no?.type === 'action/rejected' ? text.reject[no.reason] : null);
    for (const e of events) {
      if (e.type === 'affair/ended') setAfter({ def, step: stepId, ended: e });
      if (e.type === 'affair/moved' && !e.now) setAfter({ def, step: stepId, ended: null });
    }
  };

  const board = playing === null ? undefined : step.picks[playing];
  if (playing !== null && board?.board)
    return choreScene(
      {
        board: board.board,
        skin: board.skin!,
        seed: `${state.meta.seed}/${def.id}/${stepId}`,
        hard: state.happening.rank >= HARD_RANK,
        title: scene.picks[playing]!,
      },
      ({ won }) => {
        setPlaying(null);
        if (won) choose(playing);
      },
    );

  const ended = after?.ended;
  const end = ended ? words.ends[ended.end]! : null;
  const seen = Object.keys(state.affair.ended).length;
  const all = data.affairs.list.length;
  return (
    <Dialog key={`${stepId}/${!!after}`} label={def.name} testId="affair" onClose={onClose}>
      <h2 class="dialog__title">
        {def.emoji} {def.name}
      </h2>
      <SceneArt scene={scene} emoji={ended ? def.emoji : step.emoji} />
      {end && ended ? (
        <div class="talk__say" data-testid="affair-end">
          <strong>{end.title}</strong>
          <p>{end.say}</p>
          <div class="chips chips--center">
            <span class="chip">💰 +{formatMoney(ended.money)}</span>
            {ended.reputation > 0 && <span class="chip">🤝 +{ended.reputation}</span>}
            {ended.items.map((i) => (
              <span key={i.itemId} class="chip">
                {data.itemById[i.itemId]?.emoji} {data.itemById[i.itemId]?.name} {i.qty}
              </span>
            ))}
            {def.ends[ended.end]?.keep && (
              <span class="chip">
                {def.ends[ended.end]!.keep!.emoji} {t.kept}
              </span>
            )}
          </div>
          <p class="muted small">{t.another(seen, all)}</p>
        </div>
      ) : (
        <div class="talk__say" data-testid="affair-say">
          {after ? t.tomorrow : scene.say.map((line) => <p key={line}>{line}</p>)}
        </div>
      )}
      {!after && (
        <div class="stack">
          {step.picks.map((p, i) => {
            const block = affairBlock(state, data, def, p);
            const { give } = p;
            return (
              <button
                key={i}
                type="button"
                class="button affair__pick"
                disabled={block !== null}
                onClick={() => (p.board ? setPlaying(i) : choose(i))}
                data-testid={`affair-pick-${i}`}
              >
                <span>{scene.picks[i]}</span>
                {give && (
                  <small>
                    {data.itemById[give.item]?.emoji}{' '}
                    {t.give(
                      data.itemById[give.item]!.name,
                      affairHave(state, data, give.item),
                      give.qty,
                    )}
                  </small>
                )}
                {p.pay && <small>💰 {t.pay(formatMoney(p.pay * affairShare(state, data)))}</small>}
                {p.board && <small>🧩 {t.board}</small>}
                {block === 'storage-full' && <small>{text.reject[block]}</small>}
              </button>
            );
          })}
        </div>
      )}
      {problem && (
        <p class="notice notice--warn" role="alert">
          {problem}
        </p>
      )}
      <button
        type="button"
        class={after ? 'button button--primary' : 'button button--quiet'}
        onClick={onClose}
        data-autofocus
        data-testid="affair-close"
      >
        {after ? t.close : t.later}
      </button>
    </Dialog>
  );
}
