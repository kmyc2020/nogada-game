/** 눈보라 능선(M9-64 나): 눈덩이에 올라타 굴리며 눈거인까지. 넘은 등성이부터 다시 할 수 있고, 거인은 하루 한 번 눈 속의 것을 준다 */
import { useEffect, useState } from 'preact/hooks';
import { setOverPlace } from '../../audio/cue';
import type { Pup } from '../../core/duelMate';
import { petName, petsOf, PUPPY, pupOf } from '../../core/pets';
import { giantFriend, riverFish, riverOpen, riverTold, riverWins } from '../../core/river';
import { seedToString } from '../../core/rng';
import { RIVER_ROOMS, type RiverRoom } from '../../data/river';
import type { RidgeResult } from '../../minigames/ridge';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { withHow } from '../howText';
import { ridgeText } from '../ridgeText';
import { useSay, type WindowProps } from '../village/kit';

const t = ridgeText.place;
const site = 'ridge';

export function RidgeWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [play, setPlay] = useState<{
    from: RiverRoom;
    seed: string;
    pup: Pup;
    labels: Readonly<Record<string, string>>;
  } | null>(null);
  const [end, setEnd] = useState<RidgeResult | null>(null);
  useEffect(() => () => setOverPlace(null), []);
  const pups = petsOf(state, data).filter((p) => p.own.kind === PUPPY);
  // 데리고 다니는 강아지가 먼저
  const mine = pups.find((p) => state.pets.with.includes(p.own.no)) ?? pups[0] ?? null;
  const go = (from: RiverRoom) => {
    setPlay({
      from,
      seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      pup: mine ? pupOf(mine) : 'pup',
      labels: withHow(ridgeText.labels, 'ridge', !riverTold(state, from, site)),
    });
    game.dispatch({ type: 'river/start', site, room: from });
  };
  const finish = (r: RidgeResult) => {
    const from = play!.from;
    setPlay(null);
    setOverPlace(null);
    if (r.won) setEnd(r);
    // 넘은 등성이는 그만두어도 남는다
    for (const room of RIVER_ROOMS.slice(from, from + r.passed)) {
      const e = game
        .dispatch({ type: 'river/won', site, room })
        .find((x) => x.type === 'river/prize');
      if (!e) continue;
      if (e.full) say(t.full);
      else if (e.item) say(t.got(data.itemById[e.item]!.name));
      else if (!e.first) say(t.again);
      else say(room === 2 ? t.first : t.open(ridgeText.rooms[room + 1]!));
    }
  };
  return (
    <div class="stack center" data-testid="ridge">
      <p class="notice">{giantFriend(state) ? t.friend : t.intro}</p>
      <p class="muted small">{mine ? t.with(petName(mine)) : t.lent}</p>
      {end && (
        <p data-testid="ridge-end">
          <strong>{ridgeText.size(end.best)}</strong>
          <br />
          <span class="small">
            {ridgeText.score(end.eaten, end.falls, Math.round(end.ms / 1000))}
          </span>
        </p>
      )}
      {RIVER_ROOMS.map((room) => {
        const open = riverOpen(state, room, site);
        const wins = riverWins(state, room, site);
        const gift = room === 2 && wins > 0 ? riverFish(state, site) : null;
        return (
          <button
            key={room}
            type="button"
            class={`button ${open && wins === 0 ? 'button--primary' : ''}`}
            style={{ flexDirection: 'column', gap: 2 }}
            disabled={!open}
            onClick={() => go(room)}
            data-testid={`ridge-${room + 1}`}
          >
            <span>
              {room === 2 ? '☃️' : '⛰️'} {ridgeText.rooms[room]}
            </span>
            <span class="small">
              {!open
                ? t.shut
                : wins === 0
                  ? t.subs[room]
                  : room < 2
                    ? t.won
                    : gift
                      ? t.gift(data.itemById[gift]!.name)
                      : t.taken}
            </span>
          </button>
        );
      })}
      {play && (
        <ScenePlayer
          scene={(s) => s.ridgeMinigame}
          plan={{ from: play.from, seed: play.seed, pup: play.pup }}
          labels={play.labels}
          title={ridgeText.title}
          help={ridgeText.help}
          fluid
          onFinish={finish}
        />
      )}
    </div>
  );
}
