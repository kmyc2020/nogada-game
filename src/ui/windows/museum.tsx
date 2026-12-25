/** 나루 전시관(M9-40e): 방마다 얼마나 찼는지 보고 걸어 들어간다 */
import { useEffect, useState } from 'preact/hooks';
import { FOUND_PREFIXES } from '../../core/collection';
import { museum, museumFame, type Exhibit, type Museum } from '../../core/museum';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import type { MuseumPlan } from '../../minigames/museum';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { museumText as t } from '../museumText';
import { Meter, useSay, type WindowProps } from '../village/kit';

/** 전시품에 적을 한 줄. 사고판 것은 세지 않는다 */
function noteOf(state: GameState, data: GameData, ex: Exhibit): string | null {
  if (ex.lord) return t.size(ex.lord.best);
  if (ex.kind === 'boss') return t.wins(state.explore[ex.id]!.wins);
  if (ex.kind === 'pet') return data.petById[ex.id]?.desc ?? t.met;
  const n = FOUND_PREFIXES.filter((p) => p !== 'bought.' && p !== 'sold.').reduce(
    (sum, p) => sum + (state.stats[p + ex.id] ?? 0),
    0,
  );
  return n > 0 ? t.times(n) : null;
}

export function museumPlan(state: GameState, data: GameData, m: Museum): MuseumPlan {
  return {
    museum: m,
    notes: Object.fromEntries(
      m.rooms.flatMap((r) =>
        r.exhibits.flatMap((ex) => {
          const note = ex.have ? noteOf(state, data, ex) : null;
          return note ? [[ex.id, note]] : [];
        }),
      ),
    ),
    seed: `${state.meta.seed}/${state.clock.day}`,
    touch: window.matchMedia('(pointer: coarse)').matches,
  };
}

export function MuseumWalk({ plan, onLeave }: { plan: MuseumPlan; onLeave(): void }) {
  return (
    <ScenePlayer
      scene={(s) => s.museumMinigame}
      plan={plan}
      title={t.title}
      help={plan.touch ? t.help.touch : t.help.pointer}
      fluid
      noFinish
      tools={
        <button type="button" class="button" onClick={onLeave} data-testid="museum-out">
          {t.out}
        </button>
      }
      onFinish={onLeave}
    />
  );
}

export function MuseumWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [plan, setPlan] = useState<MuseumPlan | null>(null);
  const m = museum(state, data);
  // 새로 찬 만큼 소문이 나 있다
  useEffect(() => {
    const owed = museumFame(game.getState(), data);
    if (owed.steps === 0) return;
    game.dispatch({ type: 'museum/visit' });
    say({ message: t.fame(owed.add, game.getState().player.reputation), celebrate: true });
  }, []);
  return (
    <div class="stack" data-testid="museum">
      <p class="notice center">{t.intro}</p>
      <button
        type="button"
        class="button button--primary button--go"
        onClick={() => setPlan(museumPlan(state, data, m))}
        data-testid="museum-go"
      >
        {t.go}
      </button>
      <p class="center">
        <strong data-testid="museum-count">{t.count(m.found, m.total)}</strong>
        <br />
        <span class="muted small">{t.guests(m.guests)}</span>
      </p>
      {m.rooms.map(({ def, exhibits, found, open }) => (
        <section class="stack stack--tight" key={def.id} data-testid={def.id}>
          <h3 class="section-title">
            {open ? def.emoji : '🔒'} {def.name}{' '}
            <small class="muted">
              {open
                ? found === exhibits.length
                  ? t.full
                  : `${found}/${exhibits.length}`
                : t.opensAt(def.opens, m.found)}
            </small>
          </h3>
          <Meter
            value={open ? found : m.found}
            max={open ? exhibits.length : def.opens}
            label={def.name}
            tone="good"
          />
        </section>
      ))}
      {plan && (
        <MuseumWalk
          plan={plan}
          onLeave={() => {
            setPlan(null);
            say(t.bye);
          }}
        />
      )}
    </div>
  );
}
