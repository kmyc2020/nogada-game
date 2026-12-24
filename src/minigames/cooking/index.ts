/**
 * 불 보기 (PLAN §4.15, M8-02b): 누르고 있으면 부채질이라 불이 세지고, 놓으면 잦아든다.
 * 불꽃을 초록 칸에 두는 동안 맛이 든다. 못 맞춰도 재료 값만큼의 음식은 나온다.
 * 움직임과 점수는 코어(core/cooking)의 stepFire를 그대로 쓴다.
 */
import { cue } from '../../audio/cue';
import {
  fireScore,
  fireTarget,
  startFire,
  stepFire,
  type CookResult,
  type FirePlan,
} from '../../core/cooking';
import { isCalm } from '../../gfx/comfort';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext, StageView } from '../engine/types';

export interface CookSetup extends FirePlan {
  /** 넣은 재료 그림 */
  emojis: string[];
}

const BUBBLE_MS = 420;
const OVER_MS = 1300;
const GAUGE = { x: 300, y: 130, w: 34, h: 330 };
const POT = { x: 150, y: 350, r: 92 };

export function createCookingScene(
  plan: CookSetup,
  ctx: SceneContext<CookResult>,
): Scene<CookResult> {
  const presses: number[] = [];
  let fire = startFire();
  let fanning = false;
  /** 불이 맞으면 보글거리고, 어긋나면 치직거린다 */
  let bubbleAt = 0;
  let now = 0;
  let overAt: number | null = null;
  let finished = false;

  const result = (): CookResult => ({ presses: [...presses] });
  const label = (key: string) => ctx.labels[key] ?? key;
  const inBand = () => Math.abs(fire.heat - fireTarget(plan, fire.tick)) <= plan.fire.band;

  return {
    update(_dt, input, t) {
      now = t;
      if (overAt !== null) {
        if (now >= overAt + OVER_MS && !finished) {
          finished = true;
          ctx.finish(result());
        }
        return;
      }
      if (input.isDown !== fanning) {
        fanning = input.isDown;
        presses.push(fire.tick);
        if (fanning) cue('dash');
      }
      fire = stepFire(plan, fire, fanning);
      if (now >= bubbleAt) {
        bubbleAt = now + BUBBLE_MS;
        cue(inBand() ? 'bubble' : 'sizzle');
      }
      if (fire.tick >= plan.ticks) {
        overAt = now;
        cue('good');
      }
    },
    render(g, view) {
      drawRoom(g, view);
      drawFire(g);
      drawPot(g);
      drawGauge(g);
      drawHud(g, view);
    },
    currentResult: result,
    inspect: () => ({
      phase: overAt === null ? 'cooking' : 'over',
      tick: fire.tick,
      heat: fire.heat,
      target: fireTarget(plan, fire.tick),
      inBand: inBand(),
      score: fireScore(plan, fire),
    }),
  };

  // ── 그리기 ────────────────────────────────────────

  function drawRoom(g: CanvasRenderingContext2D, view: StageView) {
    const { width: w, height: h } = view;
    g.fillStyle = '#8a6a48';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a5b3c';
    for (let y = 0; y < 330; y += 44) g.fillRect(0, y, w, 2);
    // 부뚜막
    g.fillStyle = '#b58a5c';
    g.fillRect(0, 380, w, h - 380);
    g.fillStyle = '#cda577';
    g.fillRect(0, 372, w, 16);
    // 아궁이
    g.fillStyle = '#2a1a14';
    g.beginPath();
    g.moveTo(POT.x - 70, 560);
    g.lineTo(POT.x - 70, 500);
    g.quadraticCurveTo(POT.x, 420, POT.x + 70, 500);
    g.lineTo(POT.x + 70, 560);
    g.fill();
    g.fillStyle = '#6a4a30';
    g.fillRect(0, 560, w, h - 560);
  }

  function drawFire(g: CanvasRenderingContext2D) {
    const sway = isCalm() ? 0 : now / 90;
    for (let i = 0; i < 5; i++) {
      const x = POT.x - 44 + i * 22;
      const tall = (18 + fire.heat * 74) * (0.8 + 0.2 * Math.sin(sway + i * 1.9));
      for (const [color, k] of [
        ['#e8552b', 1],
        ['#f7b23b', 0.62],
      ] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x - 13 * k, 556);
        g.quadraticCurveTo(x - 10 * k, 556 - tall * k * 0.6, x, 556 - tall * k);
        g.quadraticCurveTo(x + 10 * k, 556 - tall * k * 0.6, x + 13 * k, 556);
        g.fill();
      }
    }
    // 부채
    g.save();
    g.translate(244, 540);
    g.rotate(fanning && !isCalm() ? Math.sin(now / 60) * 0.35 - 0.5 : -0.5);
    g.fillStyle = '#e9d6a8';
    g.beginPath();
    g.moveTo(0, 18);
    g.arc(0, 0, 30, Math.PI * 1.1, Math.PI * 1.9);
    g.fill();
    g.fillStyle = '#7a4a2a';
    g.fillRect(-3, 6, 6, 34);
    g.restore();
  }

  function drawPot(g: CanvasRenderingContext2D) {
    const { x, y, r } = POT;
    g.fillStyle = '#3a3a40';
    g.beginPath();
    g.ellipse(x, y + 8, r, 70, 0, 0, Math.PI);
    g.fill();
    g.fillStyle = '#54545c';
    g.beginPath();
    g.ellipse(x, y + 6, r + 6, 26, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = inBand() ? '#d98a4a' : '#b9793f';
    g.beginPath();
    g.ellipse(x, y + 4, r - 6, 19, 0, 0, Math.PI * 2);
    g.fill();
    // 재료가 하나씩 들어간다
    const done = fire.tick / plan.ticks;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    plan.emojis.forEach((e, i) => {
      const t = Math.min(1, Math.max(0, done * 12 - i * 0.8));
      if (t <= 0) return;
      const bob = t >= 1 && !isCalm() ? Math.sin(now / (380 - fire.heat * 200) + i * 2) * 4 : 0;
      g.font = '30px system-ui, sans-serif';
      g.fillText(e, x - 44 + i * 44, y - (1 - t) * 180 + bob);
    });
    // 거품과 김
    if (isCalm()) return;
    g.fillStyle = 'rgba(255,240,215,0.75)';
    for (let i = 0; i < 3 + fire.heat * 9; i++) {
      const p = (now / (900 - fire.heat * 500) + i * 0.37) % 1;
      g.beginPath();
      g.arc(x + Math.sin(i * 2.4) * (r - 24), y + 6 + Math.cos(i * 3.1) * 9, p * 6, 0, 7);
      g.fill();
    }
    g.fillStyle = `rgba(255,255,255,${0.1 + fire.heat * 0.2})`;
    for (let i = 0; i < 5; i++) {
      const p = (now / 2200 + i / 5) % 1;
      g.beginPath();
      g.arc(x - 50 + i * 25 + Math.sin(now / 500 + i) * 8, y - 20 - p * 150, 10 + p * 20, 0, 7);
      g.fill();
    }
  }

  function drawGauge(g: CanvasRenderingContext2D) {
    const { x, y, w, h } = GAUGE;
    const at = (v: number) => y + h - v * h;
    g.fillStyle = 'rgba(255,250,240,0.92)';
    g.fillRect(x - 5, y - 5, w + 10, h + 10);
    const heat = g.createLinearGradient(0, y, 0, y + h);
    heat.addColorStop(0, '#d8452b');
    heat.addColorStop(0.5, '#f0a83b');
    heat.addColorStop(1, '#8fa7b8');
    g.fillStyle = heat;
    g.fillRect(x, y, w, h);
    const target = fireTarget(plan, fire.tick);
    const top = at(Math.min(1, target + plan.fire.band));
    const bottom = at(Math.max(0, target - plan.fire.band));
    g.fillStyle = inBand() ? 'rgba(70,190,90,0.92)' : 'rgba(70,160,90,0.62)';
    g.fillRect(x - 3, top, w + 6, bottom - top);
    g.strokeStyle = '#1f5a2f';
    g.lineWidth = 3;
    g.strokeRect(x - 3, top, w + 6, bottom - top);
    // 지금 불
    g.font = '30px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.fillRect(x - 8, at(fire.heat) - 2, w + 16, 4);
    g.fillText('🔥', x - 18, at(fire.heat));
  }

  function drawHud(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    const score = fireScore(plan, fire);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.font = 'bold 16px system-ui, sans-serif';
    const bar = (y: number, k: number, name: string, color: string) => {
      g.fillStyle = 'rgba(30,20,14,0.55)';
      g.fillRect(12, y, w - 24, 26);
      g.fillStyle = color;
      g.fillRect(86, y + 6, (w - 110) * k, 14);
      g.strokeStyle = '#fff7e4';
      g.lineWidth = 1.5;
      g.strokeRect(86, y + 6, w - 110, 14);
      g.fillStyle = '#ffffff';
      g.fillText(name, 20, y + 14);
    };
    bar(14, score, label('taste'), '#5fc36f');
    bar(46, 1 - fire.tick / plan.ticks, label('left'), '#f0c060');
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,250,240,0.94)';
    g.fillRect(w / 2 - 150, 84, 300, 34);
    g.fillStyle = '#2b2b2b';
    const low = fire.heat < fireTarget(plan, fire.tick);
    const say =
      overAt !== null
        ? score >= 0.95
          ? 'perfect'
          : 'done'
        : inBand()
          ? 'good'
          : low
            ? 'weak'
            : 'strong';
    g.fillText(label(say), w / 2, 102);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }
}

export const cookingMinigame = defineMinigame('cooking', createCookingScene);
