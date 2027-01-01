/** 맛보기: 빨래 줄다리기(M9-76f). 주소 `?try=laundry`, 이불부터는 `.quilt`, 앞치마부터는 `.apron` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import type { LaundryResult } from '../../minigames/together/laundryScene';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { installTestHooks } from '../testHooks';
import { laundryText as t, toastText } from '../togetherText';

export function TryLaundry({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const name = fieldId ?? '';
  const [round, setRound] = useState({
    n: 0,
    from: name.endsWith('.apron') ? 4 : name.endsWith('.quilt') ? 3 : 0,
    how: true,
  });
  const [end, setEnd] = useState<LaundryResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'laundry', now: 0 })));
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: number, how = false) => {
    setEnd(null);
    setRound({ n: round.n + 1, from, how });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.laundryMinigame}
        plan={{ seed: `laundry${round.n}`, from: round.from }}
        labels={withHow(t.labels, 'laundry', round.how)}
        title={t.title}
        help={t.help}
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
        <h2 class="dialog__title center">🐐 {end.won ? t.done : t.lost}</h2>
        <p class="center">{end.won ? <strong>{t.after}</strong> : t.tip}</p>
        <p class="small center">{t.score(end.spare, end.tears, end.rides)}</p>
        <p class="muted small center">{toastText.note}</p>
        <div class="button-row">
          {!end.won && button(t.retry, () => go(end.saved), 'try-retry', true)}
          {button(t.again, () => go(0), 'try-again', end.won)}
          {button(toastText.how, () => go(0, true), 'try-how')}
          {button(toastText.home, home, 'try-back')}
        </div>
      </Dialog>
    </main>
  );
}
