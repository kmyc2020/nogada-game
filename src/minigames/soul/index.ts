/**
 * 넋 무기 첫 판(M9-104): 대장간 → 뒷마당 → 빈터 → 심술 멧돼지. 여기서는 넷을 잇기만 한다.
 * 저장도 보상도 없다.
 */
import type { SoulId } from '../../core/souls';
import type { CombatConfig } from '../../data/schema';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { createHordeScene } from '../horde';
import type { Ctx } from '../../gfx/figure';
import { createBoarScene } from './boar';
import { createForgeScene } from './forge';

export type SoulStep = 0 | 1 | 2 | 3;
export interface SoulPlan {
  seed: string;
  config: CombatConfig;
  from: SoulStep;
  /** 그 장면 하나만 */
  only: boolean;
}
export interface SoulResult {
  ms: number;
  /** 빈터에서 저마다 들고 있던 시간 */
  held: Record<SoulId, number>;
}

export function createSoulScene(plan: SoulPlan, ctx: SceneContext<SoulResult>): Scene<SoulResult> {
  let now = 0;
  let step = plan.from;
  let startedAt = 0;
  let pick: SoulId = 'tusk';
  let held: Record<SoulId, number> = { tusk: 0, tongue: 0, scale: 0 };
  let done = false;
  const result = (): SoulResult => ({ ms: Math.round(now), held });

  const make = (at: SoulStep): Scene<never> => {
    const next = () => {
      if (plan.only || at === 3) {
        done = true;
        ctx.finish(result());
        return;
      }
      step = (at + 1) as SoulStep;
      startedAt = now;
      scene = make(step);
    };
    if (at === 0)
      return createForgeScene(
        { seed: `${plan.seed}:0` },
        { ...ctx, finish: next },
      ) as unknown as Scene<never>;
    if (at === 3)
      return createBoarScene(
        { seed: `${plan.seed}:3`, config: plan.config, soul: pick },
        { ...ctx, finish: next },
      ) as unknown as Scene<never>;
    return createHordeScene(
      {
        seed: `${plan.seed}:${at}`,
        from: at === 2 ? 1 : 0,
        only: true,
        soul: { pick: at === 2 ? pick : 'tusk' },
      },
      {
        ...ctx,
        finish: (r) => {
          if (at === 2 && r.soul) [held, pick] = [r.soul.held, r.soul.last];
          next();
        },
      },
    ) as unknown as Scene<never>;
  };
  let scene = make(step);

  return {
    update(dt: number, input: InputFrame, at: number) {
      if (done) return;
      now = at;
      scene.update(dt, input, now - startedAt);
    },
    render: (g: Ctx, view: StageView) => scene.render(g, view),
    currentResult: result,
    inspect: () => ({ ...((scene.inspect?.() ?? {}) as object), step, pick }),
  };
}
export const soulMinigame = defineMinigame<SoulPlan, SoulResult>('soul', createSoulScene, {
  pad: true,
});
