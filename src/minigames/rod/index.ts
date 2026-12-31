/**
 * 낚싯바늘 첫 판(M9-113, docs/design/jobs/rod.md): 어부네 막둥이. 저장도 보상도 없다.
 * 장면 넷을 차례로 잇는다. 저마다의 규칙·그림은 제 파일에 있다.
 */
import { createRng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import type { CatchId, RodPart } from '../../data/rod';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import type { RodInput } from './hook';
import { createKit, ease, type Part } from './kit';
import { createBoarScene } from './boarScene';
import { createBroomScene } from './broomScene';
import { createDenScene } from './denScene';
import { createRoofScene } from './roofScene';

export type PartNo = RodPart;
export interface RodPlan {
  seed: string;
  from: PartNo;
  /** 그 장면만 */
  only?: boolean;
}
export interface RodResult {
  ms: number;
  /** 낚은 것들 */
  bag: CatchId[];
  casts: number;
  /** 모자를 노린 수 */
  hats: number;
  /** 어디까지 갔나 */
  at: PartNo;
  /** 그만두지 않고 마쳤나 */
  ended: boolean;
}

export function createRodScene(plan: RodPlan, ctx: SceneContext<RodResult>): Scene<RodResult> {
  const kit = createKit(ctx);
  const rng = createRng(plan.seed, plan.from);
  const bag = new Set<CatchId>();
  let casts = 0;
  let hats = 0;
  let over = false;
  let no: PartNo = plan.from;
  let fade = 0;
  let part: Part = open(no);

  function open(n: PartNo): Part {
    no = n;
    kit.cam.z = 0;
    kit.hush();
    kit.fx.clear();
    fade = kit.now;
    // 목도리는 소굴에서 얻는다. 뒤부터 시작하면 이미 두르고 있다
    kit.scarf ||= n > 2;
    const make = [createRoofScene, createDenScene, createBoarScene, createBroomScene][n - 1]!;
    return make(kit, rng);
  }
  const result = (): RodResult => ({
    ms: Math.round(kit.now),
    bag: [...bag, ...((part.peek().bag as CatchId[] | undefined) ?? [])],
    casts: casts + part.hook.casts,
    hats,
    at: no,
    ended: over,
  });
  let kept: Partial<RodInput> = {};
  function update(dt: number, input: InputFrame, now: number) {
    if (over) return;
    kit.now = now;
    kit.fx.tick(now);
    const next = kit.read(input, part);
    // 어두운 화면이 걷힌 뒤에. 뒤 장면은 저마다 제 설명이 있다
    if (no === 1 && now - fade > 500) kit.teach('hook', kit.controls.spot('throw'));
    if (now < kit.stopUntil) {
      // 멈칫하는 동안 누른 것을 잃지 않는다
      for (const id of ['dash', 'attack', 'hook'] as const) if (next[id]) kept[id] = true;
      return;
    }
    part.step({ ...next, ...kept }, dt);
    kept = {};
    if (!part.done) return;
    for (const id of (part.peek().bag as CatchId[] | undefined) ?? []) bag.add(id);
    casts += part.hook.casts;
    hats += (part.peek().tries as number | undefined) ?? 0;
    if (no < 4 && !plan.only) {
      part = open((no + 1) as PartNo);
      return;
    }
    over = true;
    ctx.finish({ ...result(), hats, casts });
  }
  function render(g: Ctx, view: StageView) {
    kit.view = view;
    kit.controls.place(view.width, view.height);
    const to = part.aim(view);
    const k = kit.calm || kit.cam.z === 0 ? 1 : 0.14;
    Object.assign(kit.cam, {
      x: ease(kit.cam.x, to.x, k),
      y: ease(kit.cam.y, to.y, k),
      z: ease(kit.cam.z || to.z, to.z, k * 0.6),
    });
    kit.world(g, kit.cam, (box) => {
      part.draw(g, box);
      kit.fx.over(g);
      kit.bubbles(g, box, part.mouth);
    });
    part.over?.(g, view);
    const dark = 1 - (kit.now - fade) / 500;
    if (dark > 0) {
      g.fillStyle = `rgba(12,14,30,${Math.min(1, dark)})`;
      g.fillRect(0, 0, view.width, view.height);
    }
    if (!part.done) kit.controls.draw(g, kit.looks(part));
  }
  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({ no, ...part.peek(), stage: part.hook.line?.stage ?? null }),
  };
}
export const rodMinigame = defineMinigame<RodPlan, RodResult>('rod', createRodScene, { pad: true });
