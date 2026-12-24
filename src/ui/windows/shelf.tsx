/** 집 전시대(M8-07e): 이웃 대패가 달아 준 자리에 아끼는 귀한 것을 올려 둔다 */
import { useState } from 'preact/hooks';
import { villageChanges } from '../../core/hunts';
import { shelfable, shelfLuck, shelfRoom } from '../../core/shelf';
import { useGameContext } from '../../store/useGame';
import {
  Help,
  itemEmoji,
  lotGrade,
  lotKeyOf,
  lotName,
  Tile,
  Tiles,
  useSay,
  type WindowProps,
} from '../village/kit';
import { fieldText } from '../fieldText';
import { windowText } from '../windowText';

const t = windowText.shelf;

export function ShelfView({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const { game } = useGameContext();
  const { rejected } = useSay();
  const [picking, setPicking] = useState(false);
  const room = shelfRoom(state, data);
  if (room <= 0) return null;
  const list = shelfable(state, data);
  const busy = !!state.jobs.active;
  return (
    <section class="stack stack--tight" data-testid="shelf">
      <h3 class="section-title">🖼️ {t.title}</h3>
      <div class="cabinet">
        <Tiles label={t.title}>
          {Array.from({ length: room }, (_, i) => {
            const it = state.shelf[i];
            return it ? (
              <Tile
                key={i}
                emoji={itemEmoji(data, it.itemId)}
                grade={lotGrade(data, it)}
                name={lotName(data, it)}
                sub={t.luck(shelfLuck(data, it.itemId, it.quality))}
                tone="up"
                disabled={busy}
                onPick={() => rejected(game.dispatch({ type: 'shelf/take', index: i }))}
                testId={`shelf-${i}`}
              />
            ) : (
              <Tile
                key={i}
                emoji="＋"
                name={t.empty}
                selected={picking}
                disabled={busy}
                onPick={() => setPicking(!picking)}
                testId={`shelf-${i}`}
              />
            );
          })}
        </Tiles>
      </div>
      {picking &&
        (list.length === 0 ? (
          <p class="empty">{t.none}</p>
        ) : (
          <>
            <p class="muted center">{t.pick}</p>
            <Tiles label={t.pick} testId="shelf-pick">
              {list.map((l) => (
                <Tile
                  key={lotKeyOf(l)}
                  emoji={itemEmoji(data, l.itemId)}
                  grade={lotGrade(data, l)}
                  name={lotName(data, l)}
                  count={l.qty}
                  sub={t.luck(shelfLuck(data, l.itemId, l.quality))}
                  tone="up"
                  onPick={() => {
                    const { itemId, age, quality } = l;
                    rejected(game.dispatch({ type: 'shelf/put', itemId, age, quality }));
                    setPicking(false);
                  }}
                />
              ))}
            </Tiles>
          </>
        ))}
      <Help>
        <p>{t.help}</p>
      </Help>
    </section>
  );
}

/** 이긴 최종 보스의 기념물(M8-06b): 저절로 놓이고, 마을에 남은 변화가 함께 적힌다 */
export function Trophies({ state, data }: Pick<WindowProps, 'state' | 'data'>) {
  const won = villageChanges(state, data);
  if (won.length === 0) return null;
  const title = fieldText.hunt.trophies;
  return (
    <section class="stack stack--tight" data-testid="trophies">
      <h3 class="section-title">🏆 {title}</h3>
      <ul class="plain-list stack stack--tight">
        {won.map((c) => (
          <li key={c.door} class="trait">
            <span aria-hidden="true" class="trait__emoji">
              {c.trophy.emoji}
            </span>
            <span>
              <strong>{c.trophy.name}</strong>
              <br />
              <small class="muted">
                {c.emoji} {fieldText.hunt.change(c.name, c.desc)}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
