/** 보스 싸움에서 넋의 짓이 내는 소리·흔들림과 그림(M9-104). 넋이 있는 싸움에서만 만든다 */
import { cue } from '../../audio/cue';
import { ARENA, chargeRatio, type DuelPlan, type DuelState } from '../../core/duel';
import type { DuelSoulEvent } from '../../core/duelSoul';
import { isCalm } from '../../gfx/comfort';
import {
  BLUE,
  drawArm,
  drawCharge,
  drawDeedOver,
  drawDeedUnder,
  drawStream,
  SOUL_COLOR,
} from '../soul/deedArt';
import type { Ctx } from '../../gfx/figure';
import { textAt } from './draw';

/** 화면이 할 일: 멈칫(ms), 흔들림, 튀는 불티 */
export interface SoulFeel {
  stop: number;
  shake: number;
  burst?: { x: number; y: number; color: string; count: number; speed: number };
}
const NONE: SoulFeel = { stop: 0, shake: 0 };

export function createSoulShow(plan: DuelPlan, s: DuelState, label: (key: string) => string) {
  const soul = s.soul!;
  const calm = isCalm();
  let clash = { at: -1e9, x: 0, y: 0 };
  const go = () => (soul.deed && soul.deed.stage !== 'done' ? soul.deed : null);
  /** 휩쓸려 가거나 달리는 중 */
  const rushing = () => {
    const stage = go()?.stage;
    return soul.ride !== null || stage === 'go' || stage === 'slash';
  };

  return {
    rushing,
    see(e: DuelSoulEvent, now: number): SoulFeel {
      switch (e.type) {
        case 'clash':
          clash = { at: now, ...e.at };
          cue('great');
          cue('heavy', -5);
          return {
            stop: 220,
            shake: 22,
            burst: { ...e.at, color: '#ffd43b', count: 26, speed: 330 },
          };
        case 'go':
          if (soul.id === 'tusk') cue('roar', 8);
          else if (soul.id === 'tongue') cue('throw', 5);
          return soul.id === 'tusk' ? { stop: 0, shake: 5 } : NONE;
        case 'big':
          cue('thud', e.wall ? -5 : -2);
          if (e.wall) cue('crack', -2);
          return {
            stop: e.wall ? 110 : 70,
            shake: e.wall ? 13 : 8,
            burst: { ...e.at, color: SOUL_COLOR[soul.id], count: 12, speed: 230 },
          };
        case 'flop':
          cue('thud', 2);
          return { stop: 50, shake: 7 };
        case 'slash':
          cue('swing', 4);
          return NONE;
        case 'zip':
          cue('snap', -3);
          cue('dash', 5);
          return NONE;
        case 'whiff':
          cue('swing', -5);
          return NONE;
        case 'pour':
          cue('splash');
          return NONE;
        case 'ride':
          cue('splash', 5);
          cue('dash', 3);
          return NONE;
        default:
          return NONE;
      }
    },
    /** 땅 위, 싸움 밑: 물길과 어디로 갈지 */
    under(g: Ctx, now: number, aim: number | null, stick: { x: number; y: number }) {
      const { me, foe } = s;
      for (const q of soul.streams) drawStream(g, q, s.t, now);
      if (me.chargeAt !== null && s.t - me.chargeAt > 140 && s.outcome === 'playing') {
        const dir =
          aim ??
          (Math.hypot(stick.x, stick.y) > 0.3
            ? Math.atan2(stick.y, stick.x)
            : Math.atan2(foe.y - me.y, foe.x - me.x));
        g.save();
        g.beginPath();
        g.rect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
        g.clip();
        drawCharge(g, soul, me, dir, chargeRatio(plan, s));
        g.restore();
      }
      const d = go();
      if (d) drawDeedUnder(g, d, me, now);
    },
    /** 나보다 위: 손에 든 것과 엄니·혀 */
    over(g: Ctx, now: number) {
      const { me } = s;
      const d = go();
      if (!me.swing && s.outcome !== 'lost') {
        const left = Math.cos(me.dir) < 0;
        g.save();
        g.translate(me.x + (left ? -11 : 11), me.y + 1);
        g.rotate(d?.stage === 'go' ? d.dir : left ? Math.PI + 0.9 : -0.9);
        drawArm(g, soul.hand, soul.id, 0.72);
        g.restore();
      }
      if (d) drawDeedOver(g, d, me, now);
      const age = now - clash.at;
      if (age > 700) return;
      const k = age / 700;
      g.globalAlpha = 1 - k;
      for (const lag of [0, 0.12, 0.24])
        if (k > lag) {
          g.strokeStyle = lag ? BLUE : '#ffffff';
          g.lineWidth = 9 * (1 - k) + 2;
          g.beginPath();
          g.arc(clash.x, clash.y, 20 + (k - lag) * 260, 0, Math.PI * 2);
          g.stroke();
        }
      g.globalAlpha = 1;
      // 적의 반대쪽에: 피해 숫자와 '빈틈!'이 적 위에 뜬다
      const y = s.foe.y < clash.y ? clash.y + 62 : clash.y - 58 - k * 16;
      textAt(g, label('clash'), clash.x, y, 36, '#e59a00');
    },
    /** 정면으로 부딪힌 순간 화면이 하얘진다 */
    flash: (now: number) => (calm ? 0 : Math.max(0, 0.8 * (1 - (now - clash.at) / 300))),
  };
}
