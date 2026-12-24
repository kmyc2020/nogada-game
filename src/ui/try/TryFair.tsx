/** 맛보기: 큰 장날 겨루기 네 가지(M8-04). 주소 `?try=fair` 또는 `?try=fair.race`처럼 바로 */
import { useState } from 'preact/hooks';
import type { FairKind } from '../../core/fairPlay';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import type { Look } from '../../data/schema';
import type { FairPlan } from '../../minigames/fair';
import { ScenePlayer } from '../chunks';
import { fairText } from '../fairText';

const t = fairText.try;
const KINDS = Object.keys(t.kinds) as FairKind[];
const RIVALS: Look[] = [
  { shirt: '#5d7a3f', hat: 'straw' },
  { shirt: '#8a3f7a', hat: 'gat' },
  { shirt: '#6b5a52', hat: 'none', beard: true },
  { shirt: '#26231f', hat: 'gat', beard: true },
];

export function TryFair({ fieldId }: { data: GameData; fieldId?: string | null }) {
  const [first, kindId, level] = (fieldId ?? '').split('.');
  const start = KINDS.find((k) => first === 'fair' && k === kindId);
  const make = (kind: FairKind, lv: number): FairPlan => ({
    kind,
    level: lv,
    edge: 1,
    seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
    rival: { name: t.levels[lv]!, look: RIVALS[lv]! },
  });
  const [plan, setPlan] = useState<FairPlan | null>(() =>
    start ? make(start, Math.min(3, Number(level) || 0)) : null,
  );
  const [last, setLast] = useState<boolean | null>(null);
  if (plan)
    return (
      <ScenePlayer
        key={plan.seed}
        scene={(s) => s.fairMinigame}
        plan={plan}
        labels={fairText.labels}
        title={fairText.labels[`title.${plan.kind}`]!}
        help={
          window.matchMedia('(pointer: coarse)').matches
            ? fairText.help.touch
            : fairText.help.pointer
        }
        onFinish={(r) => {
          setLast(r.won);
          setPlan(null);
        }}
      />
    );
  return (
    <main class="try-pal">
      <h1>{t.title}</h1>
      <p class="muted small">{t.note}</p>
      {last !== null && (
        <p class="notice" role="status">
          {last ? t.won : t.lost}
        </p>
      )}
      {KINDS.map((kind) => (
        <section key={kind}>
          <h2>{t.kinds[kind]}</h2>
          <div class="button-row">
            {t.levels.map((name, lv) => (
              <button
                key={name}
                type="button"
                class="button"
                onClick={() => setPlan(make(kind, lv))}
                data-testid={`${kind}-${lv}`}
              >
                {name}
              </button>
            ))}
          </div>
        </section>
      ))}
      <button
        type="button"
        class="button button--primary"
        onClick={() => location.assign(location.pathname)}
      >
        {t.back}
      </button>
    </main>
  );
}
