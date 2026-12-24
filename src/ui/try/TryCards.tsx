/** 맛보기: 그림패(M9-20d). 주소 `?try=cards` 또는 `?try=cards.3`처럼 몇째 이웃과 바로 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { CardRival } from '../../data/schema';
import type { CardsPlan } from '../../minigames/fair';
import { cardText, fairText } from '../fairText';
import { cardsPlan, cardsScene, deckLine } from '../windows/cards';

const t = cardText.try;
const STRONG = { 'card.fox': 3, 'card.tiger': 3, 'card.deer': 2, 'card.moon': 1, 'card.owl': 1 };

export function TryCards({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const { rivals, starter } = data.cards;
  const make = (r: CardRival, told: boolean, strong: boolean): CardsPlan =>
    cardsPlan(
      data,
      r,
      strong ? STRONG : starter,
      seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
      told ? r.tips[1] : null,
    );
  const [strong, setStrong] = useState(false);
  const [plan, setPlan] = useState<CardsPlan | null>(() => {
    const r = rivals[Number((fieldId ?? '').split('.')[1]) - 1];
    return r ? make(r, false, false) : null;
  });
  const [last, setLast] = useState<boolean | null>(null);
  if (plan)
    return cardsScene(plan, (r) => {
      setLast(r.won);
      setPlan(null);
    });
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.note}</p>
      {cardText.help.map((line) => (
        <p key={line} class="small">
          {line}
        </p>
      ))}
      {last !== null && (
        <p class="notice" role="status">
          {last ? fairText.try.won : fairText.try.lost}
        </p>
      )}
      <label>
        <input
          type="checkbox"
          checked={strong}
          onChange={(e) => setStrong(e.currentTarget.checked)}
        />{' '}
        {t.strong} {deckLine(data, STRONG)}
      </label>
      {rivals.map((r, i) => (
        <section key={r.id}>
          <h2>
            {i + 1}. {data.neighbors.people.find((n) => n.id === r.who)!.name}
          </h2>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => setPlan(make(r, false, strong))}
              data-testid={`cards-${i + 1}`}
            >
              {cardText.go(1).replace(/ \(.*/, '')}
            </button>
            <button type="button" class="button" onClick={() => setPlan(make(r, true, strong))}>
              {t.tips}
            </button>
          </div>
        </section>
      ))}
      <button
        type="button"
        class="button button--primary"
        onClick={() => location.assign(location.pathname)}
      >
        {fairText.try.back}
      </button>
    </main>
  );
}
