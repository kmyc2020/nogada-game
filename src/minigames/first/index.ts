/**
 * 새로 짠 첫 5분의 첫 판(M9-72): 쫓기 → 첫 싸움 → 이름 → 국 한 그릇.
 * 쫓기의 규칙은 chase, 마을은 town에 있다. 저장도 보상도 없다. 글로 가르치지 않는다.
 */
import { cue } from '../../audio/cue';
import type { RegionMap } from '../../data';
import type { CombatConfig } from '../../data/schema';
import type { Ctx } from '../../gfx/figure';
import { buildWalkMap, slide, type Point } from '../../world/walk';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { shows, startChase, stepChase, type ChaseEvent, type Walk } from './chase';
import { createInn } from './inn';
import { createKit, type Part } from './kit';
import { createScrap } from './scrap';
import { createShare } from './share';
import { createTown } from './town';

export interface FirstPlan {
  seed: string;
  config: CombatConfig;
  region: RegionMap;
  walk: Walk;
  /** 처음(1), 싸움(2), 주막(4)부터 */
  from: 1 | 2 | 4;
  /** 강아지 이름. 지으면 여기에 적힌다 */
  name: string;
  /** 이름을 정했다 */
  named: boolean;
}
export interface FirstResult {
  ms: number;
  name: string;
}

/** 검은 화면에 물소리 둘, 배가 닿고 밝아진다 */
const LAND_MS = 1300;
const LIGHT_MS = 500;
const FADE_MS = 400;
/** 주막 앞에서 밝아지는 자리와 문 */
const INN_ROAD: Point = { x: 150, y: 910 };
const INN_DOOR: Point = { x: 150, y: 872 };
const DOOR_NEAR = 20;
const HUNGRY_MS = 1900;

/** way 주막 앞 길 */
type Mode = 'land' | 'chase' | 'scrap' | 'share' | 'way' | 'inn';

