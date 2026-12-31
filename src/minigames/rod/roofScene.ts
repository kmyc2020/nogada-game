/** 첫 장면을 화면에 잇는다: 규칙은 roofs, 그림은 roofArt, 여기서는 소리와 카메라 */
import type { Rng } from '../../core/rng';
import type { Ctx } from '../../gfx/figure';
import {
  drawArrows,
  drawBeam,
  drawGlow,
  drawKid,
  drawLine,
  drawSweep,
  rodTip,
  type KidPose,
} from './art';
import { HOOK, type HookEvent } from './hook';
import { clampTo, type Kit, type Part } from './kit';
import {
  bakeVillage,
  drawBlind,
  drawBoat,
  drawHome,
  drawLadder,
  drawMagpie,
  drawPerson,
  drawPoles,
  drawRidge,
  drawThing,
  drawTree,
  plants,
} from './roofArt';
import {
  BLIND,
  catchable,
  DOCK,
  HIDE,
  isPerson,
  LAND,
  one,
  openRoofs,
  ROOFS,
  stepRoofs,
  TREE,
  WALL,
  type Kind,
  type RoofEvent,
  type Roofs,
} from './roofs';

/** 던지고 걸리고 닿는 소리. 어느 장면이나 같다 */
export function hookSound(kit: Kit, e: HookEvent, at: { x: number; y: number }) {
  const { fx } = kit;
  switch (e.type) {
    case 'cast':
      return fx.ring('swing', 5);
    case 'hooked':
      kit.stop(35);
      kit.jolt(2);
      fx.ring('snap');
      fx.burst({ x: e.c.x, y: e.c.y - 8 }, '#ffe27a', 5, 110, 4, true);
      if (e.c.heft === 'light') fx.ring('reel');
      if (e.c.heft === 'heavy') fx.ring('dash');
      return;
    case 'slipped':
      if (e.c) return fx.ring('nibble', -4);
      kit.stop(20);
      kit.jolt(1);
      fx.ring('block');
      return;
    case 'swung':
      return fx.ring('throw', -4);
    case 'arrived':
      if (e.c?.heft !== 'heavy') return fx.ring('grab', 4);
      kit.stop(30);
      kit.jolt(5);
      fx.ring('thud');
      fx.burst({ x: at.x, y: at.y + 6 }, '#e8d6b0', 6, 80, 4);
  }
}

