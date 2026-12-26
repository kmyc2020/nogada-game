/** 맛보기: 다 키운 전설 넷(M9-70b). 주소 `?try=pack.max`, 셋째 싸움부터는 `?try=pack.max.3` */
import { useState } from 'preact/hooks';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { MaxPlan, MaxResult } from '../../minigames/pack/max';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { lateText } from '../lateText';
import { packText } from '../packText';

const t = packText.max;
const labels = { ...lateText.arena.labels, ...packText.labels };

export function TryPackMax(p: { data: GameData; from: number; seed(): string; home(): void }) {
  const [plan, setPlan] = useState<MaxPlan>(() => ({
    seed: p.seed(),
    config: combatOf(p.data.combat),
    from: p.from,
  }));
  const [end, setEnd] = useState<MaxResult | null>(null);
  if (!end)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.packMaxMinigame}
        plan={plan}
        labels={labels}
        title={t.title}
        help={t.help}
        noFinish
        onFinish={setEnd}
      />
    );
  return (
    <main class="try-pal">
      <Dialog label={t.title} testId="try-result" onClose={p.home}>
        <h2 class="dialog__title center">{t.won}</h2>
        <p class="center">
          {end.lumpMs > 0 && (
            <>
              {t.lump(end.lumpMs)}
              <br />
            </>
          )}
          {t.all(end.all)}
          <br />
          {end.most > 0 && (
            <>
              {t.most(end.most)}
              <br />
            </>
          )}
          {packText.links(end.links)}
        </p>
        <p class="muted small center">{packText.note}</p>
        <div class="button-row">
          <button
            type="button"
            class="button button--primary"
            onClick={() => {
              setEnd(null);
              setPlan({ ...plan, seed: p.seed(), from: 0 });
            }}
            data-testid="try-again"
          >
            {packText.again}
          </button>
          <button type="button" class="button" onClick={p.home} data-testid="try-back">
            {packText.home}
          </button>
        </div>
      </Dialog>
    </main>
  );
}
