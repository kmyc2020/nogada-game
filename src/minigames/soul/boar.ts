/** 넋 무기 첫 판의 끝(M9-104 §3): 심술 멧돼지. 빈터에서 들고 있던 무기로 싸우고, 지면 이 싸움부터 */
import type { DuelPlan } from '../../core/duel';
import type { HandId, SoulId } from '../../core/souls';
import type { CombatConfig } from '../../data/schema';
import type { Ctx } from '../../gfx/figure';
import { createDuelScene, type DuelScene } from '../duel';
import { Controls } from '../duel/controls';
import { drawAir, drawField, drawRim, LAND, textAt } from '../duel/draw';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { arenaCorner } from '../field/map';

export const HAND_OF: Record<SoulId, HandId> = { tusk: 'sword', tongue: 'spear', scale: 'club' };
const RICE = { emoji: '🍙', heal: 30 };
const HP = 100;
const TIP_MS = 3200;

export function createBoarScene(
  plan: { seed: string; config: CombatConfig; soul: SoulId },
  ctx: SceneContext<{ clashes: number }>,
): Scene<{ clashes: number }> {
  const label = (key: string) => ctx.labels[key] ?? key;
  const controls = new Controls();
  controls.strip = false;
  let now = 0;
  let tries = 0;
  let view = { width: 360, height: 640 } as StageView;
  let tip = { text: '', until: 0 };
  let clashes = 0;
  let duel = begin();

  function begin(): DuelScene {
    controls.take();
    // 질 때마다 멧돼지도 지친 채로 다시 온다
    const tired = Math.max(0.55, 1 - tries * 0.15);
    const duelPlan: DuelPlan = {
      config: plan.config,
      seed: `${plan.seed}:${tries++}`,
      enemyId: 'foe.boar',
      weaponId: `style.${HAND_OF[plan.soul]}`,
      gearId: '',
      foe: { hp: tired, damage: 1 },
      kit: {
        hp: HP,
        maxHp: HP,
        attackMul: 1,
        bombs: 0,
        foods: [RICE, RICE],
        soul: { id: plan.soul, hand: HAND_OF[plan.soul] },
      },
    };
    const scene = createDuelScene(
      duelPlan,
      {
        labels: ctx.labels,
        finish: () => {
          clashes += scene.state.soul!.clashes;
          if (scene.state.outcome === 'won') ctx.finish({ clashes });
          else duel = begin();
        },
      },
      { autoStart: true, controls, overMs: 1100, grand: true },
    );
    scene.idle(now);
    // 무엇을 할 수 있는지 읽을 틈
    scene.state.foe.until += tries === 1 ? 1200 : 500;
    tip = { text: label(`tip.boar.${plan.soul}`), until: now + TIP_MS };
    ctx.teach?.(`boar.${plan.soul}`);
    return scene;
  }

  return {
    update(dt: number, input: InputFrame, at: number) {
      now = at;
      controls.place(view.width, view.height);
      duel.update(dt, input, at);
    },
    render(g: Ctx, v: StageView) {
      view = v;
      const at = arenaCorner({ x: 0, y: 0 }, v);
      g.save();
      g.translate(-at.x, -at.y);
      // 싸움터 밖까지 같은 숲 빛으로
      g.save();
      g.translate(at.x, at.y);
      g.fillStyle = LAND.wood.out;
      g.fillRect(0, 0, v.width, v.height);
      g.restore();
      drawField(g, { ...v, width: 0, height: 0 }, 'wood', 3);
      drawRim(g);
      duel.paintFight(g);
      drawAir(g, { ...v, width: 360, height: 640 }, 'wood', now);
      g.restore();
      duel.paintHud(g, v);
      if (now >= tip.until || duel.state.outcome !== 'playing') return;
      g.font = '800 15px system-ui, sans-serif';
      const w = g.measureText(tip.text).width + 32;
      const y = v.width > v.height ? v.height - 24 : 84;
      g.fillStyle = 'rgba(30,24,16,0.8)';
      g.beginPath();
      g.roundRect(v.width / 2 - w / 2, y - 15, w, 30, 15);
      g.fill();
      textAt(g, tip.text, v.width / 2, y, 15, '#fff6e0', false);
    },
    currentResult: () => ({ clashes }),
    inspect: () => ({
      ...((duel.inspect?.() ?? {}) as object),
      tries,
      clashes: clashes + duel.state.soul!.clashes,
      deed: duel.state.soul!.deed?.stage ?? null,
    }),
  };
}
