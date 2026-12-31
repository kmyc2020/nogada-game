/** 썰매 터(M9-63 나): 눈 고개를 타고 내려간다. 내 강아지가 앞자리에 타고, 하루 한 번 눈에서 하나를 파낸다 */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import type { Pup } from '../../core/duelMate';
import { petName, petsOf, PUPPY, pupOf } from '../../core/pets';
import { sledBest, sledFind, sledRides, sledTold } from '../../core/sled';
import type { SledResult } from '../../minigames/sled';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { withHow } from '../howText';
import { HAT_NAMES, sledText } from '../sledText';
import { useSay, type WindowProps } from '../village/kit';

const t = sledText.place;

export function SledWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [play, setPlay] = useState<{ pup: Pup; labels: Readonly<Record<string, string>> } | null>(
    null,
  );
  const [end, setEnd] = useState<(SledResult & { first: boolean; found: string }) | null>(null);
  useEffect(() => () => setOverPlace(null), []);
  const pups = petsOf(state, data).filter((p) => p.own.kind === PUPPY);
  // 데리고 다니는 강아지가 먼저
  const mine = pups.find((p) => state.pets.with.includes(p.own.no)) ?? pups[0] ?? null;
  const find = sledFind(state);
  const best = sledBest(state);
  const rides = sledRides(state);
  const go = () => {
    setPlay({
      pup: mine ? pupOf(mine) : 'pup',
      labels: withHow(sledText.labels, 'sled', !sledTold(state)),
    });
    game.dispatch({ type: 'sled/start' });
  };
  const finish = (r: SledResult) => {
    setPlay(null);
    setOverPlace(null);
    if (!r.landed) return;
    const e = game
      .dispatch({ type: 'sled/landed', bumps: r.bumps, hats: r.hats })
      .find((x) => x.type === 'sled/prize');
    if (!e) return;
    const found = e.full ? t.full : e.item ? t.got(data.itemById[e.item]!.name) : '';
    setEnd({ ...r, first: e.first, found });
    say(e.first ? t.says.first : e.best ? t.says.best : t.says.again);
  };
  return (
    <div class="stack center" data-testid="sled">
      <p class="notice">{end?.first ? t.first : rides > 0 ? t.after : t.intro}</p>
      <p class="muted small">{mine ? t.with(petName(mine)) : t.lent}</p>
      {end && (
        <p data-testid="sled-end">
          <strong>{sledText.hits(end.bumps, end.buried)}</strong>
          {end.hats.length > 0 && (
            <span class="small">
              <br />
              {sledText.hats([...new Set(end.hats)].map((h) => HAT_NAMES[h]))}
            </span>
          )}
          {end.found && (
            <span class="small">
              <br />
              {end.found}
            </span>
          )}
        </p>
      )}
      <button
        type="button"
        class="button button--primary"
        style={{ flexDirection: 'column', gap: 2 }}
        onClick={go}
        data-testid="sled-go"
      >
        <span>🛷 {rides > 0 ? t.more : t.go}</span>
        <span class="small">{find ? t.find : t.found}</span>
      </button>
      {best !== null && (
        <p class="muted small" data-testid="sled-best">
          {best === 0 ? t.clean : t.record(best)}
        </p>
      )}
      {play && (
        <ScenePlayer
          scene={(s) => s.sledMinigame}
          plan={{ from: 0, pup: play.pup }}
          labels={play.labels}
          title={sledText.title}
          help={sledText.help}
          fluid
          onFinish={finish}
        />
      )}
    </div>
  );
}
