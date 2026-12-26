/** 맛보기: 새로 짠 첫 5분(M9-72). 주소 `?try=first`, 싸움부터 `?try=first.2`, 주막부터 `?try=first.4` */
import { useEffect, useState } from 'preact/hooks';
import { seedToString } from '../../core/rng';
import { createInitialState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import type { FirstPlan, FirstResult } from '../../minigames/first';
import { createGameStore } from '../../store/gameStore';
import { ScenePlayer } from '../chunks';
import { Dialog } from '../components/Dialog';
import { firstText as t } from '../firstText';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { installTestHooks } from '../testHooks';

const seed = () => seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!);
const labels = { ...lateText.arena.labels, ...packText.labels, ...t.labels };

/** 마우스가 있으면 바로 쳐 넣게 커서를 둔다. 폰에서는 글자판이 저절로 튀어나오지 않게 둔다 */
const focusOnPc = (el: HTMLInputElement | null) => {
  if (el && document.activeElement !== el && matchMedia('(pointer: fine)').matches) el.select();
};

export function TryFirst({ data, fieldId }: { data: GameData; fieldId?: string | null }) {
  const [config] = useState(() => combatOf(data.combat));
  const make = (from: FirstPlan['from']): FirstPlan => ({
    seed: seed(),
    config,
    region: data.maps.maps.find((m) => m.region === 'region.mulbitnaru')!,
    walk: data.maps.walk,
    from,
    name: t.name,
    named: false,
  });
  const [plan, setPlan] = useState(() => {
    const at = (fieldId ?? '').split('.')[1];
    return make(at === '2' ? 2 : at === '4' ? 4 : 1);
  });
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState<string>(t.name);
  const [end, setEnd] = useState<FirstResult | null>(null);
  useEffect(
    () =>
      installTestHooks(createGameStore(data, createInitialState(data, { seed: 'first', now: 0 }))),
    [],
  );
  const home = () => location.assign(location.pathname);
  const again = () => {
    setEnd(null);
    setName(t.name);
    setPlan(make(1));
  };
  const settle = (e: Event) => {
    e.preventDefault();
    // 판이 들고 있는 계획에 그대로 적어 돌려준다
    plan.name = name.trim() || t.name;
    plan.named = true;
    setNaming(false);
  };
  if (!end)
    return (
      <>
        <ScenePlayer
          key={plan.seed}
          scene={(s) => s.firstMinigame}
          plan={plan}
          labels={labels}
          title={t.title}
          help={t.help}
          noFinish
          onFinish={setEnd}
          hold={naming}
          onReport={() => {
            setNaming(true);
            return { ok: true };
          }}
        />
        {naming && (
          <form class="first-name" onSubmit={settle} data-testid="first-name">
            <label for="first-name-input">🐶 {t.nameLabel}</label>
            <div class="pet-name">
              <input
                id="first-name-input"
                type="text"
                maxLength={6}
                value={name}
                autocomplete="off"
                ref={focusOnPc}
                onInput={(e) => setName(e.currentTarget.value)}
              />
              <button type="submit" class="button button--primary">
                {t.nameOk}
              </button>
            </div>
          </form>
        )}
      </>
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
