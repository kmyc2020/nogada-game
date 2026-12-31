/** 맛보기: 세 번 진화하는 나의 1부(M9-87). `?try=self`, 그림자 끝부터 `.wake`, 뒤의 대숲만 `.grove` */
import { useEffect, useState } from 'preact/hooks';
import { hushNature, setOverPlace } from '../../audio/cue';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { SelfPlan, SelfResult } from '../../minigames/self';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { withHow } from '../howText';
import { selfText as t } from '../selfText';
import { installTestHooks } from '../testHooks';

export function TrySelf({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const planOf = (n: number, from: SelfPlan['from']): SelfPlan => ({
    seed: `self${n}`,
    config: combatOf(data.combat),
    words: t.words,
    from,
  });
  const [round, setRound] = useState<{ n: number; plan: SelfPlan }>(() => {
    const at = (fieldId ?? '').split('.')[1];
    return { n: 0, plan: planOf(0, at === 'wake' ? 'wake' : at === 'grove' ? 'last' : 'first') };
  });
  const [end, setEnd] = useState<SelfResult | null>(null);
  useEffect(() => {
    installTestHooks(createGameStore(data, createInitialState(data, { seed: 'self', now: 0 })));
    setOverPlace({ ground: 'night', sea: 0 });
    return () => {
      hushNature(false);
      setOverPlace(null);
    };
  }, []);
  const home = () => location.assign(location.pathname);
  const go = (from: SelfPlan['from']) => {
    setEnd(null);
    setRound({ n: round.n + 1, plan: planOf(round.n + 1, from) });
  };
  if (!end)
    return (
      <ScenePlayer
        key={round.n}
        scene={(s) => s.selfMinigame}
        plan={round.plan}
        labels={withHow(t.labels, 'self', round.n === 0)}
        title={t.title}
        help={t.help}
        fluid
        noFinish
        onFinish={setEnd}
      />
    );
  const button = (label: string, id: string, onClick: () => void, first = false) => (
    <button
      type="button"
      class={first ? 'button button--primary' : 'button'}
      onClick={onClick}
      data-testid={id}
    >
      {label}
    </button>
  );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={home}>
        <h2 class="dialog__title center">🌙 {t.done}</h2>
        <p class="center">{t.score(end.kills, end.most)}</p>
        <p class="muted small center">{t.note}</p>
        <div class="button-row">
          {button(t.again, 'try-wake', () => go('wake'), true)}
          {button(t.grove, 'try-grove', () => go('last'))}
        </div>
        <div class="button-row">
          {button(t.whole, 'try-again', () => go('first'))}
          {button(t.home, 'try-back', home)}
        </div>
      </Dialog>
    </main>
  );
}
