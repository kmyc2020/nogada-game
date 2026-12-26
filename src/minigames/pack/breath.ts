/**
 * 용의 숨결 첫 판(M9-80b): 흰 그늘 범을 용이 혼자 쏘아 이기고, 달 토끼를 인정하고, 물빛 용 앞에서 둘이 맞춰 쏜다.
 * 셋째는 모두 1,000레벨: 최종진화한 둘과 나, 성난 물빛 용.
 * 싸움은 duel 그대로이고 저장도 보상도 없다. 둘째 싸움부터는 아무것도 가르쳐 주지 않는다.
 */
import { cue } from '../../audio/cue';
import { firePhase } from '../../core/breath';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { breathConfig, breathDuel, DRAGON, TOP } from './breathPlan';
import { drawNod, NOD } from './nodArt';

export interface BreathPlan {
  seed: string;
  config: CombatConfig;
  /** 몇째 싸움부터(0~2). 주소 `breath.2`, `breath.3` */
  from: number;
}
export interface BreathResult {
  ms: number;
  /** 함께 쏜 숨결 / 한 번에 준 가장 큰 피해 */
  joint: number;
  most: number;
  /** 그것이 적의 온 체력에서 차지한 몫(0~1) */
  share: number;
}

const ENTER_MS = 1500;
/** 이만큼 꾹 누르면 인정 장면을 넘긴다 */
const SKIP_MS = 500;

type Mode = 'enter' | 'fight' | 'nod';

export function createBreathScene(
  plan: BreathPlan,
  ctx: SceneContext<BreathResult>,
): Scene<BreathResult> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const calm = isCalm();
  const controls = new Controls();
  const config = breathConfig(plan.config, label('dragon.top'));
  const sum: BreathResult = { ms: 0, joint: 0, most: 0, share: 0 };
  let now = 0;
  let step = plan.from;
  let mode: Mode = 'enter';
  let modeAt = 0;
  let home = 0;
  let duel: DuelScene;
  let sent = false;
  /** 인정 장면: 소리를 낸 데까지, 꾹 누른 시간(앞에서 누르고 있던 손은 치지 않는다) */
  let cued = 0;
  let fresh = false;
  let held = 0;

  const age = () => now - modeAt;
  const go = (next: Mode) => {
    mode = next;
    modeAt = now;
  };
  const name = () =>
    config.enemies.find((e) => e.id === breathDuel(config, step, '').enemyId)!.name;

  function begin(at: number, scene: boolean) {
    controls.take();
    step = at;
    duel = createDuelScene(
      breathDuel(config, at, `${plan.seed}:${at}:${Math.round(now)}`),
      { labels: ctx.labels, finish: () => endFight() },
      { autoStart: true, controls, overMs: 1500, vary: 2, grand: true },
    );
    home = duel.state.foe.y;
    sent = false;
    go(scene ? 'enter' : 'fight');
    if (scene) cue('roar', -3);
    duel.idle(now);
  }

  function endFight() {
    const s = duel.state;
    const { tally } = s.pack!;
    sum.ms += Math.round(s.t);
    sum.joint += tally.joint;
    if (tally.most > sum.most) {
      sum.most = tally.most;
      sum.share = tally.most / s.foe.maxHp;
    }
    if (s.outcome !== 'won') begin(step, false);
    else if (step === 0) {
      cued = held = 0;
      fresh = false;
      go('nod');
    } else if (step < TOP) begin(step + 1, true);
    else ctx.finish({ ...sum });
  }

  function nod(dtMs: number, input: InputFrame) {
    for (const { at, sound, tone } of NOD.cues.slice(cued))
      if (age() >= at) {
        cue(sound, tone);
        cued += 1;
      }
    if (!input.isDown) {
      fresh = true;
      held = 0;
    } else if (fresh) held += dtMs;
    if (age() >= NOD.ms || held >= SKIP_MS) begin(1, true);
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (mode === 'nod') return nod(dtMs, input);
    if (mode === 'enter') {
      duel.state.foe.y = home - 170 * (1 - Math.min(1, age() / 900)) ** 2;
      controls.read(input, { bomb: false, pet: false }, now);
      duel.idle(now);
      if (age() < ENTER_MS) return;
      duel.state.foe.y = home;
      go('fight');
    }
    // 둘째 싸움부터는 용이 먼저 스스로 뛰쳐나간다. 토끼는 곁에 남아 있다
    if (step > 0 && !sent) controls.order(DRAGON, true);
    if (duel.state.pack!.count > 0) sent = true;
    duel.update(dtMs, input, at);
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawTip(g: Ctx) {
    const mates = duel.state.pack!.mates;
    const i = mates.findIndex((m) => m.mode === 'home');
    if (i < 0) return;
    const text = label('tip.max');
    g.font = '800 15px system-ui, sans-serif';
    const w = g.measureText(text).width + 32;
    g.fillStyle = 'rgba(30,24,16,0.78)';
    g.beginPath();
    g.roundRect(180 - w / 2, 431, w, 30, 15);
    g.fill();
    textAt(g, text, 180, 446, 15, '#fff', false);
    const b = controls.mateSpot(i);
    g.save();
    g.translate(b.x, b.y - b.r - 16 - (calm ? 0 : Math.abs(Math.sin(now / 220)) * 8));
    g.rotate(Math.PI);
    g.font = '26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText('👆', 0, 0);
    g.restore();
  }

  function render(g: Ctx, view: StageView) {
    if (mode === 'nod') {
      drawNod(g, age(), calm, label('nod'), label('skip'), held / SKIP_MS);
      return;
    }
    duel.render(g, view);
    if (mode === 'enter') {
      textAt(g, name(), 180, 320, step === TOP ? 40 : 44, step ? '#1864ab' : '#495057');
      if (step === TOP) textAt(g, label('top'), 180, 362, 20, '#e8590c');
    } else if (step === 0 && !sent) drawTip(g);
  }

  begin(step, true);

  return {
    update,
    render,
    currentResult: () => ({ ...sum }),
    inspect: () => {
      const s = duel.state;
      const pack = s.pack!;
      const b = pack.breath!;
      return {
        step,
        mode,
        age: age(),
        outcome: s.outcome,
        t: s.t,
        foe: { ...s.foe },
        me: { ...s.me },
        face: pack.face,
        mates: pack.mates.map((m) => ({
          mode: m.mode,
          hp: m.hp,
          x: m.x,
          y: m.y,
          left: m.trickLeft,
        })),
        spots: pack.mates.map((_, i) => controls.mateSpot(i)),
        opening: pack.opening !== null,
        breath: {
          look: b.look,
          eye: b.eyeAt !== null,
          waited: b.waited,
          fire: b.fire && { phase: firePhase(b.fire, s.t), with: b.fire.with, done: b.fire.done },
        },
        tally: { ...pack.tally },
        sum: { ...sum },
      };
    },
  };
}

export const packBreathMinigame = defineMinigame<BreathPlan, BreathResult>(
  'pack.breath',
  createBreathScene,
  { pad: true },
);
