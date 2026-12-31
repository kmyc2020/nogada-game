/** 둘째 장면을 화면에 잇는다: 규칙은 den, 그림은 denArt */
import type { Rng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import { shout } from '../horde/fx';
import { drawKid, rodTip } from './art';
import { catchable, DEN, LOOK, LOOT, openDen, stepDen, type Bro, type DenEvent } from './den';
import {
  drawBrother,
  drawDen,
  drawHung,
  drawKey,
  drawPot,
  drawPotLid,
  drawQuilt,
  drawRoll,
  drawSash,
  drawSpoon,
  drawTumble,
} from './denArt';
import { clampTo, type Kit, type Part } from './kit';
import { drawRig, kidPose } from './rig';
import { hookSound } from './roofScene';

const NAMES = ['deop', 'sal', 'kku'] as const;

export function createDenScene(kit: Kit, rng: Rng): Part {
  const s = openDen();
  const { fx, label } = kit;
  let sweeping = false;
  let hits = 0;
  let caughtAt = -1e9;
  let sashAt = -1e9;
  let lidAt = -1e9;
  let doorAt = -1e9;
  let freeAt = -1e9;
  /** 들어서면 셋이 저희끼리 하는 말 */
  let talk = 0;

  function react(e: DenEvent) {
    switch (e.type) {
      case 'hook':
        hookSound(kit, e.e, s.me);
        if (e.e.type === 'hooked' && e.e.c.heft === 'even') {
          kit.arrows += 1;
          hits = 0;
          kit.teach('swing');
        }
        return;
      case 'stir':
        return fx.ring('tap', -6);
      case 'look':
        return fx.ring('tap', 3);
      case 'loot':
        if (e.id === 'key') return fx.ring('coin', 5);
        kit.jolt(5);
        if (e.id === 'lid') {
          lidAt = s.t;
          fx.ring('bell', -5);
          fx.word({ x: s.me.x, y: s.me.y - 40 }, label('clang'), 24, '#ffe27a');
          return kit.speak('sal', 'say.lid', 2400);
        }
        sashAt = s.t;
        return fx.ring('grab', -5);
      case 'caught':
        caughtAt = s.t;
        kit.stop(60);
        fx.ring('tap');
        return fx.ring('knock', 6);
      case 'tucked':
        fx.ring('grab', -3);
        return kit.speak('kku', 'say.cold', 1300);
      case 'free':
        freeAt = s.t;
        kit.stop(70);
        kit.jolt(6);
        fx.ring('swing', -8);
        return fx.ring('throw', -2);
      case 'freed':
        fx.ring('thud');
        kit.jolt(6);
        fx.burst({ x: s.me.x, y: s.me.y }, '#e8d6b0', 9, 110, 5);
        kit.speak('kku', 'say.out', 1900);
        return kit.speak('me', 'say.let', 1300);
      case 'fly':
        kit.jolt(7);
        fx.ring('hit', hits++);
        fx.burst({ x: e.x, y: e.y - 16 }, '#ffd43b', 8, 170, 6, true);
        return;
      case 'scarf':
        kit.scarf = true;
        return kit.speak('kku', 'say.scarf', 1800);
      case 'hug':
        fx.ring('grab', -6);
        return fx.word(s.me, label('hug'), 22, '#ffc9d6', 44);
      case 'dash':
        return fx.ring('dash');
      case 'bat':
        fx.ring('swing');
        if (!e.hit) return;
        kit.stop(40);
        return fx.ring('hit');
      case 'open':
        doorAt = s.t;
        fx.ring('knock', -6);
        return fx.ring('good');
    }
  }
  const wrapped = () => s.phase === 'wrap' || s.phase === 'tuck';
  function drawBroAt(g: Ctx, b: Bro) {
    const { now } = kit;
    const home = s.phase === 'wrap' || (s.phase === 'tuck' && b.id !== 2);
    const eyes = s.t - caughtAt < 700;
    const side = home && b.mode === 'look' ? (s.me.x > b.x ? 0.6 : -0.6) : b.look;
    if (home) {
      const heave =
        b.mode === 'stir' ? -Math.abs(Math.sin(((s.t - b.at) / LOOK.stir) * Math.PI * 2)) * 8 : 0;
      drawBrother(g, b.id, b.x, b.y, now, {
        back: b.mode !== 'look' && !eyes,
        side,
        heave,
        shock: eyes,
        bare: b.id === 0 && s.got.includes('sash'),
      });
      if (b.mode === 'stir' || b.mode === 'look')
        shout(
          g,
          b.mode === 'stir' ? '…' : '!',
          b.x,
          b.y - 58,
          b.mode === 'stir' ? 20 : 26,
          b.mode === 'stir' ? '#fff6e0' : '#ff8787',
        );
      return;
    }
    const walking = b.mode === 'walk' && s.phase !== 'out';
    drawBrother(g, b.id, b.x, b.y, now, {
      side,
      step: walking || s.phase === 'tuck' ? Math.sin(now / 100 + b.id) : 0,
      arms: walking && s.phase !== 'roll' ? 1 : b.mode === 'roll' ? 0.8 : 0,
      lift: b.z,
      spin: b.mode === 'roll' ? ((s.t - b.at) / 140) * (b.vx < 0 ? -1 : 1) : 0,
      dizzy: b.mode === 'down' || b.mode === 'out',
      shock: b.mode === 'held' || b.mode === 'roll',
      bare: b.id === 0,
      scarf: b.id === 2 && s.scarf === null,
    });
  }
  const part: Part = {
    get me() {
      return s.me;
    },
    get hook() {
      return s.hook;
    },
    get done() {
      return s.done;
    },
    get buttons() {
      return wrapped() || s.phase === 'roll'
        ? (['throw'] as const)
        : (['attack', 'dash', 'throw', 'run'] as const);
    },
    step(input, dt) {
      const was = s.t;
      stepDen(s, input, rng, dt);
      const list = s.events;
      s.events = [];
      for (const e of list) react(e);
      for (const [at, who] of [
        [900, 'deop'],
        [4200, 'sal'],
        [7600, 'kku'],
      ] as const)
        if (s.phase === 'wrap' && was < at && s.t >= at && talk++ < 3)
          kit.speak(who, `say.${who}`, who === 'kku' ? 1900 : 3200);
      if (s.t > 700 && s.phase === 'wrap') kit.teach('den');
      const now = s.hook.line?.stage === 'swing';
      if (now && !sweeping) fx.ring('swing', -6);
      sweeping = now;
    },
    aim(view) {
      const wide = view.width > 600;
      // 낚을 것과 내가 늘 한 화면에
      const z = Math.min(view.width / DEN.w, view.height / (wrapped() ? 510 : 460), 1.25);
      const low = wide ? 0 : 58;
      return {
        x: clampTo(s.me.x, view.width / 2 / z, DEN.w),
        y: wrapped()
          ? 362 + low * 0.2
          : Math.max(
              view.height / 2 / z,
              Math.min(DEN.h + 20 + low * 2 - view.height / 2 / z, s.me.y + low - 40),
            ),
        z,
      };
    },
    mouth(who) {
      if (who === 'me') return { x: s.me.x, y: s.me.y - 40 };
      const b = s.bros[NAMES.indexOf(who as 'deop')];
      return b ? { x: b.x, y: b.y - (b.id === 0 ? 56 : 48) } : null;
    },
    draw(g) {
      const { now } = kit;
      const { me, hook } = s;
      const open = s.phase === 'out' ? Math.min(1, (s.t - doorAt) / 400) : 0;
      const pulling = hook.line?.caught[0]?.id;
      const has = (id: 'key' | 'lid' | 'sash') => s.got.includes(id);
      drawDen(g, open, !has('key') && !(wrapped() && pulling === 0));
      const list: { y: number; draw: () => void }[] = [];
      const add = (y: number, draw: () => void) => list.push({ y, draw });
      const lidOn = !has('lid') && !(wrapped() && pulling === 1);
      add(DEN.pot.y + 4, () => {
        drawPot(g, now, lidOn);
        if (lidOn) drawPotLid(g, DEN.pot.x, DEN.pot.y - 10);
      });
      for (const b of s.bros) add(b.y + b.z * 4, () => drawBroAt(g, b));
      if (has('lid')) {
        const q = Math.min(1, (s.t - lidAt) / 500);
        add(596, () =>
          drawPotLid(g, 226, 590 - Math.abs(Math.sin(q * 9)) * 14 * (1 - q), (1 - q) * 6),
        );
      }
      const p = { ...kidPose(me, hook, s.t), scarf: kit.scarf };
      let tip = rodTip(me, p);
      if (wrapped()) {
        const y = me.y - 13;
        tip = {
          x: me.x + Math.cos(me.dir) * 52 - Math.sin(me.dir) * 11,
          y: y + Math.sin(me.dir) * 52 + Math.cos(me.dir) * 11,
        };
        const wriggle = has('sash') && s.t - sashAt < 500 ? Math.sin(s.t / 30) * 3 : 0;
        add(me.y, () => drawRoll(g, { x: me.x + wriggle, y: me.y }, me.dir, 0, s.tucks / 2, now));
        if (s.phase === 'tuck' && s.t - s.since > 450 && s.t - s.since < 1500)
          add(me.y + 1, () => drawSpoon(g, me.x + 10, me.y - 44));
        if (has('key') && !hook.line)
          add(me.y + 2, () => drawHung(g, { x: tip.x + 12, y: tip.y + 2 }, now));
      } else if (s.phase === 'roll') {
        const q = Math.min(1, (s.t - freeAt) / 500);
        add(1, () => drawQuilt(g, 180, 560, freeAt < 0 ? 1 : q));
        add(me.y, () => drawTumble(g, me, -((180 - me.x) / 120) * Math.PI * 4));
      } else {
        add(1, () => drawQuilt(g, 180, 560, 1));
        add(hook.line?.stage === 'zip' ? 3000 : me.y, () => drawKid(g, me, now, p));
      }
      list.sort((a, b) => a.y - b.y);
      for (const o of list) o.draw();
      if (s.scarf !== null && s.t - s.scarf < 600) {
        // 목도리가 날아와 감긴다
        const q = (s.t - s.scarf) / 600;
        const b = s.bros[2]!;
        const at = {
          x: b.x + (me.x - b.x) * q,
          y: b.y - 30 + (me.y - b.y) * q - Math.sin(q * Math.PI) * 50,
        };
        g.fillStyle = '#e03131';
        g.beginPath();
        g.ellipse(at.x, at.y, 14, 5, s.t / 80, 0, Math.PI * 2);
        g.fill();
      }
      if (s.phase === 'roll') return;
      drawRig(g, kit, {
        me,
        hook,
        tip,
        list: catchable(s),
        lift: (id) => (id >= 10 ? 16 : id === 1 ? 8 : id === 2 ? 2 : 0),
      });
      const { line } = hook;
      if (!wrapped() || !line || pulling === undefined) return;
      if (pulling === 0) drawKey(g, line.tip.x, line.tip.y + 10, now / 90);
      if (pulling === 1) drawPotLid(g, line.tip.x, line.tip.y, now / 110);
      if (pulling === 2) {
        drawSash(g, { x: line.tip.x - 12, y: line.tip.y - 14 }, line.tip, now);
        if (Math.hypot(line.tip.x - LOOT.sash.x, line.tip.y - LOOT.sash.y) < 60)
          drawSash(g, LOOT.sash, line.tip, now);
      }
    },
    peek: () => ({
      part: 2,
      phase: s.phase,
      me: { x: s.me.x, y: s.me.y },
      bag: [...s.got],
      tucks: s.tucks,
      bros: s.bros.map((b) => ({ mode: b.mode, x: b.x, y: b.y, n: b.flown })),
      nextLook: s.nextLook - s.t,
    }),
  };
  return part;
}
