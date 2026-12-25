/** 관아(M9-40h, IDEAS 40): 장터 조합의 갈피. 원님 자리에 앉기, 마을의 작은 일 정하기, 철마다 하나 고르기 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { courtLeft, isCourtOpen, judged, pickNow, type CourtPick } from '../../core/court';
import { caseNow } from '../../core/courtCases';
import type { CourtPlan, CourtResult } from '../../minigames/court';
import type { GameData } from '../../data';
import { isCalm } from '../../gfx/comfort';
import { useGameContext } from '../../store/useGame';
import { BUILT } from '../../world/court';
import { ScenePlayer } from '../chunks';
import { COURT_LABELS, courtText as t, moodOf, MOODS, PICKS, RULES } from '../courtText';
import { Chip, Tile, Tiles, useSay, type WindowProps } from '../village/kit';

type Props = Pick<WindowProps, 'state' | 'data'>;
const W = 160;
const H = 120;

export function CourtPanel({ state, data }: Props) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [plan, setPlan] = useState<CourtPlan | null>(null);
  const [n, all] = [judged(state), data.court.cases];
  const left = courtLeft(state, data);
  const def = caseNow(state, data);
  const pick = pickNow(state, data);
  const right = Object.values(state.court.cases).filter((c) => c.right).length;
  const mood = moodOf(state.court);
  const open = isCourtOpen(state, data);

  const finish = ({ verdict }: CourtResult) => {
    const id = plan!.def.id;
    setPlan(null);
    if (!verdict) return say(t.laterSay);
    const events = game.dispatch({ type: 'court/judge', id, ...verdict });
    if (rejected(events)) return;
    const e = events.find((x) => x.type === 'court/judged');
    if (e?.type !== 'court/judged') return;
    const prize = data.court.prizes.find((p) => p.id === e.prize);
    say({
      message: t.judged(e.right),
      celebrate: e.right,
      ...(prize && { lines: [`${prize.emoji} ${t.prize(prize.name)}`] }),
    });
  };
  const rule = (id: string, option: string) => {
    if (rejected(game.dispatch({ type: 'court/rule', id, option }))) return;
    say(t.ruled(RULES[id]!.options[option]!.name));
  };

  return (
    <div class="stack" data-testid="court">
      {pick && <PickCard pick={pick} data={data} />}
      <section class="notice stack stack--tight">
        <strong>⚖️ {t.title}</strong>
        {n >= all ? (
          <span>{t.done}</span>
        ) : !open ? (
          <span data-testid="court-locked">{t.locked}</span>
        ) : def ? (
          <>
            <span>{t.waiting}</span>
            <span>
              {def.emoji} <strong>{def.name}</strong>
            </span>
            <button
              type="button"
              class="button button--primary button--go"
              onClick={() => setPlan({ def })}
              data-testid="court-go"
            >
              ⚖️ {t.go}
            </button>
            <small class="muted">{t.intro}</small>
          </>
        ) : (
          <span data-testid="court-rest">{t.rest(left ?? 0)}</span>
        )}
        <small class="muted">{t.free}</small>
        {n > 0 && (
          <div class="chips">
            <Chip testId="court-count">{t.count(n, all, right)}</Chip>
            {mood !== null && (
              <Chip tone="good">
                {MOODS[mood]!.emoji} {MOODS[mood]!.name}
              </Chip>
            )}
          </div>
        )}
      </section>
      {open && (
        <section class="stack stack--tight">
          <h3 class="section-title">🪧 {t.ruleTitle}</h3>
          <small class="muted">{t.ruleHelp}</small>
          {data.court.rules.map((r) => {
            const words = RULES[r.id]!;
            return (
              <div key={r.id} class="stack stack--tight" data-testid={r.id}>
                <span>
                  {words.emoji} <strong>{words.name}</strong>{' '}
                  {n < r.after && <span class="muted">🔒 {t.ruleLocked(r.after)}</span>}
                </span>
                {n >= r.after && (
                  <Tiles label={words.name}>
                    {r.options.map((o) => (
                      <Tile
                        key={o}
                        emoji={words.options[o]!.emoji}
                        name={words.options[o]!.name}
                        selected={state.court.rules[r.id] === o}
                        onPick={() => rule(r.id, o)}
                        testId={`${r.id}-${o}`}
                      />
                    ))}
                  </Tiles>
                )}
              </div>
            );
          })}
        </section>
      )}
      {Object.keys(state.court.picks).length > 0 && (
        <section class="stack stack--tight">
          <h3 class="section-title">🏗️ {t.pickedList}</h3>
          <div class="chips">
            {data.court.picks.flatMap((p) => {
              const got = state.court.picks[p.id];
              const word = got && PICKS[p.options[got.to]!];
              return word ? [<Chip key={p.id}>{`${word.emoji} ${word.name}`}</Chip>] : [];
            })}
          </div>
        </section>
      )}
      {plan && (
        <ScenePlayer
          scene={(s) => s.courtMinigame}
          plan={plan}
          labels={COURT_LABELS}
          title={`${plan.def.emoji} ${plan.def.name}`}
          help={window.matchMedia('(pointer: coarse)').matches ? t.help.touch : t.help.pointer}
          noFinish
          tools={
            <button
              type="button"
              class="button"
              onClick={() => finish({ verdict: null })}
              data-testid="court-out"
            >
              {t.later}
            </button>
          }
          onFinish={finish}
        />
      )}
    </div>
  );
}

function PickCard({ pick, data }: { pick: CourtPick; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const choose = (to: 0 | 1) => {
    const word = PICKS[pick.options[to]]!;
    if (rejected(game.dispatch({ type: 'court/pick', id: pick.id, to }))) return;
    const friend = data.neighborById[pick.wish[to]]!;
    say({ message: t.picked(word.name), lines: [`${friend.name} 💗`], celebrate: true });
  };
  return (
    <section class="notice stack stack--tight" data-testid="court-pick">
      <strong>🏗️ {t.pickTitle}</strong>
      <span>{t.pickAsk}</span>
      <div class="court-pick">
        {([0, 1] as const).map((to) => {
          const word = PICKS[pick.options[to]]!;
          const friend = data.neighborById[pick.wish[to]]!;
          return (
            <button
              key={to}
              type="button"
              class="button court-pick__side"
              onClick={() => choose(to)}
              data-testid={`pick-${to}`}
            >
              <Sample id={pick.options[to]} />
              <strong>
                {word.emoji} {word.name}
              </strong>
              <small>
                <b>
                  {friend.emoji} {friend.name}
                </b>
                <br />
                {word.wish}
              </small>
            </button>
          );
        })}
      </div>
      <small class="muted">{t.pickNote}</small>
    </section>
  );
}

/** 지으면 이런 모습 */
function Sample({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    let raf = 0;
    const draw = (time: number) => {
      const now = isCalm() ? 0 : time;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#c4e3ee';
      g.fillRect(0, 0, W, 66);
      g.fillStyle = '#8fbf6d';
      g.fillRect(0, 66, W, H);
      g.save();
      g.translate(W / 2, 102);
      g.scale(1.25, 1.25);
      BUILT[id]!(g, 0, 0, now);
      g.restore();
      if (!isCalm()) raf = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [id]);
  return <canvas ref={ref} aria-hidden="true" />;
}
