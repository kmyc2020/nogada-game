/** 강아지가 자라는 길(M9-75): 앞에 놓인 모습의 그림자와 필요한 것. 자라는 것은 주막의 솥에서 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Pup } from '../../core/duelMate';
import { petName, petsOf, PUPPY, pupOf, type Pet } from '../../core/pets';
import { pupSteps, type Grown, type PupStep } from '../../core/pupGrow';
import { PUP_FORMS } from '../../core/pups';
import type { GameState } from '../../core/state';
import type { GameData } from '../../data';
import { combatOf } from '../../data/foes';
import { BUILD, drawPup } from '../../gfx/pupArt';
import type { GrowPlan, GrowResult } from '../../minigames/grow';
import { useGameContext } from '../../store/useGame';
import { ScenePlayer } from '../chunks';
import { growText } from '../growText';
import { useSay, type WindowProps } from '../village/kit';

const t = growText.real;
const BOX = 76;

export const hasPup = (state: GameState): boolean => state.pets.owned.some((p) => p.kind === PUPPY);

/** 달래의 솥에서 지금 자랄 수 있다. 이룬 두 모습을 오가는 것은 솥이 없어도 된다 */
const ready = (data: GameData, p: Pet): boolean =>
  pupSteps(data, p).some((s) => s.open && (!s.free || !p.own.branch));
export const potReady = (state: GameState, data: GameData): boolean =>
  petsOf(state, data).some((p) => ready(data, p));

/** 아직 안 된 모습은 그림자로만 보인다 */
function Shade({ form, dark }: { form: Pup; dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    ref.current!.width = ref.current!.height = BOX * dpr;
    g.scale(dpr, dpr);
    const { k, wide, tall } = BUILD[form];
    const by = 60 / Math.max(BUILD.guard.tall, BUILD.sled.tall, wide, tall);
    drawPup(g, form, BOX / 2, BOX - 8, 0, {
      k: k * by,
      bare: dark,
      ...(dark && { ink: '#3b2a4a' }),
    });
  }, [form, dark]);
  return <canvas ref={ref} aria-hidden="true" style={{ width: `${BOX}px`, height: `${BOX}px` }} />;
}

function Step({ step: s, onSwap }: { step: PupStep; onSwap?: (() => void) | undefined }) {
  const { name } = PUP_FORMS[s.to];
  const need = (ok: boolean, text: string) => (
    <span class={ok ? '' : 'muted'}>
      {ok ? '✅' : '⬜'} {text}
    </span>
  );
  return (
    <div class="trait" data-testid={`pup-${s.to}`}>
      <Shade form={s.to} dark={!s.now && !s.free} />
      <span class="stack stack--tight">
        <strong>
          {name}
          {s.now && ` · ${t.now}`}
        </strong>
        <span class="small">{t.ways[s.to]}</span>
        {!s.now && !s.free && (
          <small class="stack stack--tight">
            {need(s.leveled, t.level(s.level))}
            {need(s.met, t.foe[s.foe]!)}
          </small>
        )}
        {s.free && onSwap && (
          <button type="button" class="button" onClick={onSwap} data-testid={`pup-swap-${s.to}`}>
            {t.swap(name)}
          </button>
        )}
      </span>
    </div>
  );
}

/** 자라는 길 전부. 이룬 두 모습은 여기서 바로 오간다 */
export function PupPath(p: { pet: Pet; data: GameData; onHappy?(): void }) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const steps = pupSteps(p.data, p.pet);
  if (steps.length === 0) return null;
  const { no } = p.pet.own;
  const swap = (to: Grown) => {
    if (rejected(game.dispatch({ type: 'pet/pup', pet: no, to }))) return;
    p.onHappy?.();
    say({ message: t.swapped(petName(p.pet), PUP_FORMS[to].name), celebrate: true });
  };
  return (
    <section class="stack stack--tight" data-testid="pup-path">
      <h4 class="section-title">🐾 {t.title}</h4>
      {steps.map((s) => (
        <Step key={s.to} step={s} onSwap={s.free ? () => swap(s.to) : undefined} />
      ))}
      {steps.some((s) => !s.now && !s.free) && (
        <p class="muted small">
          {t.how} {t.where}
        </p>
      )}
    </section>
  );
}

/** 주막의 솥: 다 갖춘 강아지를 앉힌다 */
export function PotPanel({ state, data }: WindowProps) {
  const { game } = useGameContext();
  const { say, rejected } = useSay();
  const [sit, setSit] = useState<{ no: number; plan: GrowPlan } | null>(null);
  const pups = petsOf(state, data)
    .filter((p) => p.own.kind === PUPPY)
    .sort((a, b) => Number(ready(data, b)) - Number(ready(data, a)))
    .slice(0, 4);
  const start = (p: Pet) =>
    setSit({
      no: p.own.no,
      plan: {
        seed: `${state.meta.seed}/pup/${p.own.no}`,
        config: combatOf(data.combat),
        from: 1,
        tried: null,
        real: {
          now: pupOf(p),
          open: pupSteps(data, p)
            .filter((s) => s.open)
            .map((s) => s.to),
        },
      },
    });
  const finish = (r: GrowResult) => {
    const to = r.forms.at(-1)!;
    setSit(null);
    if (!sit || r.forms.length < 2 || to === 'pup') return;
    if (rejected(game.dispatch({ type: 'pet/pup', pet: sit.no, to }))) return;
    const pet = petsOf(game.getState(), data).find((p) => p.own.no === sit.no)!;
    say({ message: t.grew(petName(pet), PUP_FORMS[to].name), celebrate: true });
  };
  return (
    <div class="stack" data-testid="pot">
      <h3 class="section-title">🍲 {t.pot}</h3>
      <p class="notice">{t.intro}</p>
      {pups.map((p) => (
        <section key={p.own.no} class="card stack stack--tight">
          <strong>🐶 {petName(p)}</strong>
          <PupPath pet={p} data={data} />
          {ready(data, p) && (
            <button
              type="button"
              class="button button--primary button--go"
              onClick={() => start(p)}
              data-testid="pot-go"
            >
              {p.own.form <= 0 ? t.grow : t.pick}
            </button>
          )}
        </section>
      ))}
      {sit && (
        <ScenePlayer
          scene={(s) => s.growMinigame}
          plan={sit.plan}
          labels={growText.labels}
          title={t.pot}
          help={t.help}
          noFinish
          onFinish={finish}
        />
      )}
    </div>
  );
}
