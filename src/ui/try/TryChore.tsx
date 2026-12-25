/** 맛보기: 짧은 일(M9-30g). 주소 `?try=chore`. 마을에서 하는 일은 `?try=today.<이름>`으로 마을을 연다 */
import { useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import type { GameData, HappeningDef } from '../../data';
import type { ChorePlan } from '../../minigames/chore';
import { choreText as t } from '../choreText';
import { fairText } from '../fairText';
import { choreScene } from '../windows/happening';

export function TryChore({ data }: { data: GameData }) {
  const [plan, setPlan] = useState<ChorePlan | null>(null);
  const [last, setLast] = useState<string | null>(null);
  if (plan)
    return choreScene(plan, ({ won }) => {
      setLast(won ? t.try.done(plan.title) : null);
      setPlan(null);
    });
  const start = ({ id, name, play }: HappeningDef) => {
    if (play.kind !== 'board')
      return location.assign(`${location.pathname}?try=today.${id.slice('happening.'.length)}`);
    const seed = seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
    setPlan({ board: play.board, skin: play.skin, seed, hard: false, title: name });
  };
  return (
    <main class="try-pal">
      <h1>{t.try.title}</h1>
      <p class="muted small">{t.try.note}</p>
      {last && (
        <p class="notice" role="status" data-testid="chore-last">
          {last}
        </p>
      )}
      {data.happenings.kinds
        .filter((k) => !k.spots)
        .map((k) => (
          <button
            key={k.id}
            type="button"
            class="button"
            onClick={() => start(k)}
            data-testid={k.id}
          >
            {k.emoji} {k.name}
          </button>
        ))}
      <button type="button" class="button" onClick={() => location.assign(location.pathname)}>
        {fairText.try.back}
      </button>
    </main>
  );
}
