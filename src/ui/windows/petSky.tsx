/** 하늘 날기(M9-05 ③): 하늘을 나는 펫의 등에 타고 구름 위 섬을 찾아다닌다 */
import { useMemo, useState } from 'preact/hooks';
import { seasonOf } from '../../core/calendar';
import { petLook, type Pet } from '../../core/pets';
import { flewToday, skyBlock, skyIsles } from '../../core/petSky';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { petText } from '../petText';
import { useSay } from '../village/kit';

const t = petText.sky;

export function SkyRide({ pet, state, data }: { pet: Pet; state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [flying, setFlying] = useState(false);
  const { ride } = pet.def;
  const plan = useMemo(
    () =>
      flying && ride
        ? {
            seed: `${state.meta.seed}/${state.clock.day}`,
            pet: { emoji: pet.def.emoji, look: petLook(data, pet), speed: ride.speed },
            region: data.mapByRegion[state.player.regionId]!,
            season: seasonOf(data, state.clock.day).id,
            isles: skyIsles(state, data).map(({ def, loot }) => ({
              id: def.id,
              name: def.name,
              emoji: def.emoji,
              color: def.color,
              open: flewToday(state) && state.pets.sky.got.includes(def.id),
              loot: loot.map((l) => ({ emoji: data.itemById[l.itemId]!.emoji, qty: l.qty })),
            })),
          }
        : null,
    [flying],
  );
  if (!ride?.sky) return null;
  const { sky } = data.pets;
  const block = skyBlock(state, data, pet.own.no);
  return (
    <div class="notice stack stack--tight" data-testid="pet-sky">
      <strong>🌤️ {t.title}</strong>
      <span>{t.desc}</span>
      {block === 'sky-done' ? (
        <p class="center muted small">{t.tomorrow}</p>
      ) : (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={block !== null}
          onClick={() => {
            if (!rejected(game.dispatch({ type: 'sky/fly', pet: pet.own.no }))) setFlying(true);
          }}
          data-testid="sky-go"
        >
          {block === 'not-enough-time'
            ? t.late
            : block === 'storage-full'
              ? t.full
              : flewToday(state)
                ? t.again
                : t.go(sky.hours)}
        </button>
      )}
      <span class="muted small">{t.seen(state.pets.sky.seen.length, sky.isles.length)}</span>
      {flying && plan && (
        <ScenePlayer
          scene={(s) => s.skyMinigame}
          fluid
          plan={plan}
          labels={t.labels}
          title={t.title}
          help={t.help}
          onReport={(action) => ({
            ok: !game.dispatch(action).some((e) => e.type === 'action/rejected'),
          })}
          onFinish={({ found }) => {
            setFlying(false);
            say({ message: t.got(found), celebrate: found > 0 });
          }}
        />
      )}
    </div>
  );
}
