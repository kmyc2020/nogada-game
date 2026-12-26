/**
 * 새로 짠 첫 5분의 첫 판(M9-72): 쫓기 → 첫 싸움 → 이름 → 국 한 그릇.
 * 쫓기의 규칙은 chase, 마을은 town에 있다. 저장도 보상도 없다. 글로 가르치지 않는다.
 */
import { cue } from '../../audio/cue';
import type { RegionMap } from '../../data';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { buildWalkMap, type Point } from '../../world/walk';
import { Controls } from '../duel/controls';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { shows, startChase, stepChase, type ChaseEvent, type Walk } from './chase';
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
}
export interface FirstResult {
  ms: number;
  name: string;
}

/** 검은 화면에 물소리 둘, 배가 닿고 밝아진다 */
const LAND_MS = 1300;
const LIGHT_MS = 500;
const FADE_MS = 400;
/** 새 단추가 튀어나오는 시간 */
const POP_MS = 300;

type Mode = 'land' | 'chase' | 'fade';

export function createFirstScene(
  plan: FirstPlan,
  ctx: SceneContext<FirstResult>,
): Scene<FirstResult> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const calm = isCalm();
  const controls = new Controls();
  const map = buildWalkMap(plan.region, plan.walk.radius);
  const town = createTown(plan.region, label, calm);
  const chase = startChase();
  let now = 0;
  let mode: Mode = 'land';
  let modeAt = 0;
  const cam: Point & { set: boolean } = { x: 0, y: 0, set: false };
  let jolt = { at: -1e9, by: 0 };
  /** 단추가 처음 나타난 때 */
  const born = new Map<string, number>();
  const rung = new Set<string>();
  let soon: { at: number; run(): void }[] = [];

  const go = (next: Mode) => {
    mode = next;
    modeAt = now;
  };
  const once = (key: string, ms: number, ring: () => void) => {
    if (now - modeAt < ms || rung.has(key)) return;
    rung.add(key);
    ring();
  };
  const later = (ms: number, run: () => void) => soon.push({ at: now + ms, run });
  const shake = (by: number) => (jolt = { at: now, by });

  /** 막 나타난 단추는 튀어나와 두근거린다 */
  function beat(key: string): number {
    if (!born.has(key)) born.set(key, now);
    const t = now - born.get(key)!;
    if (t < POP_MS) {
      const k = t / POP_MS;
      return k < 0.6 ? (k / 0.6) * 1.2 : 1.2 - ((k - 0.6) / 0.4) * 0.2;
    }
    return calm ? 1 : 1 + 0.06 * (1 - Math.cos(((t - POP_MS) / 600) * Math.PI * 2));
  }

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
    if (chase.over) go('fade');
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
    const due = soon.filter((e) => e.at <= now);
    soon = soon.filter((e) => e.at > now);
    for (const e of due) e.run();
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
      case 'fade':
        if (now - modeAt >= FADE_MS) ctx.finish({ ms: Math.round(now), name: plan.name });
    }
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawTown(g: Ctx, view: StageView) {
    town.draw(g, view, { x: Math.round(cam.x), y: Math.round(cam.y) }, chase, now);
    if (mode !== 'chase') return;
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
    if (mode === 'land') return drawLetter(g, view);
    const quake = calm ? 0 : jolt.by * Math.max(0, 1 - (now - jolt.at) / 260);
    g.save();
    g.translate(Math.sin(now * 0.9) * quake, Math.cos(now * 1.1) * quake);
    drawTown(g, view);
    g.restore();
    const t = now - modeAt;
    const dark = mode === 'fade' ? t / FADE_MS : mode === 'chase' ? 1 - t / LIGHT_MS : 0;
    if (dark <= 0) return;
    g.fillStyle = `rgba(13,15,22,${Math.min(1, dark).toFixed(3)})`;
    g.fillRect(0, 0, view.width, view.height);
  }

  return {
    update,
    render,
    currentResult: () => ({ ms: Math.round(now), name: plan.name }),
    inspect: () => ({
      mode,
      now,
      me: { x: chase.me.x, y: chase.me.y },
      dog: { x: chase.dog.x, y: chase.dog.y, at: chase.dog.at, mode: chase.dog.mode },
      done: { ...chase.done },
      cam: { x: cam.x, y: cam.y },
    }),
  };
}

export const firstMinigame = defineMinigame<FirstPlan, FirstResult>('first', createFirstScene, {
  pad: true,
});
