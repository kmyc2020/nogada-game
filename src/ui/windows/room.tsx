/** 집 꾸미기(M8-04): 벽과 바닥의 자리에 장날의 상·사냥 기념물·산 꾸미개를 놓는다. 힘은 없고 보기 좋을 뿐이다 */
import { useState } from 'preact/hooks';
import { roomPieces } from '../../core/fair';
import { companions } from '../../core/pets';
import { useGameContext } from '../../store/useGame';
import { fairText } from '../fairText';
import { formatMoney } from '../format';
import { useSay, type WindowProps } from '../village/kit';

const t = fairText.room;
const WALL = 4;

export function RoomView({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { rejected, say } = useSay();
  const [spot, setSpot] = useState<number | null>(null);
  const pieces = roomPieces(state, data);
  const { room } = state.fair;
  const put = (piece: string | null) => {
    if (spot === null) return;
    if (!rejected(game.dispatch({ type: 'room/put', spot, piece }))) setSpot(null);
  };
  const buy = (id: string, name: string) => {
    if (rejected(game.dispatch({ type: 'room/buy', piece: id }))) return;
    say(t.bought(name));
    put(id);
  };
  return (
    <section class="stack stack--tight" data-testid="room">
      <h3 class="section-title">🏠 {t.title}</h3>
      <div class="room">
        {room.map((id, i) => {
          const piece = pieces.find((p) => p.id === id);
          return (
            <button
              key={i}
              type="button"
              class={`room__spot${i < WALL ? ' is-wall' : ''}${piece ? ' is-full' : ''}${i === spot ? ' is-on' : ''}`}
              aria-label={`${t.spot(i + 1)}: ${piece?.name ?? t.empty}`}
              aria-pressed={i === spot}
              onClick={() => setSpot(i === spot ? null : i)}
              data-testid={`room-${i}`}
            >
              {piece?.emoji ?? '＋'}
            </button>
          );
        })}
        <span class="room__pets" aria-hidden="true">
          {companions(state, data)
            .slice(0, 4)
            .map((p) => p.def.emoji)
            .join(' ')}
        </span>
      </div>
      {spot === null ? (
        <p class="muted center">{t.pick}</p>
      ) : (
        <div class="stack stack--tight" data-testid="room-pick">
          <strong>{t.choose}</strong>
          {room[spot] && (
            <button type="button" class="button" onClick={() => put(null)} data-testid="room-clear">
              {t.clear}
            </button>
          )}
          {pieces.map((p) => (
            <button
              key={p.id}
              type="button"
              class="button warp"
              disabled={
                p.owned ? room[spot] === p.id : p.price === null || state.player.money < p.price
              }
              onClick={() => (p.owned ? put(p.id) : buy(p.id, p.name))}
              data-testid={p.id}
            >
              <span class="warp__face" aria-hidden="true">
                {p.emoji}
              </span>
              <span class="warp__body">
                <strong>{p.name}</strong>
              </span>
              <small>
                {p.owned
                  ? room.includes(p.id)
                    ? t.placed
                    : t.owned
                  : p.price === null
                    ? t.locked
                    : formatMoney(p.price)}
              </small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
