/** 진화한 나와 그림자의 싸움이 내는 소리와 그림(M9-87). `s.evo`가 있는 싸움에서만 만든다 */
import { cue, hushNature } from '../../audio/cue';
import { duelEnemy, duelWeapon, foeIsOpen, foeMove } from '../../core/duel';
import type { DuelPlan, DuelState, Spot } from '../../core/duel';
import { EVO, isWaking, type EvoEvent } from '../../core/duelEvo';
import { shadow, type Ctx } from '../../gfx/figure';
import {
  drawFlying,
  drawHalo,
  drawMoon,
  drawReflection,
  drawRings,
  drawShade,
  drawSteps,
  drawTails,
  SILVER,
  type Ring,
  type Step,
} from '../self/art';
import type { ButtonId, Controls } from './controls';
import { disc, drawHero, textAt } from './draw';

const EVO_TYPES: ReadonlySet<string> = new Set([
  'moon',
  'moonBack',
  'moonHit',
  'halo',
  'mimic',
  'read',
  'surface',
  'hush',
  'beat',
  'ready',
  'wake',
] satisfies EvoEvent['type'][]);
export const isEvoEvent = (e: { type: string }): e is EvoEvent => EVO_TYPES.has(e.type);

const TAU = Math.PI * 2;
const JOIN_MS = 2600;