export function createRoofScene(kit: Kit, rng: Rng): Part & { s: Roofs } {
  const s = openRoofs();
  const { fx, label } = kit;
  let ground: { canvas: HTMLCanvasElement; k: number } | null = null;
  let arrows = 0;
  let sweeping = false;
  let hits = 0;

  const word = (id: number, key: string, size = 22, color = '#ffd43b') => {
    const o = s.things[id]!;
    fx.word({ x: o.x, y: o.y - 24 }, label(key), size, color);
  };
  function got(kind: Kind) {
    if (kind === 'chicken') {
      fx.ring('knock', 9);
      fx.word(s.me, label('hen'), 22, '#fff6e0', 46);
    }
    if (kind === 'laundry') fx.ring('swing', -5);
    if (kind === 'chime') fx.ring('bell', 5);
  }
  function react(e: RoofEvent) {
    switch (e.type) {
      case 'hook': {
        hookSound(kit, e.e, s.me);
        const c = 'c' in e.e ? e.e.c : null;
        if (e.e.type === 'hooked' && c?.heft === 'even') {
          arrows += 1;
          hits = 0;
          kit.teach('swing');
        }
        if (e.e.type === 'arrived' && e.kind) got(e.kind);
        return;
      }
      case 'dash':
        return fx.ring('dash');
      case 'hop':
        return fx.ring('swing', 9);
      case 'bat':
        fx.ring('swing');
        if (!e.hit) return;
        kit.stop(40);
        kit.jolt(4);
        fx.ring('hit');
        fx.burst({ x: s.me.x + s.me.look * 22, y: s.me.y - 12 }, '#ffd43b', 7, 150, 5, true);
        return;
      case 'land':
        fx.ring('thud', 6);
        return fx.burst({ x: e.x, y: e.y }, '#e8d6b0', 5, 70, 3.5);
      case 'splat':
        fx.ring('bubble', -5);
        return fx.burst({ x: e.x, y: e.y - 14 }, '#f08c2e', 9, 130, 4.5);
      case 'sheet':
        fx.ring('grab', -4);
        return word(e.id, 'sheet', 20, '#ffffff');
      case 'bump':
        kit.jolt(7);
        fx.ring('hit', hits++);
        fx.burst({ x: e.x, y: e.y - 14 }, '#ffd43b', 8, 170, 6, true);
        return word(e.id, 'bump', 24);
      case 'coins':
        fx.ring('coin');
        return fx.word(s.me, label('coins'), 20, '#ffd43b', 50);
      case 'spill':
        fx.ring('knock', 4);
        return kit.speak('seller', 'say.tofu', 1800);
      case 'magpie':
        return fx.ring('crack', 9);
      case 'snap':
        fx.ring('snap', 5);
        return fx.word(s.me, label('snap'), 26, '#ffffff', 54);
      case 'ding':
        fx.ring('bell', 7);
        return fx.word(one(s, 'chime'), label('ding'), 20, '#ffe27a', 30);
      case 'blank':
        return fx.ring('no');
      case 'snatch':
        fx.ring('grab', -5);
        kit.jolt(3);
        return kit.speak('neoksal', 'say.back', 1400);
      case 'dodge':
        return;
      case 'say':
        return kit.speak(s.things[e.id]!.kind, `say.${e.key}`, e.ms);
    }
  }

  function pose(): KidPose {
    const { me, hook } = s;
    const { line } = hook;
    const zip = line?.stage === 'zip';
    const cast = hook.aim ?? (line ? Math.atan2(line.tip.y - me.y, line.tip.x - me.x) : null);
    const hop = s.hop
      ? Math.sin(Math.min(1, (s.t - s.hop.at) / s.hop.ms) * Math.PI) * s.hop.high
      : 0;
    const past = s.t - me.swungAt;
    return {
      look: me.look,
      moving: me.moving,
      running: me.running,
      back: Math.sin(me.dir) < -0.8 && !line,
      lift: zip ? 14 : hop,
      fly: zip ? line.dir : s.hang ? 0 : null,
      spin: me.dash ? ((s.t - me.dash.at) / 280) * Math.PI * 2 : 0,
      swing: past < 240 ? past / 240 : null,
      hat: s.hatOn,
      dizzy: s.t < me.stun,
      cast,
    };
  }
  const part = {
    s,
    get me() {
      return s.me;
    },
    get hook() {
      return s.hook;
    },
    get done() {
      return s.done;
    },
    buttons: ['attack', 'dash', 'throw', 'run'] as const,
    step(input: Parameters<Part['step']>[0], dt: number) {
      stepRoofs(s, input, rng, dt);
      const list = s.events;
      s.events = [];
      for (const e of list) react(e);
      const now = s.hook.line?.stage === 'swing';
      if (now && !sweeping) fx.ring('swing', -6);
      sweeping = now;
      if (s.boat && s.hidAt === null) kit.teach('boat');
    },
    aim(view: { width: number; height: number }) {
      const z = Math.max(
        view.width > 600 ? 1.25 : 1,
        view.width / LAND.width,
        view.height / LAND.height,
      );
      const look = s.hook.aim;
      const [dx, dy] = look === null ? [0, 0] : [Math.cos(look) * 50, Math.sin(look) * 50];
      // 폰에서는 아래의 단추만큼 위로 올려 본다
      const low = view.width > 600 ? 0 : 46;
      return {
        // 오른쪽 끝에서도 내가 단추 뒤에 숨지 않게
        x: clampTo(s.me.x + dx, view.width / 2 / z, LAND.width + 130),
        y: Math.max(
          view.height / 2 / z - 40,
          Math.min(LAND.height + low * 2 - view.height / 2 / z, s.me.y + dy + low),
        ),
        z,
      };
    },
    mouth(who: string) {
      const o = s.things.find((q) => q.kind === who);
      return o ? { x: o.x, y: o.y - 46 } : null;
    },
    draw(g: Ctx) {
      const k = Math.min(2, g.getTransform().a);
      if (!ground || Math.abs(ground.k - k) > 0.2) ground = { canvas: bakeVillage(k), k };
      g.fillStyle = '#b8b45f';
      g.fillRect(-200, -300, LAND.width + 500, 900);
      g.fillStyle = '#4f94b8';
      g.fillRect(-200, LAND.river, LAND.width + 500, 400);
      g.drawImage(ground.canvas, 0, 0, LAND.width, LAND.height);
      const { now } = kit;
      const { me, hook } = s;
      const list: { y: number; draw: () => void }[] = [];
      const add = (y: number, draw: () => void) => list.push({ y, draw });
      const roofY = (i: number) => ROOFS[i]!.y + ROOFS[i]!.h + WALL;
      ROOFS.forEach((_, i) => add(roofY(i), () => drawHome(g, i, now)));
      plants(g, add, now);
      add(149, () => drawPoles(g));
      add(TREE.y, () => drawTree(g, now));
      const away = s.hidAt === null ? 0 : Math.max(0, s.t - s.hidAt - 5200) * 0.05;
      add(DOCK.y + 60, () => drawBoat(g, s, now, away));
      for (const o of s.things) {
        const on = o.roof !== null && o.mode !== 'pull' ? roofY(o.roof) + 1 : null;
        const high = o.mode === 'pull' || o.mode === 'fly' || o.kind === 'kite' ? 2000 : null;
        const base =
          o.kind === 'laundry' && o.mode === 'rest'
            ? 150
            : o.kind === 'persimmon' && o.mode === 'rest'
              ? TREE.y + 1
              : o.kind === 'nest'
                ? roofY(2) + 2
                : o.kind === 'chime'
                  ? roofY(1) + 2
                  : null;
        const y = high ?? on ?? base ?? o.y;
        if (o.kind === 'ridge') add(y, () => drawRidge(g, o));
        else if (isPerson(o)) add(y, () => drawPerson(g, s, o, now));
        else if (s.float === o.id || s.hand === o.id) add(3001, () => drawThing(g, s, o, now));
        else add(y, () => drawThing(g, s, o, now));
      }
      const p = pose();
      const free = s.hop || s.hang || hook.line?.stage === 'zip';
      if (s.hidAt === null) {
        add(free ? 3000 : s.roof !== null ? roofY(s.roof) + 3 : me.y, () => drawKid(g, me, now, p));
      }
      if (s.neoksal.mode === 'ladder') add(roofY(s.neoksal.roof ?? 0) + 1, () => drawLadder(g, s));
      list.sort((a, b) => a.y - b.y);
      for (const o of list) o.draw();
      drawMagpie(g, s, now);
      if (s.hidAt !== null) return;
      // 줄과 겨누기
      const lift = (kind: Kind) =>
        kind === 'ridge'
          ? 32
          : kind === 'chime' || kind === 'nest'
            ? 12
            : isPerson({ kind } as never)
              ? 14
              : 4;
      if (hook.aim !== null) {
        drawBeam(g, me, hook.aim, HOOK.reach, HOOK.half);
        const [cx, sy] = [Math.cos(hook.aim), Math.sin(hook.aim)];
        for (const c of catchable(s)) {
          const [dx, dy] = [c.x - me.x, c.y - me.y];
          const along = dx * cx + dy * sy;
          if (along > 0 && along < HOOK.reach && Math.abs(dy * cx - dx * sy) < c.r + HOOK.half + 4)
            drawGlow(g, c, now, lift(s.things[c.id]!.kind));
        }
      } else if (hook.pick) drawGlow(g, hook.pick, now, lift(s.things[hook.pick.id]!.kind));
      if (hook.line) {
        const kind = hook.line.caught[0] && s.things[hook.line.caught[0].id]!.kind;
        if (hook.line.stage === 'swing') drawSweep(g, me, hook.line, 16);
        drawLine(g, hook.line, rodTip(me, p), kind ? lift(kind) : 8);
        if (hook.line.stage === 'taut' && arrows <= 2) drawArrows(g, me, hook.line.dir, now);
      }
    },
    over(g: Ctx, view: { width: number; height: number }) {
      const past = s.t - s.blind;
      if (past < BLIND) {
        const o = s.things[s.float ?? 0]!;
        drawBlind(g, view.width, view.height, 1 - past / BLIND, o.hue, kit.now);
      }
      if (s.hidAt !== null) {
        const q = (s.t - s.hidAt - (HIDE - 2800)) / 2600;
        if (s.t - s.hidAt > 3600 && s.t - s.hidAt < 5200) kit.speak('boat', 'say.yawn', 900);
        if (q > 0) {
          g.fillStyle = `rgba(12,14,30,${Math.min(1, q)})`;
          g.fillRect(0, 0, view.width, view.height);
        }
      }
    },
    peek: () => ({
      part: 1,
      roof: s.roof,
      me: { x: s.me.x, y: s.me.y },
      float: s.float,
      hand: s.hand,
      bag: [...s.bag],
      mode: s.neoksal.mode,
      dodged: s.dodged,
      boat: s.boat,
      hid: s.hidAt !== null,
      pick: s.hook.pick && s.things[s.hook.pick.id]!.kind,
      things: s.things
        .filter((o) => o.kind !== 'ridge')
        .map((o) => ({ kind: o.kind, x: o.x, y: o.y, mode: o.mode })),
    }),
  };
  // 하품은 배에서
  const { mouth } = part;
  part.mouth = (who) => (who === 'boat' ? { x: DOCK.x + 62, y: DOCK.y - 4 } : mouth(who));
  return part;
}
