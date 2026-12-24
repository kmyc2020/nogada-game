/** 하루 한 번 큰 부탁(M9-05 ②): 전설부터 저마다 하나씩 들어준다 */
import { useState } from 'preact/hooks';
import { petName, type Pet } from '../../core/pets';
import { favorsOf, petFavorBlock, recallDoors } from '../../core/petFavor';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { useGameContext } from '../../store/useGame';
import { petText } from '../petText';
import { useSay } from '../village/kit';

const t = petText.favor;

export function Favor(p: { pet: Pet; state: GameState; data: GameData; onDone(): void }) {
  const { pet, state, data } = p;
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const { favor } = pet.def;
  const doors = favor?.kind === 'recall' ? recallDoors(state, data) : [];
  const [picked, setPicked] = useState<string | null>(null);
  if (!favor) return null;
  const door = doors.find((d) => d.door.id === picked) ?? doors[0];
  const block = petFavorBlock(state, data, pet.own.no, door?.door.id ?? null);
  const today = favorsOf(state);
  const ask = () => {
    const events = game.dispatch({
      type: 'pet/favor',
      pet: pet.own.no,
      door: door?.door.id ?? null,
    });
    if (rejected(events)) return;
    p.onDone();
    const e = events.find((x) => x.type === 'pet/favored');
    if (e?.type !== 'pet/favored') return;
    const where = e.field ? data.fieldById[e.field]!.name : null;
    const foe = door ? data.enemyById[door.foeId]!.name : '';
    say({ message: t.done[e.kind](e.n, where ?? foe), celebrate: true });
  };
  const called =
    favor.kind === 'recall' && today.door
      ? data.fields.fields.find((f) => f.doors.some((d) => d.id === today.door))
      : null;
  return (
    <div class="notice stack stack--tight" data-testid="pet-favor">
      <strong>
        {favor.emoji} {t.title} · {favor.name}
      </strong>
      <span>{favor.desc}</span>
      {doors.length > 0 && block !== 'favor-done' && (
        <div class="chips" role="group" aria-label={t.pick}>
          {doors.map((d) => (
            <button
              key={d.door.id}
              type="button"
              class="filter"
              aria-pressed={d === door}
              onClick={() => setPicked(d.door.id)}
              data-testid={`favor-${d.door.id}`}
            >
              {data.enemyById[d.foeId]!.emoji} {data.enemyById[d.foeId]!.name}
            </button>
          ))}
        </div>
      )}
      {block === 'favor-done' ? (
        <p class="center muted small" data-testid="favor-done">
          {favor.kind === 'flight' && today.flights > 0
            ? t.flights(today.flights)
            : called
              ? t.called(called.name)
              : t.tomorrow(petName(pet))}
        </p>
      ) : (
        <button
          type="button"
          class="button button--primary button--go"
          disabled={block !== null}
          onClick={ask}
          data-testid="favor-go"
        >
          {block === 'favor-idle' ? t.idle[favor.kind] : t.ask}
        </button>
      )}
    </div>
  );
}
