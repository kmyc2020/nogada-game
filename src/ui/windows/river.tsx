/** 언 강(M9-61 나): 진짜 내 무기와 싸움 펫으로 얼음 위의 싸움. 이기면 다음 판이 열리고, 곰은 하루 한 번 물고기를 준다 */
import { useState } from 'preact/hooks';
import { petName, petOf, soarOf } from '../../core/pets';
import { seedToString } from '../../core/rng';
import { bearFriend, riverFish, riverOpen, riverTold, riverWins } from '../../core/river';
import { riverKit, type RiverKit } from '../../core/riverKit';
import { RIVER_ROOMS, type RiverRoom } from '../../data/river';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { withOne } from '../howText';
import { iceText } from '../iceText';
import { useSay, type WindowProps } from '../village/kit';

const t = iceText.river;

export function RiverWindow({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say } = useSay();
  const [play, setPlay] = useState<{
    room: RiverRoom;
    seed: string;
    kit: RiverKit;
    labels: Readonly<Record<string, string>>;
  } | null>(null);
  const kit = riverKit(state, data);
  const friend = bearFriend(state);
  const fish = riverFish(state);
  const names = (kit?.mates ?? []).flatMap(({ no }) => {
    const pet = petOf(state, data, no) ?? soarOf(state, data);
    return pet ? [petName(pet)] : [];
  });
  const go = (room: RiverRoom) => {
    if (!kit) return;
    const alone = kit.mates.length === 0 && { 'tip.saved': t.aloneSaved };
    const labels = { ...iceText.labels, ...alone };
    setPlay({
      room,
      kit,
      seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      labels: riverTold(state, room) ? labels : withOne(labels, 'ice', [`ice.${room}`]),
    });
    game.dispatch({ type: 'river/start', room });
  };
  const won = (room: RiverRoom) => {
    const e = game.dispatch({ type: 'river/won', room }).find((x) => x.type === 'river/prize');
    if (!e) return;
    const next = (room + 1) as RiverRoom;
    say(
      e.full
        ? t.full
        : e.item
          ? t.got(data.itemById[e.item]!.name)
          : !e.first
            ? t.again
            : room === 2
              ? t.bear
              : t.open(next),
    );
  };
  return (
    <div class="stack center" data-testid="river">
      <p class="notice">{friend ? t.friend : t.intro}</p>
      <p class="muted small">
        {!kit ? t.unarmed : names.length > 0 ? t.with(names.join(', ')) : t.alone}
      </p>
      {kit?.resting.soul && <p class="muted small">{t.rest.soul}</p>}
      {kit?.resting.body && <p class="muted small">{t.rest.body}</p>}
      {RIVER_ROOMS.map((room) => {
        const open = riverOpen(state, room);
        const wins = riverWins(state, room);
        return (
          <button
            key={room}
            type="button"
            class={`button ${open && wins === 0 ? 'button--primary' : ''}`}
            style={{ flexDirection: 'column', gap: 2 }}
            disabled={!open || !kit}
            onClick={() => go(room)}
            data-testid={`river-${room + 1}`}
          >
            <span>
              {room === 2 ? '🐻' : '🧊'} {iceText.room(room)}
            </span>
            <span class="small">
              {!open
                ? t.shut
                : room === 2 && friend
                  ? fish
                    ? t.fish(data.itemById[fish]!.name)
                    : t.eaten
                  : wins > 0
                    ? t.won
                    : room === 2
                      ? t.bearSub
                      : iceText.labels[`room.${room}.sub`]}
            </span>
          </button>
        );
      })}
      {play && (
        <ScenePlayer
          scene={(s) => s.hordeMinigame}
          plan={{ seed: play.seed, from: play.room, only: true, ice: play.kit }}
          labels={play.labels}
          title={iceText.title}
          help={play.kit.mates.length > 0 ? iceText.help : t.aloneHelp}
          fluid
          onFinish={({ won: done }) => {
            setPlay(null);
            if (done) won(play.room);
          }}
        />
      )}
    </div>
  );
}
