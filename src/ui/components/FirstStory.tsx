/** 새로 짠 첫 5분(M9-72): 나루에서 국 한 그릇까지. 새 게임의 시작과 맛보기가 함께 쓴다 */
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { seedToString } from '../../core/rng';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import { firstMinigame, type FirstPlan, type FirstResult } from '../../minigames/first';
import { useGameContext } from '../../store/useGame';
import { firstText as t } from '../firstText';
import { lateText } from '../lateText';
import { packText } from '../packText';
import { Dialog } from './Dialog';
import { MinigamePlayer } from './MinigamePlayer';

const labels = { ...lateText.arena.labels, ...packText.labels, ...t.labels };

/** 마우스가 있으면 바로 쳐 넣게 커서를 둔다. 폰에서는 글자판이 저절로 튀어나오지 않게 둔다 */
const focusOnPc = (el: HTMLInputElement | null) => {
  if (el && document.activeElement !== el && matchMedia('(pointer: fine)').matches) el.select();
};

/** 이야기만 한 번. 끝나면 지은 이름을 돌려준다 */
export function FirstStory(p: {
  data: GameData;
  title: string;
  from?: FirstPlan['from'];
  /** 다른 창이 떠 있다 */
  hold?: boolean;
  tools?: ComponentChildren;
  /** 이름을 지었다 */
  onName?(name: string): void;
  onEnd(result: FirstResult): void;
}) {
  const [plan] = useState<FirstPlan>(() => ({
    seed: seedToString(crypto.getRandomValues(new Uint32Array(1))[0]!),
    config: combatOf(p.data.combat),
    region: p.data.maps.maps.find((m) => m.region === 'region.mulbitnaru')!,
    walk: p.data.maps.walk,
    from: p.from ?? 1,
    name: t.name,
    named: false,
  }));
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState<string>(t.name);
  const settle = (e: Event) => {
    e.preventDefault();
    // 판이 들고 있는 계획에 그대로 적어 돌려준다
    plan.name = name.trim() || t.name;
    plan.named = true;
    p.onName?.(plan.name);
    setNaming(false);
  };
  return (
    <>
      <MinigamePlayer
        module={firstMinigame}
        plan={plan}
        labels={labels}
        title={p.title}
        help={t.help}
        noFinish
        tools={p.tools}
        onFinish={p.onEnd}
        hold={naming || !!p.hold}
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
}

/** 새 게임의 시작: 언제든 건너뛸 수 있다. 건너뛰어도 강아지와 달래의 부탁은 그대로다 */
export function FirstStart(p: {
  data: GameData;
  /** 끝났다. 강아지와 달래의 부탁은 이미 저장에 들어갔다 */
  onEnd(): void;
  /** 가진 저장을 불러오러 간다 */
  onLoad(): void;
}) {
  const { game } = useGameContext();
  /** 아직 이름을 안 지었으면 처음 이름. 이 일의 규칙은 이 묶음과 함께 받는다(core/reducerLate) */
  const meet = (name: string, then: () => void) => {
    game.dispatch({ type: 'first/meet', name });
    game.flush();
    then();
  };
  const [asking, setAsking] = useState(false);
  const [named, setNamed] = useState<string>(t.name);
  return (
    <>
      <FirstStory
        data={p.data}
        title={t.start}
        hold={asking}
        onName={setNamed}
        tools={
          <button
            type="button"
            class="button"
            onClick={() => setAsking(true)}
            data-testid="intro-skip"
          >
            {t.skip}
          </button>
        }
        onEnd={(r) => meet(r.name, p.onEnd)}
      />
      {asking && (
        <Dialog label={t.skip} testId="first-skip" onClose={() => setAsking(false)}>
          <h2 class="dialog__title">{t.skipAsk}</h2>
          <p>{t.skipNote}</p>
          <div class="button-row">
            <button
              type="button"
              class="button button--primary"
              onClick={() => setAsking(false)}
              data-testid="first-stay"
              data-autofocus
            >
              {t.stay}
            </button>
            <button
              type="button"
              class="button"
              onClick={() => meet(named, p.onEnd)}
              data-testid="first-go"
            >
              {t.skip}
            </button>
          </div>
          <button
            type="button"
            class="button button--quiet"
            onClick={() => meet(named, p.onLoad)}
            data-testid="intro-load"
          >
            {t.haveSave}
          </button>
        </Dialog>
      )}
    </>
  );
}