export function createEvoShow(
  plan: DuelPlan,
  s: DuelState,
  controls: Controls,
  label: (key: string) => string,
  calm: boolean,
) {
  const evo = s.evo!;
  const mirror = evo.wakeAt > 0;
  let now = 0;
  let bladeAt = -1e9;
  let beatAt = -1e9;
  let beats = 0;
  let wokeAt = evo.level > 0 ? -1e9 : 1e9;
  let clash = { at: -1e9, x: 0, y: 0 };
  let readyAt = 1e9;
  let steps: Step[] = [];
  let rings: Ring[] = [];
  let kept: readonly ButtonId[] | null = null;
  let foeSwing: DuelState['me']['swing'] = null;
  let under = false;
  let endAt = 0;
  const walked = { me: { x: s.me.x, y: s.me.y }, foe: { x: s.foe.x, y: s.foe.y } };

  const evolved = () => evo.level > 0 && !evo.plain;
  const step = (who: 'me' | 'foe', at: Spot) => {
    const was = walked[who];
    if (Math.hypot(at.x - was.x, at.y - was.y) < 22) return;
    walked[who] = { x: at.x, y: at.y };
    if (mirror) rings.push({ x: at.x, y: at.y, at: now });
    if (who === 'me' && evolved()) steps.push({ x: at.x, y: at.y, at: now });
  };

  function see(e: EvoEvent): { stop: number; shake: number } {
    switch (e.type) {
      case 'moon':
        cue('swing', e.mine ? 5 : -5);
        // 새는 것은 나도 놀란다
        if (e.leak) {
          bladeAt = now;
          cue('snap', 5);
          return { stop: 30, shake: 3 };
        }
        if (!e.mine) foeSwing = { heavy: false, at: s.t, dir: s.foe.dir, done: true };
        break;
      case 'moonBack':
        bladeAt = now;
        if (mirror) cue('tap', 7);
        break;
      case 'moonHit':
        if (!e.both) break;
        cue('heavy', -6);
        return { stop: mirror ? 40 : 25, shake: mirror ? 3 : 2 };
      case 'halo':
        cue('magic', e.mine ? 4 : -6);
        if (!e.mine) foeSwing = { heavy: true, at: s.t, dir: s.foe.dir, done: true };
        break;
      case 'mimic':
        cue('dash', -4);
        break;
      case 'read':
        cue('heavy');
        cue('good');
        return { stop: 90, shake: 8 };
      case 'surface':
        cue('splash', 3);
        rings.push({ x: e.x, y: e.y, at: now, big: true });
        break;
      case 'hush':
        hushNature(true);
        kept = controls.only;
        controls.only = [];
        return { stop: 120, shake: 0 };
      case 'beat':
        beats = e.n + 1;
        beatAt = now;
        cue('thud', -9);
        break;
      case 'ready':
        readyAt = now;
        controls.only = ['attack'];
        break;
      case 'wake':
        hushNature(false);
        controls.only = kept;
        wokeAt = now;
        clash = { at: now, x: e.x, y: e.y };
        rings.push({ x: s.me.x, y: s.me.y, at: now, big: true });
        cue('great');
        cue('crack');
        return { stop: 160, shake: 14 };
    }
    return { stop: 0, shake: 0 };
  }

  const pose = (dir: number, moving: boolean) => ({
    step: moving && !calm ? Math.sin(now / 65) : 0,
    look: Math.cos(dir),
  });
  const waking = () => isWaking(s);
  /** 이긴 뒤: 칼을 거두고 걸어와 겹친다 */
  const joining = () =>
    s.outcome === 'won' && mirror ? Math.min(1, (now - endAt) / JOIN_MS) : null;
  const foeSpot = (): Spot => {
    const k = joining();
    if (k === null) return s.foe;
    const e = Math.max(0, (k - 0.2) / 0.8);
    return { x: s.foe.x + (s.me.x - s.foe.x) * e, y: s.foe.y + (s.me.y - s.foe.y) * e };
  };

  function drawFoe(g: Ctx, flash: boolean): void {
    if (evo.under) return;
    const k = joining();
    if (k !== null && k >= 1) return;
    const f = s.foe;
    const at = foeSpot();
    const move = foeMove(plan, s);
    const roll = evo.mimic.roll;
    const ready = f.phase === 'windup';
    const moving = f.phase === 'gap' || (k !== null && k > 0.2);
    const shade = k === null ? 1 : 1 - Math.max(0, (k - 0.55) / 0.45);
    const dir = k === null ? f.dir : Math.atan2(s.me.y - f.y, s.me.x - f.x);
    g.save();
    if (k !== null && k > 0.85) g.globalAlpha *= (1 - k) / 0.15;
    const swing =
      foeSwing && s.t - foeSwing.at < (foeSwing.heavy ? 420 : 300) && s.outcome === 'playing'
        ? foeSwing
        : null;
    drawHero(g, {
      me: { x: at.x, y: at.y, dir, moving, swing, dash: null, safeUntil: -1e9 },
      t: s.t,
      now,
      cfg: plan.config.player,
      weapon: duelWeapon(plan),
      glow: '#ff5b5b',
      blade: '#2a1420',
      bare: k !== null || f.phase === 'stunned',
      charging: ready && move.kind !== 'behind',
      wear: () => {
        shadow(g, at.x, at.y + 13, 13);
        g.save();
        const shiver = ready && !calm ? Math.sin(now / 18) * 1.4 : 0;
        g.translate(at.x + shiver, at.y);
        if (roll) g.rotate((1 - (roll.until - s.t) / EVO.mimic.ms) * TAU * (roll.dx < 0 ? -1 : 1));
        else if (f.phase === 'stunned' && s.outcome === 'playing')
          g.rotate(calm ? 0.12 : Math.sin(now / 130) * 0.2);
        else if (f.phase === 'recover' && s.outcome === 'playing') g.scale(1.06, 0.92);
        drawShade(g, pose(dir, moving), shade);
        g.restore();
      },
    });
    if (flash) disc(g, at.x, at.y - 3, 17, 'rgba(255,255,255,0.7)');
    g.restore();
    if (s.outcome !== 'playing' || waking()) return;
    const top = at.y - 44;
    const x = Math.max(70, Math.min(290, at.x));
    if (ready) textAt(g, `❗${move.name}`, x, top, 15, '#c92a2a');
    else if (foeIsOpen(plan, s)) textAt(g, label('open'), x, top, 17, '#d9480f');
  }

  /** 모두를 어둡게 덮고 나와 마지막 초승달만 다시 그린다 */
  function drawWake(g: Ctx, hero: () => void): void {
    const wake = evo.wake;
    if (!wake) return;
    if (wake.phase !== 'done') {
      const k = Math.min(1, wake.at / 500);
      const pulse = calm ? 0 : Math.max(0, 1 - (now - beatAt) / 420);
      g.fillStyle = `rgba(8,12,30,${0.6 * k + 0.16 * pulse})`;
      g.fillRect(-900, -900, 2200, 2400);
      const light = beats * 0.5;
      const glow = g.createRadialGradient(s.me.x, s.me.y, 4, s.me.x, s.me.y, 70 + light * 50);
      glow.addColorStop(0, `rgba(207,232,255,${0.12 + light * 0.4})`);
      glow.addColorStop(1, 'rgba(207,232,255,0)');
      g.fillStyle = glow;
      g.fillRect(s.me.x - 130, s.me.y - 130, 260, 260);
      g.save();
      g.globalAlpha = 0.55;
      drawFoe(g, false);
      g.restore();
      hero();
      const tip = {
        x: s.me.x + Math.cos(s.me.dir + 0.7) * 38,
        y: s.me.y + Math.sin(s.me.dir + 0.7) * 38,
      };
      for (let i = 0; i < beats; i++) {
        const a = now / 380 + i * Math.PI;
        const r = 5 + pulse * 9;
        g.save();
        g.shadowColor = '#74c0fc';
        g.shadowBlur = 16;
        disc(g, tip.x + Math.cos(a) * r, tip.y + Math.sin(a) * r, 3.4 + pulse * 2, '#ffffff');
        g.restore();
      }
      if (wake.last) drawMoon(g, wake.last.x, wake.last.y, s.foe.dir, false, 1.35);
      if (wake.phase === 'wait' && now - readyAt > 500) {
        const up = Math.sin(now / 260) * (calm ? 0 : 3);
        textAt(g, label('wake'), s.me.x, s.me.y + 44 + up, 22, '#1864ab');
      }
      return;
    }
    const k = (now - clash.at) / 620;
    if (k < 0 || k > 1) return;
    g.save();
    g.globalAlpha = 1 - k;
    g.strokeStyle = '#fff';
    g.shadowColor = '#4dabf7';
    g.shadowBlur = 18;
    for (const far of [120, 220]) {
      g.lineWidth = 9 * (1 - k) + 1;
      g.beginPath();
      g.arc(clash.x, clash.y, 10 + far * (1 - (1 - k) ** 3), 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.3;
      const r = 12 + (1 - (1 - k) ** 2) * (90 + ((i * 31) % 70));
      g.fillStyle = i % 2 ? '#14060c' : '#ffffff';
      g.save();
      g.translate(clash.x + Math.cos(a) * r, clash.y + Math.sin(a) * r);
      g.rotate(a + k * 5);
      g.beginPath();
      g.moveTo(9, 0);
      g.lineTo(-5, 5);
      g.lineTo(-3, -5);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  return {
    see,
    evolved,
    /** 물 위의 그림자와 싸우는 판 */
    mirror,
    tick(at: number) {
      now = at;
      if (s.outcome === 'playing') endAt = at;
      step('me', s.me);
      if (!evo.under) step('foe', foeSpot());
      steps = steps.filter((x) => now - x.at < 1000);
      rings = rings.filter((x) => now - x.at < 900);
      if (evo.under && !under) {
        cue('splash', -4);
        rings.push({ x: s.foe.x, y: s.foe.y, at: now, big: true });
      }
      under = evo.under;
    },
    /** 땅 위, 예고 밑 */
    under(g: Ctx) {
      if (mirror) {
        drawRings(g, rings, now);
        drawReflection(g, s.me.x, s.me.y, pose(s.me.dir, s.me.moving), 0);
        const at = foeSpot();
        if (!evo.under && joining() !== 1) {
          // 빈틈에는 비친 그림이 내 빛깔로 돌아온다
          const open = foeIsOpen(plan, s) || s.outcome === 'won';
          drawReflection(g, at.x, at.y, pose(s.foe.dir, s.foe.phase === 'gap'), open ? 0 : 1);
        }
      }
      drawSteps(g, steps, now);
      for (const h of evo.halos) drawHalo(g, h.h, h.mine);
      for (const m of evo.moons) drawFlying(g, m.m, m.mine, now, calm);
    },
    drawFoe,
    tails(g: Ctx) {
      if (evolved() && !s.body)
        drawTails(g, s.me.x, s.me.y, s.me.dir, now, Math.min(1, (now - wokeAt) / 500));
    },
    glow: () => (evolved() || (evo.wake && beats > 0) || now - bladeAt < 100 ? SILVER : null),
    drawWake,
    /** 하얀 번쩍임 */
    flash: () => (calm ? 0.4 : 1) * Math.max(0, 1 - (now - clash.at) / 520),
    waiting: () => waking(),
    ready: () => evo.wake?.phase === 'wait',
    foeR: duelEnemy(plan).radius,
  };
}
