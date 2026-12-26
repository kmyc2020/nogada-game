/**
 * 초전설의 끝 첫 판(M9-80b): 달을 찧는 토끼가 8초 동안 시간을 멈춘다. 상대는 물빛 용 하나.
 * 싸움은 duel 그대로이고 저장도 보상도 없다. 요령은 말해 주지 않는다: 하얀 단추를 누르라는 것만 한 번 알린다.
 */
import { cue } from '../../audio/cue';
import { IDLE_INPUT, stepDuel } from '../../core/duel';
import type { CombatConfig } from '../../data/schema';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ultConfig, ultDuel } from './ultPlan';

export interface UltPlan {
  seed: string;
  config: CombatConfig;
  /** 불비가 떠 있는 채로 바로 멈춘다(확인용 주소 `ult.now`) */
  now: boolean;
}
export interface UltResult {
  ms: number;
  /** 시간을 멈춘 횟수 / 한 번에 준 가장 큰 피해 / 돌려세운 불덩이 */
  holds: number;
  most: number;
  turned: number;
}

const ENTER_MS = 1500;
/** 처음 한 번: 불비가 이만큼 떴을 때 싸움을 느리게 하고 하얀 단추를 가리킨다 */
const GUIDE_AT = 13;
const GUIDE_SLOW = 0.08;
const GUIDE_MS = 9000;

export function createUltScene(plan: UltPlan, ctx: SceneContext<UltResult>): Scene<UltResult> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const calm = isCalm();
  const controls = new Controls();
  const config = ultConfig(plan.config, label('dragon'));
  const sum: UltResult = { ms: 0, holds: 0, most: 0, turned: 0 };
  let now = 0;
  let enterAt: number | null = null;
  let home = 0;
  let duel: DuelScene;
  let guideAt: number | null = null;
  let used = false;

  const rain = () => {
    const { t, hazards } = duel.state;
    return hazards.filter((h) => h.kind === 'mark' && h.born <= t).length;
  };

  function begin(scene: boolean) {
    controls.take();
    const duelPlan = ultDuel(config, `${plan.seed}:${Math.round(now)}`);
    duel = createDuelScene(
      duelPlan,
      { labels: ctx.labels, finish: () => endFight() },
      { autoStart: true, controls, overMs: 1500, vary: 2, grand: true },
    );
    const s = duel.state;
    home = s.foe.y;
    guideAt = null;
    enterAt = scene ? now : null;
    if (plan.now && scene) {
      enterAt = null;
      for (let i = 0; i < 600 && rain() < 14; i++) stepDuel(duelPlan, s, 16, IDLE_INPUT);
      stepDuel(duelPlan, s, 16, { ...IDLE_INPUT, mates: [{ i: 0, out: true, big: true }] });
      used = true;
    } else if (scene) cue('roar', -3);
    duel.idle(now);
  }

  function endFight() {
    const s = duel.state;
    const { tally } = s.pack!;
    sum.ms += Math.round(s.t);
    sum.holds += tally.all;
    sum.turned += tally.turned;
    sum.most = Math.max(sum.most, tally.most);
    if (s.outcome === 'won') ctx.finish({ ...sum });
    else begin(false);
  }

  function update(dtMs: number, input: InputFrame, at: number) {
    now = at;
    if (enterAt !== null) {
      const age = now - enterAt;
      duel.state.foe.y = home - 170 * (1 - Math.min(1, age / 900)) ** 2;
      controls.read(input, { bomb: false, pet: false }, now);
      duel.idle(now);
      if (age < ENTER_MS) return;
      duel.state.foe.y = home;
      enterAt = null;
      return;
    }
    if (duel.state.hold) used = true;
    if (!used && guideAt === null && rain() >= GUIDE_AT) guideAt = now;
    const slow = guideAt !== null && !used && now - guideAt < GUIDE_MS;
    duel.update(slow ? dtMs * GUIDE_SLOW : dtMs, input, at);
  }

  // ── 그리기 ──────────────────────────────────────────

  function drawGuide(g: Ctx) {
    const b = controls.mateSpot(0);
    const text = label(controls.touch ? 'tip.hold' : 'tip.holdKey');
    g.font = '800 16px system-ui, sans-serif';
    const w = g.measureText(text).width + 32;
    // 폰에서는 글이 길어 단추를 덮는다. 싸움터 아래쪽에 띄운다
    const y = 452;
    const x = Math.min(352 - w / 2, Math.max(8 + w / 2, b.x));
    g.fillStyle = 'rgba(11,26,63,0.88)';
    g.beginPath();
    g.roundRect(x - w / 2, y - 17, w, 34, 17);
    g.fill();
    textAt(g, text, x, y, 16, '#ffffff', false);
    g.save();
    g.translate(b.x, b.y - b.r - 20 - (calm ? 0 : Math.abs(Math.sin(now / 200)) * 9));
    g.rotate(Math.PI);
    g.font = '28px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillText('👆', 0, 0);
    g.restore();
  }

  function render(g: Ctx, view: StageView) {
    duel.render(g, view);
    if (enterAt !== null) textAt(g, label('dragon'), 180, 320, 44, '#1864ab');
    else if (guideAt !== null && !used && duel.state.outcome === 'playing') drawGuide(g);
  }

  begin(true);

  return {
    update,
    render,
    currentResult: () => ({ ...sum }),
    inspect: () => {
      const s = duel.state;
      const m = s.pack!.mates[0]!;
      return {
        mode: enterAt !== null ? 'enter' : guideAt !== null && !used ? 'guide' : 'fight',
        outcome: s.outcome,
        t: s.t,
        foe: { ...s.foe },
        me: { ...s.me },
        face: s.pack!.face,
        rabbit: { mode: m.mode, hp: m.hp, zeal: m.zeal, x: m.x, y: m.y },
        spot: controls.mateSpot(0),
        fires: s.hazards.filter((h) => h.kind === 'mark' && h.born <= s.t),
        hold: s.hold && {
          phase: s.hold.phase,
          left: s.hold.left,
          marks: s.hold.marks.length,
          turned: s.hold.turned.length,
        },
        tally: { ...s.pack!.tally },
      };
    },
  };
}

export const packUltMinigame = defineMinigame<UltPlan, UltResult>('pack.ult', createUltScene, {
  pad: true,
});
