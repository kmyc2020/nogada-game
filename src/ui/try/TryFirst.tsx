/** 맛보기: 새로 짠 첫 5분(M9-72). 주소 `?try=first`, 싸움부터 `?try=first.2`, 주막부터 `?try=first.4` */
import { useEffect, useState } from 'preact/hooks';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { createGameStore } from '../../store/gameStore';
import { ChunkWait, scenesChunk } from '../chunks';
import { Dialog } from '../components/Dialog';
import { firstText as t } from '../firstText';
import { installTestHooks } from '../testHooks';

export function TryFirst({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const scenes = scenesChunk.use();
  const [from, setFrom] = useState<1 | 2 | 4>(() => {
    const at = (fieldId ?? '').split('.')[1];
    return at === '2' ? 2 : at === '4' ? 4 : 1;
  });
  const [ended, setEnded] = useState(false);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'first', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  const again = () => {
    setFrom(1);
    setEnded(false);
  };
  if (scenes === null || scenes === 'failed') return <ChunkWait failed={scenes === 'failed'} />;
  if (!ended)
    return (
      <scenes.FirstStory data={data} title={t.title} from={from} onEnd={() => setEnded(true)} />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">{t.done}</h2>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={again}
            data-testid="try-again"
          >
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