export function createFirstScene(
  plan: FirstPlan,
  ctx: SceneContext<FirstResult>,
): Scene<FirstResult> {
  const kit = createKit(ctx.labels);
  const { label, calm, controls, later, shake, beat } = kit;
  const map = buildWalkMap(plan.region, plan.walk.radius);
  const town = createTown(plan.region, label, calm);
  const chase = startChase();
  let now = 0;
  let mode: Mode = 'land';
  let modeAt = 0;
  let part: Part | null = null;
  /** 어두워지는 중: 다 어두워지면 할 일 */
  let dim: { at: number; then(): void } | null = null;
  const cam: Point & { set: boolean } = { x: 0, y: 0, set: false };
  const rung = new Set<string>();

  const go = (next: Mode) => {
    mode = next;
    modeAt = now;
  };
  const once = (key: string, ms: number, ring: () => void) => {
    if (now - modeAt < ms || rung.has(key)) return;
    rung.add(key);
    ring();
  };
  /** 0.4초 어두워졌다가 다음 차례에서 밝아진다 */
  const fade = (then: () => void) => (dim ??= { at: now, then });

  function startScrap() {
    part = createScrap(kit, plan.config, plan.seed, (end) => {
      part = createShare(kit, end, {
        ask: () => ctx.report?.({ type: 'first/name' } as never),
        name: () => (plan.named ? plan.name : null),
        done: () => fade(startWay),
      });
      go('share');
    });
    go('scrap');
  }
  function startWay() {
    part = null;
    const { me, dog } = chase;
    Object.assign(me, INN_ROAD, { moving: false, back: false, rollUntil: 0, stuckUntil: 0 });
    Object.assign(dog, { x: INN_ROAD.x + 26, y: INN_ROAD.y + 4, mode: 'wait', has: false });
    chase.t = Math.max(chase.t, 5000);
    cam.set = false;
    later(350, () => cue('bubble', -5));
    go('way');
  }
  function startInn() {
    part = createInn(kit, () => fade(() => ctx.finish(result())));
    go('inn');
  }
  const result = (): FirstResult => ({ ms: Math.round(now), name: plan.name });

  // ── 쫓기 ────────────────────────────────────────────

  function hear(e: ChaseEvent) {
    switch (e.type) {
      case 'bark':
        cue('tap', 5);
        return;
      case 'gulls':
        cue('dash', 4);
        later(110, () => cue('dash', 4));
        return;
      case 'tangle':
        cue('block', -4);
        shake(3);
        return;
      case 'almost':
        cue('tap', 7);
        return;
      case 'bonk':
        cue('thud');
        shake(6);
        return;
      case 'under':
        cue('good');
        return;
      case 'tofu':
      case 'splash':
        cue('splash');
        if (e.type === 'splash') shake(4);
        return;
      case 'wade':
        cue('splash', -4);
    }
  }

  function stepTown(dtMs: number, input: InputFrame) {
    const on = shows(chase);
    controls.mates = [];
    controls.roaming = true;
    controls.strides = on.run;
    controls.only = [...(on.dash ? ['dash' as const] : []), ...(on.run ? ['run' as const] : [])];
    controls.strip = false;
    controls.read(input, { bomb: false, pet: false }, now);
    const k = controls.take();
    stepChase(
      chase,
      map,
      plan.walk,
      { moveX: k.moveX, moveY: k.moveY, run: controls.running, roll: k.dash && on.dash },
      dtMs,
    );
    for (const e of chase.events) {
      hear(e);
      town.react(e, now);
    }
    town.step(dtMs, chase.dog, now);
    if (chase.over) fade(startScrap);
  }

  /** 주막 앞: 배가 고프다. 연기 없는 집의 문으로 간다 */
  function stepWay(dtMs: number, input: InputFrame) {
    const { me, dog } = chase;
    controls.mates = [];
    controls.roaming = true;
    controls.strides = controls.strip = controls.stickless = false;
    controls.only = [];
    controls.read(input, { bomb: false, pet: false }, now);
    const k = controls.take();
    const len = Math.hypot(k.moveX, k.moveY);
    me.moving = len > 0.1;
    if (me.moving) {
      const go = (plan.walk.speed * dtMs) / 1000 / Math.max(1, len);
      const to = slide(map, me, k.moveX * go, k.moveY * go);
      me.x = to.x;
      me.y = to.y;
      if (Math.abs(k.moveX) > 0.2) me.face = Math.sign(k.moveX);
      me.back = k.moveY < -0.4 && Math.abs(k.moveX) < Math.abs(k.moveY);
    }
    const d = Math.hypot(me.x - dog.x, me.y - dog.y);
    dog.mode = d > 34 ? 'run' : 'wait';
    if (d > 34) {
      const go = Math.min(d - 34, Math.max(plan.walk.speed, (d - 34) * 5) * (dtMs / 1000));
      dog.x += ((me.x - dog.x) / d) * go;
      dog.y += ((me.y - dog.y) / d) * go;
      if (Math.abs(me.x - dog.x) > 3) dog.face = Math.sign(me.x - dog.x);
    }
    town.step(dtMs, dog, now);
    if (Math.hypot(me.x - INN_DOOR.x, me.y - INN_DOOR.y) > DOOR_NEAR) return;
    cue('knock');
    fade(startInn);
  }

  function look(view: StageView, dtMs: number) {
    const { me, dog } = chase;
    const x = me.x * 0.6 + dog.x * 0.4 - view.width / 2;
    const y = me.y * 0.6 + dog.y * 0.4 - view.height * 0.46;
    const at = {
      x: Math.max(0, Math.min(town.width - view.width, x)),
      y: Math.max(0, Math.min(town.height - view.height, y)),
    };
    const k = cam.set ? 1 - Math.exp(-dtMs / 160) : 1;
    cam.x += (at.x - cam.x) * k;
    cam.y += (at.y - cam.y) * k;
    cam.set = true;
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    kit.tick(at);
    if (dim) {
      controls.read(input, { bomb: false, pet: false }, now);
      controls.take();
      if (now - dim.at < FADE_MS) return;
      const { then } = dim;
      dim = null;
      then();
      return;
    }
    const view = { width: 360, height: 640 };
    switch (mode) {
      case 'land':
        once('sea1', 0, () => cue('splash', -7));
        once('sea2', 1200, () => cue('splash', -7));
        controls.read(input, { bomb: false, pet: false }, now);
        controls.take();
        look(view, dtMs);
        if (now - modeAt < LAND_MS) return;
        cue('thud');
        go('chase');
        return;
      case 'chase':
        stepTown(dtMs, input);
        look(view, dtMs);
        return;
      case 'way':
        stepWay(dtMs, input);
        look(view, dtMs);
        return;
      default:
        part?.update(dtMs, input);
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawTown(g: Ctx, view: StageView) {
    const at = { x: Math.round(cam.x), y: Math.round(cam.y) };
    town.draw(g, view, at, chase, now, mode === 'way');
    if (mode === 'way') {
      controls.draw(g, {});
      const { me } = chase;
      if (now - modeAt > 350 && now - modeAt < 350 + HUNGRY_MS)
        textAt(g, label('hungry'), me.x - at.x, me.y - at.y - 34, 13, '#3b2a1e');
      return;
    }
    if (mode !== 'chase' || dim) return;
    const on = shows(chase);
    controls.draw(g, {
      ...(on.dash && { dash: { on: true, title: label('roll'), beat: beat('dash') } }),
      ...(on.run && {
        run: {
          on: true,
          title: label('run'),
          beat: beat('run'),
          ...(controls.running && { color: '#e8590c' }),
        },
      }),
    });
  }

  /** 편지를 쥔 손 하나. 무엇이 적혔는지는 보이지 않는다 */
  function drawLetter(g: Ctx, view: StageView) {
    g.fillStyle = '#0d0f16';
    g.fillRect(0, 0, view.width, view.height);
    const bob = calm ? 0 : Math.sin(now / 420) * 5;
    g.save();
    g.translate(180, 306 + bob);
    g.rotate(-0.08);
    g.fillStyle = '#e9dcbc';
    g.fillRect(-46, -62, 92, 74);
    g.fillStyle = '#d6c69f';
    g.beginPath();
    g.moveTo(-46, -62);
    g.lineTo(0, -22);
    g.lineTo(46, -62);
    g.fill();
    g.fillStyle = '#b5533c';
    g.beginPath();
    g.arc(0, -24, 7, 0, Math.PI * 2);
    g.fill();
    // 손과 소매
    g.fillStyle = '#2f6f8f';
    g.beginPath();
    g.roundRect(-24, 42, 48, 90, 10);
    g.fill();
    g.fillStyle = '#f7d9b9';
    g.beginPath();
    g.roundRect(-19, 6, 38, 44, 12);
    g.fill();
    g.beginPath();
    g.roundRect(-9, -10, 14, 30, 7);
    g.fill();
    g.restore();
  }

  function render(g: Ctx, view: StageView) {
    g.save();
    kit.quake(g);
    if (mode === 'land') drawLetter(g, view);
    else if (part) part.render(g, view);
    else drawTown(g, view);
    g.restore();
    const dark = dim
      ? (now - dim.at) / FADE_MS
      : mode === 'land' || mode === 'share'
        ? 0
        : 1 - (now - modeAt) / LIGHT_MS;
    if (dark <= 0) return;
    g.fillStyle = `rgba(13,15,22,${Math.min(1, dark).toFixed(3)})`;
    g.fillRect(0, 0, view.width, view.height);
  }

  if (plan.from === 2) startScrap();
  if (plan.from === 4) startWay();

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      mode,
      now,
      me: { x: chase.me.x, y: chase.me.y },
      dog: { x: chase.dog.x, y: chase.dog.y, at: chase.dog.at, mode: chase.dog.mode },
      done: { ...chase.done },
      cam: { x: cam.x, y: cam.y },
      dim: dim !== null,
      ...part?.inspect(),
    }),
  };
}

export const firstMinigame = defineMinigame<FirstPlan, FirstResult>('first', createFirstScene, {
  pad: true,
});
