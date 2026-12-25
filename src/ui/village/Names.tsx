/** 별명(M9-40d, IDEAS 25가): 얻으면 한 번 알리고, 장부에서 하나를 골라 단다 */
import { useEffect } from 'preact/hooks';
import { newNicknames } from '../../core/nicknames';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { nicknameById, NICKNAMES } from '../../data/talk';
import { useGame, useGameContext } from '../../store/useGame';
import { nameText as t } from '../nameText';
import { Help } from './kit';

/** 마을에 서 있고 다른 알림이 없을 때만 떠 있다. 그래서 별명은 창을 닫은 뒤에 알린다 */
export function NameWatch({ onNews }: { onNews(text: string): void }) {
  const { game } = useGameContext();
  const fresh = useGame((s, data) => newNicknames(s, data).length);
  useEffect(() => {
    if (fresh === 0) return;
    const first = game.getState().talk.got.length === 0;
    const e = game.dispatch({ type: 'talk/count' }).find((x) => x.type === 'talk/named');
    if (e?.type !== 'talk/named') return;
    const { emoji, name } = nicknameById(e.ids[0]!)!;
    const news = e.ids.length > 1 ? t.many(e.ids.length, name) : t.one(emoji, name);
    onNews(first ? `${news}\n${t.where}` : news);
  }, [fresh]);
  return null;
}

export function NamesView({ state }: { state: GameState; data: GameData }) {
  const { game } = useGameContext();
  const { got, name } = state.talk;
  const mine = NICKNAMES.filter((n) => got.includes(n.id));
  return (
    <div class="stack" data-testid="names">
      <section class="stack stack--tight">
        <h3 class="section-title">🏷️ {t.got(mine.length, NICKNAMES.length)}</h3>
        {mine.length === 0 && <p class="muted">{t.none}</p>}
        <div class="names">
          {mine.map((n) => (
            <button
              key={n.id}
              type="button"
              class={`names__row${n.id === name ? ' is-on' : ''}`}
              aria-pressed={n.id === name}
              onClick={() => game.dispatch({ type: 'talk/name', id: n.id === name ? null : n.id })}
              data-testid={`name-${n.id}`}
            >
              <span aria-hidden="true">{n.emoji}</span>
              <strong>{n.name}</strong>
              {n.id === name && <span class="badge badge--accent">{t.worn}</span>}
            </button>
          ))}
        </div>
        <Help>
          {t.help.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </Help>
      </section>
      <section class="stack stack--tight">
        <h3 class="section-title">❔ {t.left}</h3>
        <ul class="names names--left" data-testid="names-left">
          {NICKNAMES.filter((n) => !got.includes(n.id)).map((n) => (
            <li key={n.id} class="names__row">
              {n.hint}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
