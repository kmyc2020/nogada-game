/** 넷째 장면을 화면에 잇는다: 규칙은 broom. 아무렇지 않아 보여야 한다. 빛도 큰 글자도 붙이지 않는다 */
import { createRng, type Rng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import { createStamps, drawMob, type Stamps } from '../horde/art';
import { addMob, emptyHorde, type Mob } from '../horde/horde';
import { drawBoar, leafyAt } from '../wild/art';
import { drawKid, rodTip } from './art';
import {
  BANK,
  catchable,
  hatAt,
  isHat,
  openBroom,
  stepBroom,
  SWEEP,
  type BroomEvent,
  type Bug,
} from './broom';
import type { Kit, Part } from './kit';
import { drawRig, kidPose } from './rig';
import { hookSound } from './roofScene';
import { drawBank, drawBridge, drawCandy, drawPuff, drawSweeper } from './wildArt';

export function createBroomScene(kit: Kit, rng: Rng): Part {
  const s = openBroom(rng);
  const { fx } = kit;
  const yard = emptyHorde();
  const seeds = createRng('bugs', 1);
  const mobs: Mob[] = s.bugs.map((b) => addMob(yard, b.kind, b, seeds));
  let stamps: Stamps | null = null;
  let puff: { x: number; y: number; at: number } | null = null;
  let candy = -1e9;
  let hits = 0;

  function react(e: BroomEvent) {
    switch (e.type) {
      case 'hook':
        // 모자를 노린 바늘은 소리 없이 되돌아온다
        if (e.e.type === 'slipped' && !e.e.c && s.him?.dodge) return;
        hookSound(kit, e.e, s.me);
        if (e.e.type === 'hooked' && e.e.c.heft === 'even') kit.arrows += 1;
        return;
      case 'flee':
        fx.ring('roar', 7);
        return;
      case 'rise':
        kit.jolt(6);
        return fx.ring('thud', -6);
      case 'dash':
        return fx.ring('dash');
      case 'ouch':
        kit.jolt(3);
        return fx.ring('hurt');
      case 'bat':
        hits = 0;
        fx.ring('swing');
        if (!e.hit) return;
        kit.stop(40);
        kit.jolt(4);
        return fx.ring('hit');
      case 'bonk':
        fx.note(hits++);
        return fx.burst({ x: e.x, y: e.y - 8 }, '#ffd43b', 4, 130, 4, true);
      case 'swish':
        puff = { x: s.him!.x + 8, y: s.him!.y, at: s.t };
        return fx.ring('swing', -10);
      case 'plop':
        fx.splash({ x: e.x, y: e.y }, 0.6);
        return fx.ring('splash', Math.min(24, e.n - 1));
      case 'feet':
        return kit.speak('him', 'say.feet', 1700);
      case 'left':
        return kit.speak('him', 'say.swept', 2600);
      case 'candy':
        candy = s.t;
        return fx.ring('item');
      case 'hush':
        fx.clear();
        return;
      case 'dodge':
        return fx.ring(e.how === 'brush' ? 'swing' : 'tap', -8);
      case 'nudge':
        return;
    }
  }
  function drawBug(g: Ctx, b: Bug) {
    const { now } = kit;
    const m = mobs[b.id]!;
    Object.assign(m, {
      x: b.x,
      y: b.y,
      dir: b.dir,
      mode: 'come',
      moving: b.moving,
      ball: null,
      until: 0,
    });
    if (b.mode === 'wind') Object.assign(m, { mode: 'wind', until: b.at + 520 });
    if (b.mode === 'fly') {
      const age = s.t - b.at;
      Object.assign(m, {
        mode: 'fly',
        ball: { vx: b.vx, vy: b.vy, age, turned: (age / 1000) * 12, links: 0, hit: new Set() },
      });
    }
    if (b.mode === 'down' || b.mode === 'float' || b.mode === 'pull' || b.mode === 'held')
      m.mode = 'down';
    if (b.mode === 'swim') {
      // 줄지어 떠내려가며 손을 흔든다
      g.save();
      g.beginPath();
      g.rect(b.x - 30, b.y - 40, 60, 43);
      g.clip();
      m.y += Math.sin(now / 240 + b.id) * 2;
      drawMob(g, stamps!, m, s.t, now);
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(b.x, b.y + 3, 13, 4, 0, 0, Math.PI * 2);
      g.stroke();
      const a = -Math.PI / 2 + Math.sin(now / 130 + b.id) * 0.7;
      g.strokeStyle = b.kind === 'shell' ? '#d9603f' : '#7fae4a';
      g.lineWidth = 3.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(b.x + 9, b.y - 4);
      g.lineTo(b.x + 9 + Math.cos(a) * 12, b.y - 6 + Math.sin(a) * 12);
      g.stroke();
      return;
    }
    if (b.mode === 'slide') {
      // 앉은 채 미끄러진다
      g.save();
      g.translate(b.x, b.y);
      g.rotate(-0.16);
      g.translate(-b.x, -b.y);
      drawMob(g, stamps!, m, s.t, now);
      g.restore();
      return;
    }
    drawMob(g, stamps!, m, s.t, now);
  }
  return {
    get me() {
      return s.me;
    },
    get hook() {
      return s.hook;
    },
    get done() {
      return s.done;
    },
    buttons: ['attack', 'dash', 'throw', 'run'],
    step(input, dt) {
      stepBroom(s, input, dt);
      const list = s.events;
      s.events = [];
      for (const e of list) react(e);
    },
    aim(view) {
      const z = Math.min(view.width / BANK.w, view.height / (BANK.h + 10));
      const low = view.width > 600 ? 0 : (view.height / 2 - (BANK.h * z) / 2 - 56) / z;
      return { x: BANK.w / 2, y: BANK.h / 2 + low, z };
    },
    mouth: (who) => (who === 'him' && s.him ? { x: s.him.x, y: s.him.y - 40 } : null),
    draw(g) {
      const { now } = kit;
      const { me, hook, him } = s;
      const k = Math.min(2.5, g.getTransform().a);
      if (!stamps || Math.abs(stamps.k - k) > 0.2) stamps = createStamps(k);
      drawBank(g, now);
      for (let x = -160; x < BANK.river - 6; x += 24) {
        leafyAt(g, 2, x + 11, 24, now, 0);
        leafyAt(g, 2, x, 46 + ((x * 7) % 9), now, 0);
      }
      for (const b of s.bugs) if (b.mode === 'swim') drawBug(g, b);
      drawBridge(g);
      if (puff && s.t - puff.at < 500) drawPuff(g, puff.x, puff.y, SWEEP.r, (s.t - puff.at) / 500);
      const list: { y: number; draw: () => void }[] = [];
      const add = (y: number, draw: () => void) => list.push({ y, draw });
      for (const b of s.bugs)
        if (b.mode !== 'swim' && b.y < BANK.h + 60)
          add(b.mode === 'fly' ? 2000 : b.y, () => drawBug(g, b));
      if (s.t < 2200) {
        // 멧돼지가 귀를 세우고 달아난다
        const q = Math.max(0, s.t - 500) / 1000;
        add(300, () =>
          drawBoar(g, 290 - q * 420, 270 - q * 60, now, {
            dir: q > 0 ? Math.PI : Math.PI / 2,
            moving: q > 0,
            shock: q === 0,
          }),
        );
      }
      const p = { ...kidPose(me, hook, s.t), scarf: true };
      add(me.y, () => drawKid(g, me, now, p));
      if (him) {
        const past = s.t - him.strokeAt;
        const dodge = him.dodge && s.t - him.dodge.at < 620 ? him.dodge : null;
        add(him.y, () =>
          drawSweeper(g, him, now, {
            walk: true,
            stroke: past < 480 && s.phase !== 'hush' ? past / 480 : null,
            dodge: dodge && { how: dodge.how, q: (s.t - dodge.at) / 620 },
          }),
        );
      }
      list.sort((a, b) => a.y - b.y);
      for (const o of list) o.draw();
      const all = catchable(s);
      drawRig(g, kit, {
        me,
        hook,
        tip: rodTip(me, p),
        list: all,
        tease: true,
        lift: (id) => (isHat(all.find((c) => c.id === id) ?? null) ? 0 : 8),
      });
      if (s.t - candy < 1500) {
        const at = hook.line?.tip ?? { x: me.x, y: me.y - 62 };
        drawCandy(g, at.x, at.y - (hook.line ? 8 : 0));
      }
    },
    peek: () => ({
      part: 4,
      phase: s.phase,
      me: { x: s.me.x, y: s.me.y },
      wet: s.wet,
      tries: s.tries,
      him: s.him && hatAt(s.him),
      bag: s.candy > 0 ? ['candy'] : [],
    }),
  };
}
