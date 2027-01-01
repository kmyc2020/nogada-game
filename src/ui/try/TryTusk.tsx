/** 맛보기: 엄니 거는 날(M9-76e). 주소 `?try=tusk`, 건배부터는 `.toast` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { ToastResult } from '../../minigames/together/toastScene';
import type { TuskResult } from '../../minigames/together/tuskScene';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';
import { toastText as b, tuskText as t } from '../togetherText';

interface Round {
  n: number;
  part: 'tusk' | 'toast';
  from: number;
  how: boolean;
}
export function TryTusk({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [round, setRound] = useState<Round>({
    n: 0,
    part: (fieldId ?? '').endsWith('.toast') ? 'toast' : 'tusk',
    from: 0,
    how: true,
  });
  const [lost, setLost] = useState<TuskResult | null>(null);
  const [end, setEnd] = useState<ToastResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'tusk', now: 0 })));
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (part: Round['part'], how: boolean, from = 0) => {
    setLost(null);
    setEnd(null);
    setRound({ n: round.n + 1, part, from, how });
  };
  if (!lost && !end)
    return round.part === 'tusk' ? (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.tuskMinigame}
        plan={{ from: round.from }}
        labels={withHow(t.labels, 'tusk', round.how)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={(r: TuskResult) => (r.won ? go('toast', true) : setLost(r))}
      />
    ) : (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.toastMinigame}
        plan={{}}
        labels={withHow(b.labels, 'toast', round.how)}
        title={b.title}
        help={b.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  const button = (label: string, act: () => void, id: string, main = false) => (
    <button
      type="button"
      class={main ? 'button button--primary' : 'button'}
      onClick={act}
      data-testid={id}
    >
      {label}
    </button>
  );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        {lost && (
          <>
            <h2 class="dialog__title center">🐗 {t.lost}</h2>
            <p class="center">{t.tip}</p>
            <p class="small center">{t.score(lost.nears, lost.bangs)}</p>
          </>
        )}
        {end && (
          <>
            <h2 class="dialog__title center">🍻 {end.won ? b.done : b.stopped}</h2>
            {end.won && (
              <p class="center">
                <strong>{b.after}</strong>
              </p>
            )}
            <p class="small center">{b.score(end.great, end.best, end.bills)}</p>
          </>
        )}
        <p class="muted small center">{b.note}</p>
        <div class="button-row">
          {lost
            ? button(t.retry, () => go('tusk', false, lost.act), 'try-retry', true)
            : button(b.parts[0], () => go('tusk', false), 'try-again', true)}
          {end && button(b.parts[1], () => go('toast', false), 'try-toast')}
          {button(b.how, () => go('tusk', true), 'try-how')}
          {button(b.home, home, 'try-back')}
        </div>
      </Dialog>
    </main>
  );
}
