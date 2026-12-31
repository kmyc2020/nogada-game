/** 막둥이의 배(M9-113 나): 낚싯바늘을 쓰는 아이가 되어 하루를 보낸다. 낚은 것은 배의 줄에 걸린다 */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import { rodAt, rodBag, rodDone, rodFind } from '../../core/rod';
import { CATCHES } from '../../data/rod';
import type { RodPlan, RodResult } from '../../minigames/rod';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { withHow } from '../howText';
import { rodText } from '../rodText';
import type { WindowProps } from '../village/kit';

const t = rodText.place;

export function RodWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const [plan, setPlan] = useState<RodPlan | null>(null);
  const [end, setEnd] = useState<{ first: boolean; lines: string[] } | null>(null);
  useEffect(() => () => setOverPlace(null), []);
  const bag = rodBag(state);
  const done = rodDone(state) > 0;
  const at = rodAt(state);
  const all = bag.length === CATCHES.length;
  const go = (from: RodPlan['from'], only = false) =>
    setPlan({ seed: `kid/${state.clock.day}/${rodDone(state)}/${from}`, from, only });
  const finish = (r: RodResult) => {
    setPlan(null);
    setOverPlace(null);
    const e = game
      .dispatch({ type: 'rod/back', at: r.at, ended: r.ended, bag: r.bag })
      .find((x) => x.type === 'rod/prize');
    if (!e) return;
    const lines = [
      e.fresh > 0 ? t.fresh(e.fresh) : '',
      e.full ? t.full : e.item ? t.got(data.itemById[e.item]!.name) : '',
    ].filter(Boolean);
    setEnd(lines.length || e.first ? { first: e.first, lines } : null);
  };
  return (
    <div class="stack center" data-testid="rod">
      <p class="notice">{end?.first ? t.first : all ? t.all : bag.length ? t.line : t.intro}</p>
      {bag.length > 0 && (
        <div>
          <div class="rod-line" aria-hidden="true">
            {CATCHES.map((id) => (
              <span key={id} class={bag.includes(id) ? 'rod-line__on' : ''}>
                {bag.includes(id) ? rodText.catches[id] : '🪝'}
              </span>
            ))}
          </div>
          <p class="muted small" data-testid="rod-count">
            {t.count(bag.length, CATCHES.length)}
          </p>
        </div>
      )}
      {end && end.lines.length > 0 && (
        <p data-testid="rod-end">
          {end.lines.map((line) => (
            <span key={line} style={{ display: 'block' }}>
              {line}
            </span>
          ))}
        </p>
      )}
      <button
        type="button"
        class="button button--primary"
        style={{ flexDirection: 'column', gap: 2 }}
        onClick={() => go(done ? 1 : at)}
        data-testid="rod-go"
      >
        <span>🪝 {done ? t.more : at > 1 ? t.on(rodText.parts[at - 1]!) : t.go}</span>
        <span class="small">{rodFind(state) ? t.find : t.found}</span>
      </button>
      {done && (
        <>
          <p class="muted small">{t.only}</p>
          <div class="button-row">
            {rodText.parts.map((name, i) => (
              <button
                key={name}
                type="button"
                class="button"
                onClick={() => go((i + 1) as RodPlan['from'], true)}
                data-testid={`rod-part-${i + 1}`}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
      {!done && at > 1 && (
        <button type="button" class="button" onClick={() => go(1)} data-testid="rod-over">
          {t.more}
        </button>
      )}
      {plan && (
        <ScenePlayer
          scene={(s) => s.rodMinigame}
          plan={plan}
          labels={withHow(rodText.labels, 'rod', !done)}
          title={rodText.title}
          help={rodText.help}
          fluid
          onFinish={finish}
        />
      )}
    </div>
  );
}
