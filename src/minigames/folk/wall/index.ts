/**
 * 곶감 서리의 첫 판(M9-91): 담 위의 돌쇠 → 목말 → 뒷골목 → 장독 → 둘만 아는 일.
 * 성과만 돌려준다. 보상은 core/folk가 맡는다. 돌쇠가 누구인지는 어디에도 적지 않는다.
 */
import type { Ctx } from '../../../gfx/figure';
import { defineMinigame } from '../../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../../engine/types';
import { createKit, type Part } from '../../first/kit';
import { createAlley } from './alleyScene';
import { createRide } from './rideScene';
import { createLast, createYard } from './yardScene';

export interface WallPlan {
  seed: string;
  /** 처음(0), 목말(1), 뒷골목(2), 장독(3)부터 */
  from: 0 | 1 | 2 | 3;
}
export interface WallResult {
  ms: number;
  /** 처마에서 딴 줄, 들고 나온 줄 */
  got: number;
  left: number;
  /** 가장 많이 기운 때(도) */
  most: number;
  /** 끝까지 갔다. 도중에 그만두면 false */
  done: boolean;
}
/** 뒤에서부터 해 볼 때 걸고 있는 줄 */
const SAMPLE = 5;

export function createWallScene(plan: WallPlan, ctx: SceneContext<WallResult>): Scene<WallResult> {
  const kit = createKit(ctx.labels);
  const tally = { got: 0, left: 0, most: 0 };
  if (plan.from >= 2) tally.got = tally.left = SAMPLE;
  let now = 0;
  const result = (done = false): WallResult => ({ ms: Math.round(now), ...tally, done });

  const last = () => (part = createLast(kit, tally.left, () => ctx.finish(result(true))));
  const yard = () => (part = createYard(kit, tally.left, last));
  const alley = () =>
    (part = createAlley(kit, tally.got, (left) => {
      tally.left = left;
      yard();
    }));
  const ride = () =>
    createRide(kit, {
      talk: plan.from === 0,
      done(end) {
        tally.got = tally.left = end.strings;
        tally.most = end.most;
      },
      next: alley,
    });
  let part: Part = ride();
  if (plan.from === 2) alley();
  if (plan.from === 3) yard();

  return {
    update(dtMs: number, input: InputFrame, at: number) {
      now = at;
      kit.tick(at);
      part.update(dtMs, input);
      // 목말은 돌쇠와 말을 나눈 뒤 올라탔을 때부터다
      const seen = part.inspect();
      if (seen.part !== 'ride' || seen.step === 'ride') ctx.teach?.(String(seen.part));
    },
    render(g: Ctx, view: StageView) {
      g.save();
      kit.quake(g);
      part.render(g, view);
      g.restore();
    },
    currentResult: () => result(),
    inspect: () => ({ now, ...tally, ...part.inspect() }),
  };
}

export const wallMinigame = defineMinigame<WallPlan, WallResult>('wall', createWallScene, {
  pad: true,
});
