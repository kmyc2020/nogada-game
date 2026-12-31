/** 맛보기: 달래와 씨름꾼 쫓아내기(M9-76a). 주소 `?try=together`, 맏형부터는 `.3` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { BrawlPlan, BrawlResult } from '../../minigames/together';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';
import { brawlText as t } from '../togetherText';

export function TryTogether({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [round, setRound] = useState<{ n: number; plan: BrawlPlan; how: boolean }>(() => {
    const at = Number((fieldId ?? '').split('.')[1]);
    return { n: 0, how: true, plan: { from: at === 2 || at === 3 ? at - 1 : 0, seed: 'try0' } };
  });
  const [end, setEnd] = useState<BrawlResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'brawl', now: 0 })));
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: number, how = false) => {
    setEnd(null);
    setRound({ n: round.n + 1, how, plan: { from, seed: `try${round.n + 1}` } });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.brawlMinigame}
        plan={round.plan}
        labels={withHow(t.labels, 'brawl', round.how)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🥄 {end.won ? t.done : t.stopped}</h2>
        {end.won && (
          <p class="center">
            <strong>{t.after}</strong>
          </p>
        )}
        <p class="small center">{t.score(Math.round(end.ms / 1000), end.best, end.falls)}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {t.parts.map((name, i) => (
            <button
              key={name}
              type="button"
              class={i === 0 ? 'button button--primary' : 'button'}
              onClick={() => go(i * 2)}
              data-testid={`try-from-${i + 1}`}
            >
              {name}
            </button>
          ))}
          <button type="button" class="button" onClick={() => go(0, true)} data-testid="try-drill">
            {t.again}
          </button>
          <button type="button" class="button" onClick={home} data-testid="try-back">
            {t.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
