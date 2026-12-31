/** 막둥이의 몸짓과 줄·겨누기 그림. 네 장면이 함께 쓴다 */
import type { Catch } from '../../core/pull';
import type { Ctx } from '../../gfx/figure';
import { drawArrows, drawBeam, drawGlow, drawLine, drawSweep, type KidPose } from './art';
import { HOOK, ME, type Hook, type Me } from './hook';
import type { Kit } from './kit';

export function kidPose(me: Me, hook: Hook, t: number): KidPose {
  const { line } = hook;
  const zip = line?.stage === 'zip';
  const past = t - me.swungAt;
  return {
    look: me.look,
    moving: me.moving,
    running: me.running,
    back: Math.sin(me.dir) < -0.8 && !line,
    lift: zip ? 14 : 0,
    fly: zip ? line.dir : null,
    spin: me.dash ? ((t - me.dash.at) / ME.dashMs) * Math.PI * 2 : 0,
    swing: past < 240 ? past / 240 : null,
    dizzy: t < me.stun,
    cast: hook.aim ?? (line ? Math.atan2(line.tip.y - me.y, line.tip.x - me.x) : null),
  };
}
/** 톡 누르면 걸릴 것의 빛, 겨누는 줄기, 나간 줄 */
export function drawRig(
  g: Ctx,
  kit: Kit,
  o: {
    me: Me;
    hook: Hook;
    tip: { x: number; y: number };
    list: readonly Catch[];
    lift(id: number): number;
    /** 미끄러질 것도 빛난다(모자) */
    tease?: boolean;
  },
) {
  const { me, hook, list, lift } = o;
  if (hook.aim !== null) {
    drawBeam(g, me, hook.aim, hook.reach, HOOK.half);
    const [cx, sy] = [Math.cos(hook.aim), Math.sin(hook.aim)];
    for (const c of list) {
      const [dx, dy] = [c.x - me.x, c.y - me.y];
      const along = dx * cx + dy * sy;
      if (along > 0 && along < hook.reach && Math.abs(dy * cx - dx * sy) < c.r + HOOK.half + 4)
        drawGlow(g, c, kit.now, lift(c.id));
    }
  } else if (hook.pick && (o.tease || hook.pick.heft !== 'slick'))
    drawGlow(g, hook.pick, kit.now, lift(hook.pick.id));
  const { line } = hook;
  if (!line) return;
  const [held] = line.caught;
  if (line.stage === 'swing') drawSweep(g, me, line, 16);
  drawLine(g, line, o.tip, held ? lift(held.id) : 8);
  if (line.stage === 'taut' && kit.arrows <= 2) drawArrows(g, me, line.dir, kit.now);
}
