/** 셋째 장면을 화면에 잇는다: 규칙은 boar */
import type { Rng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import { shout } from '../horde/fx';
import { drawBoar } from '../wild/art';
import { drawBarb, drawKid, rodTip } from './art';
import { BOAR, catchable, FIELD, openHunt, POLE_ID, POLES, stepHunt, type BoarEvent } from './boar';
import type { Kit, Part } from './kit';
import { drawRig, kidPose } from './rig';
import { hookSound } from './roofScene';
import { drawCharge, drawClearing, drawThick, fence } from './wildArt';

export function createBoarScene(kit: Kit, rng: Rng): Part {
  const s = openHunt();
  const { fx, label } = kit;
  let hitAt = -1e9;
  function react(e: BoarEvent) {
    const { boar, me } = s;
    switch (e.type) {
      case 'hook':
        hookSound(kit, e.e, me);
        if (e.e.type === 'slipped' && !e.e.c && s.hook.line)
          fx.word(s.hook.line.tip, label('ting'), 22, '#e7f5ff', 20);
        return;
      case 'scrape':
        return fx.ring('dig');
      case 'charge':
        return fx.ring('roar', 4);
      case 'wall':
        kit.jolt(6);
        fx.ring('thud', -3);
        fx.burst({ x: boar.x, y: boar.y }, '#8fbf6a', 9, 130, 5);
        return;
      case 'hit':
        kit.stop(50);
        kit.jolt(9);
        fx.ring('hurt');
        fx.burst({ x: me.x, y: me.y - 14 }, '#ffd43b', 9, 190, 6, true);
        return;
      case 'mount':
        kit.stop(90);
        kit.jolt(10);
        fx.ring('heavy');
        kit.teach('ride');
        return;
      case 'slap':
        hitAt = s.t;
        kit.stop(40);
        kit.jolt(4);
        fx.ring('hit', e.n);
        fx.burst({ x: boar.x, y: boar.y - 34 }, '#ffd43b', 7, 150, 5, true);
        return;
      case 'thrown':
        fx.ring('throw', -4);
        kit.jolt(6);
        return;
      case 'sit':
        kit.stop(120);
        kit.jolt(8);
        fx.ring('thud', -6);
        fx.burst({ x: boar.x, y: boar.y + 8 }, '#e8d6b0', 12, 130, 7);
        return;
      case 'sniff':
        return fx.ring('nibble', -3);
      case 'lie':
        fx.ring('good');
        return;
      case 'dash':
        return fx.ring('dash');
      case 'bat':
        return fx.ring('swing');
    }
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
      stepHunt(s, input, rng, dt);
      const list = s.events;
      s.events = [];
      for (const e of list) react(e);
      if (s.t > 900) kit.teach('boar');
    },
    aim(view) {
      // 나와 멧돼지가 늘 한 화면에
      const z = Math.min(view.width / FIELD.w, view.height / (FIELD.h + 10));
      const near = s.ride && !kit.calm ? 1.15 : 1;
      const low = view.width > 600 ? 0 : (view.height / 2 - (FIELD.h * z) / 2 - 56) / z;
      return {
        x: FIELD.w / 2 + (near > 1 ? (s.boar.x - FIELD.w / 2) * 0.2 : 0),
        y: FIELD.h / 2 + low + (near > 1 ? (s.boar.y - FIELD.h / 2) * 0.2 : 0),
        z: z * near,
      };
    },
    mouth: () => null,
    draw(g: Ctx) {
      const { now } = kit;
      const { me, boar, hook } = s;
      drawClearing(g);
      const past = s.t - boar.at;
      if (boar.mode === 'scrape') drawCharge(g, boar, past / BOAR.scrape);
      const list: { y: number; draw: () => void }[] = [];
      const add = (y: number, draw: () => void) => list.push({ y, draw });
      fence(g, add, now);
      POLES.forEach((p, i) => add(p.y, () => drawThick(g, i, now)));
      const p = { ...kidPose(me, hook, s.t), scarf: true };
      const jump = s.toss ? Math.sin(((s.t - s.toss.at) / s.toss.ms) * Math.PI) * 44 : 0;
      const buck = s.ride ? Math.abs(Math.sin(s.t / 90)) * 10 : 0;
      const lie = boar.mode === 'down' ? Math.min(1, past / 420) : 0;
      add(boar.y, () => {
        g.save();
        if (lie > 0) {
          // 옆으로 눕는다
          g.translate(boar.x, boar.y + 14);
          g.rotate(lie * 1.45);
          g.translate(-boar.x - lie * 8, -boar.y - 14 + lie * 18);
        }
        drawBoar(g, boar.x, boar.y + 20 - buck, now, {
          dir: boar.dir,
          r: BOAR.r + 2,
          moving: boar.mode === 'stroll' || boar.mode === 'charge' || boar.mode === 'ridden',
          scrape: boar.mode === 'scrape',
          shock: boar.mode === 'sit' || s.t - hitAt < 160,
        });
        g.restore();
      });
      const kid = s.ride ? { ...me, y: me.y - 16 - buck * 1.4, x: me.x + s.ride.lean * -4 } : me;
      add(s.ride ? boar.y + 1 : jump ? 3000 : me.y, () =>
        drawKid(g, kid, now, {
          ...p,
          ...(jump && { lift: jump, spin: (s.t - s.toss!.at) / 60 }),
          ...(s.ride && { fly: Math.PI / 2 + s.ride.lean * 0.5, back: false }),
        }),
      );
      list.sort((a, b) => a.y - b.y);
      for (const o of list) o.draw();
      if (boar.mode === 'pant')
        for (let i = 0; i < 2; i++) {
          const q = (now / 500 + i / 2) % 1;
          g.globalAlpha = 0.6 * (1 - q);
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(boar.x + Math.cos(boar.dir) * (30 + q * 20), boar.y - 8 - q * 10, 4 + q * 6, 0, 7);
          g.fill();
          g.globalAlpha = 1;
        }
      if (s.ride) {
        // 기우는 쪽의 반대로
        shout(
          g,
          s.ride.lean > 0 ? '◀' : '▶',
          boar.x - s.ride.lean * 62,
          boar.y - 34,
          28,
          '#fff3bf',
        );
        const need = s.rides >= 3 ? BOAR.need : 0;
        for (let i = 0; i < need; i++) {
          g.fillStyle = i < s.slaps ? '#ffd43b' : 'rgba(30,20,20,0.45)';
          g.beginPath();
          g.arc(boar.x - 24 + i * 16, boar.y - 78, 6, 0, 7);
          g.fill();
        }
      } else if (boar.mode !== 'sit' && boar.mode !== 'down') {
        // 몇 번째 타나
        for (let i = 0; i < 3; i++) {
          g.fillStyle = i < s.rides ? '#ffd43b' : 'rgba(30,20,20,0.4)';
          g.beginPath();
          g.arc(boar.x - 13 + i * 13, boar.y - 48, 4.6, 0, 7);
          g.fill();
        }
      }
      if (boar.mode === 'sit' && past > 900) {
        // 내 바늘에 달린 냄새를 맡는다
        const q = Math.min(1, (past - 900) / 400);
        const tip = rodTip(me, p);
        const at = {
          x: tip.x + (boar.x + Math.cos(boar.dir) * 20 - tip.x) * q,
          y: tip.y + (boar.y - 6 - tip.y) * q,
        };
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(tip.x, tip.y);
        g.lineTo(at.x, at.y);
        g.stroke();
        drawBarb(g, at.x, at.y + 4, Math.PI / 2);
        if (past > 1100 && past < 2500)
          shout(g, '?', boar.x, boar.y - 52 + Math.sin(now / 90) * 3, 26, '#fff6e0');
      }
      drawRig(g, kit, {
        me,
        hook,
        tip: rodTip(kid, p),
        list: catchable(s).filter((c) => c.heft !== 'slick'),
        lift: (id) => (id >= POLE_ID ? 40 : 6),
      });
    },
    peek: () => ({
      part: 3,
      me: { x: s.me.x, y: s.me.y },
      boar: { x: s.boar.x, y: s.boar.y, dir: s.boar.dir, mode: s.boar.mode },
      rides: s.rides,
      slaps: s.slaps,
      riding: s.ride !== null,
      bag: s.rides > 0 ? ['boar'] : [],
    }),
  };
}
