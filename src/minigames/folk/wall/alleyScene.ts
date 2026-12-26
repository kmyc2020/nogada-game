/** 곶감 서리 ②: 뒷골목(M9-91). 규칙은 chase. 붙잡히면 감을 깎고 여기부터 다시 */
import { cue } from '../../../audio/cue';
import { drawFigure, HERO, shadow, type Ctx } from '../../../gfx/figure';
import type { InputFrame, StageView } from '../../engine/types';
import type { Kit, Part } from '../../first/kit';
import { textAt } from '../../duel/draw';
import {
  cellAt,
  mid,
  onRoute,
  startChase,
  stepChase,
  TILE,
  TUB,
  type ChaseEvent,
  type Point,
} from './chase';
import { createVoice } from './hands';
import {
  drawDol,
  drawFelt,
  drawFallen,
  drawFruit,
  drawGuard,
  drawLantern,
  drawLord,
} from './people';
import { drawAlley, drawBarrel, drawPanel, drawSky } from './place';

const ZOOM = 1.35;
const PEEL_MS = 4000;
const LIGHT_MS = 400;

export function createAlley(kit: Kit, strings: number, done: (left: number) => void): Part {
  const { calm, controls } = kit;
  const voice = createVoice(kit);
  let chase = startChase(strings);
  let tries = 0;
  let step = 0;
  let mode: 'run' | 'peel' | 'gone' = 'run';
  let modeAt = kit.now();
  const cam: Point & { set: boolean } = { x: 0, y: 0, set: false };
  /** 날아간 벙거지와 뺏긴 곶감 */
  let bits: { x: number; y: number; vx: number; vy: number; born: number; hat: boolean }[] = [];
  let chatter = 0;
  let nextTalk = 1.2;
  let pops = 0;

  const t = () => kit.now() / 1000;
  const since = () => kit.now() - modeAt;
  const toss = (p: Point, hat: boolean, i = 0) =>
    bits.push({ x: p.x, y: p.y - 12, vx: (i % 2 ? 1 : -1) * 60, vy: -170, born: kit.now(), hat });

  function hear(e: ChaseEvent) {
    switch (e.type) {
      case 'dead':
        voice.say('dol', `dead.${e.nth}`, 1300);
        nextTalk = chase.t + 4;
        return;
      case 'kick':
        cue('crack');
        kit.shake(10);
        return;
      case 'spill':
        cue('splash');
        return;
      case 'slip':
        cue('splash', 2);
        kit.later(e.i * 110, () => {
          cue('thud', pops++ * 2);
          kit.shake(6);
        });
        toss(chase.guards[e.i]!, true, e.i);
        return;
      case 'roll':
        cue('dash', -5);
        return;
      case 'bowled':
        cue('heavy');
        kit.shake(6);
        toss(chase.guards[e.i]!, true, e.i);
        return;
      case 'hop':
        cue('tap', 6);
        return;
      case 'grab':
        cue('grab');
        kit.shake(4);
        toss(chase.guards[e.i]!, false);
        return;
      case 'guard':
        cue('knock', e.i === 2 ? 3 : -2);
        return;
      case 'lord':
        voice.say('lord', 'lord.1', 1500);
        return;
      case 'beckon':
        voice.say('dol', 'run.1', 1200);
        return;
      case 'caught':
        cue('lost');
        mode = 'peel';
        modeAt = kit.now();
        return;
      case 'out':
        cue('good');
        mode = 'gone';
        modeAt = kit.now();
    }
  }

  function chat() {
    if (chase.t < nextTalk || voice.now()) return;
    const key = ['run.1', 'run.2', 'lord.2'][chatter++ % 3]!;
    voice.say(key === 'lord.2' ? 'lord' : 'dol', key, 1400);
    nextTalk = chase.t + 5;
  }

  function update(dtMs: number, input: InputFrame) {
    const dt = dtMs / 1000;
    controls.mates = [];
    controls.roaming = true;
    controls.strides = controls.strip = controls.stickless = false;
    controls.only = [];
    controls.read(input, { bomb: false, pet: false }, kit.now());
    const k = controls.take();
    bits = bits.filter((b) => kit.now() - b.born < 800);
    for (const b of bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 480 * dt;
    }
    if (mode === 'peel') {
      if (Math.floor((since() - dtMs) / 420) !== Math.floor(since() / 420)) cue('pick', -4);
      if (since() < PEEL_MS) return;
      tries++;
      chase = startChase(strings, tries);
      cam.set = false;
      pops = 0;
      nextTalk = 1.2;
      voice.hush();
      mode = 'run';
      modeAt = kit.now();
      return;
    }
    if (mode === 'gone') {
      if (since() > 350) done(chase.strings);
      return;
    }
    step += dt;
    for (const e of stepChase(chase, k.moveX, k.moveY, dt)) hear(e);
    chat();
    look(dtMs);
  }

  const view = { w: 360 / ZOOM, h: 640 / ZOOM };
  function look(dtMs: number) {
    const { me, dol } = chase;
    // 앞장선 돌쇠 쪽으로 조금 더 보여 준다
    const near = Math.hypot(me.x - dol.x, me.y - dol.y) < 160 ? 0.3 : 0;
    const x = me.x + (dol.x - me.x) * near - view.w / 2;
    const y = me.y + (dol.y - me.y) * near - view.h * 0.47;
    const at = {
      x: Math.max(-14, Math.min(16 * TILE + 14 - view.w, x)),
      y: Math.max(-40, Math.min(13 * TILE + 90 - view.h, y)),
    };
    const k = cam.set ? 1 - Math.exp(-dtMs / 130) : 1;
    cam.x += (at.x - cam.x) * k;
    cam.y += (at.y - cam.y) * k;
    cam.set = true;
  }

  function person(g: Ctx, p: Point, hop: number, draw: () => void) {
    shadow(g, p.x, p.y + 11, 11);
    g.save();
    g.translate(p.x, p.y - 3 - hop);
    draw();
    g.restore();
  }

  function drawRun(g: Ctx) {
    g.save();
    g.scale(ZOOM, ZOOM);
    g.translate(-cam.x, -cam.y);
    drawAlley(g, { x: cam.x, y: cam.y, w: view.w, h: view.h }, chase);
    const { me, dol, guards, lord, barrel, panel } = chase;
    const stride = Math.sin(step * 15);
    const tub = mid(TUB);
    const things: { y: number; draw(): void }[] = [
      {
        y: tub.y,
        draw: () => drawBarrel(g, tub.x - 8, tub.y, chase.spill === null ? null : 0),
      },
      {
        y: me.y,
        draw: () =>
          person(g, me, Math.sin((me.hop / 0.4) * Math.PI) * 17, () =>
            drawFigure(g, HERO, { look: me.face, step: me.moving ? stride : 0 }),
          ),
      },
      {
        y: dol.y,
        draw: () =>
          person(g, dol, 0, () => {
            const beckon = !dol.moving && dol.wait <= 0;
            const kick = chase.dead === 1 && dol.wait > 0 && dol.wait < 0.2;
            if (kick) g.rotate(-0.4 * dol.face);
            drawDol(g, {
              look: dol.face,
              step: dol.moving ? Math.sin(step * 15 + 1.4) : kick ? 1 : 0,
              got: chase.strings,
              bounce: dol.moving ? step * 18 : 0,
            });
            if (!beckon) return;
            g.strokeStyle = '#8a7a5a';
            g.lineWidth = 4;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(dol.face * 8, -3);
            g.lineTo(dol.face * 14, -14 - (calm ? 0 : Math.sin(t() * 14) * 4));
            g.stroke();
          }),
      },
    ];
    for (const [i, guard] of guards.entries()) {
      if (!guard.out) continue;
      // 나와 겹치면 옆으로 비켜 그린다: 붙잡힌 때에도 내가 보여야 한다
      const [dx, dy] = [guard.x - me.x, guard.y - me.y];
      const room = Math.sqrt(Math.max(0, (22 + i * 5) ** 2 - dy * dy));
      const side = Math.abs(dx) < 3 ? (i % 2 ? 1 : -1) : Math.sign(dx);
      const p = { ...guard, x: me.x + side * Math.max(Math.abs(dx), room) };
      things.push({
        y: p.y,
        draw: () => {
          if (chase.t < p.down) {
            g.save();
            g.translate(p.x, p.y);
            drawFallen(g, () => drawGuard(g, { look: 1, blink: true, hat: false }), t(), p.face);
            g.restore();
            return;
          }
          const eats = chase.t < p.munch;
          person(g, p, 0, () => {
            drawGuard(g, {
              look: p.face,
              step: eats ? 0 : Math.sin(step * 14 + i * 2),
              club: eats ? 0 : Math.sin(step * 14 + i) * 0.4,
            });
            if (eats) for (let k = 0; k < 3; k++) drawFruit(g, p.face * 9, -14 + k * 5, 2.6);
            else if (p.touch > 0) textAt(g, '!', 0, -38, 18, '#d43d3d');
            drawLantern(g, -p.face * 11, 2, 0.6);
          });
        },
      });
    }
    if (lord.out)
      things.push({
        y: lord.y,
        draw: () =>
          person(g, lord, 0, () => drawLord(g, { look: lord.face, step: Math.sin(step * 10) })),
      });
    if (barrel) {
      const at = barrel.done ? null : onRoute(barrel.s);
      if (at) things.push({ y: at.y, draw: () => drawBarrel(g, at.x, at.y, step * 12) });
    }
    if (panel) {
      const at = onRoute(panel.s);
      things.push({
        y: at.y - 6,
        draw: () => drawPanel(g, at.x, at.y, panel.done ? 1.4 : step * 16),
      });
    }
    things.sort((a, b) => a.y - b.y);
    for (const it of things) it.draw();
    for (const b of bits) {
      g.save();
      g.translate(b.x, b.y);
      g.rotate((kit.now() - b.born) / 90);
      if (b.hat) {
        g.translate(0, 20);
        drawFelt(g);
      } else for (let i = 0; i < 4; i++) drawFruit(g, 0, i * 5 - 8, 2.8);
      g.restore();
    }
    g.restore();
  }

  /** 산더미 같은 감 앞에 둘이 앉아 깎는다. 원님이 옆에서 하나씩 집어 먹는다 */
  function drawPeel(g: Ctx, stage: StageView) {
    drawSky(g, stage.width, stage.height);
    g.fillStyle = '#4b4d5f';
    g.fillRect(0, 380, stage.width, 260);
    for (let row = 0; row < 7; row++)
      for (let i = 0; i <= 8 - row; i++)
        drawFruit(g, 180 + (i - (8 - row) / 2) * 29, 448 - row * 23, 15);
    const cut = calm ? 0 : Math.sin(t() * 15) * 3;
    for (const [i, x] of [88, 262].entries()) {
      shadow(g, x, 540, 34);
      g.save();
      g.translate(x, 510);
      g.scale(2.3, 2.3);
      const dir = i === 0 ? 1 : -1;
      if (i === 0) drawFigure(g, HERO, { look: dir });
      else drawDol(g, { look: dir, got: 0 });
      // 앉은 무릎과 감, 늘어지는 껍질
      g.fillStyle = '#4a3b2a';
      g.beginPath();
      g.ellipse(dir * 3, 11, 13, 5, 0, 0, Math.PI * 2);
      g.fill();
      drawFruit(g, dir * 10, 1, 4.6);
      g.strokeStyle = '#f0a24a';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(dir * 12, 4);
      g.quadraticCurveTo(dir * 17, 9, dir * 11 + cut * 0.4, 16);
      g.stroke();
      g.strokeStyle = '#dfe6ee';
      g.beginPath();
      g.moveTo(dir * 5 + cut * 0.4, -3);
      g.lineTo(dir * 11 + cut * 0.4, 1);
      g.stroke();
      g.restore();
    }
    const bite = (since() / 1000) % 1.3;
    g.save();
    g.translate(180, 556);
    g.scale(2, 2);
    drawLord(g, { look: 0, glad: bite > 0.7 });
    if (bite < 0.75) drawFruit(g, 9 - bite * 10, 4 - Math.min(1, bite / 0.5) * 12, 4);
    g.restore();
  }

  function render(g: Ctx, stage: StageView) {
    if (mode === 'peel') drawPeel(g, stage);
    else {
      drawRun(g);
      const on = (p: Point, up: number) => ({
        x: (p.x - cam.x) * ZOOM,
        y: Math.max(70, (p.y - cam.y - up) * ZOOM),
      });
      const lordNear = Math.hypot(chase.lord.x - chase.me.x, chase.lord.y - chase.me.y) < 230;
      // 원님이 안 보이면 말은 화면 가에서 들린다
      voice.draw(g, stage, {
        dol: on(chase.dol, 32),
        lord: lordNear ? on(chase.lord, 32) : { x: 60, y: 120 },
      });
      controls.draw(g, {});
    }
    const dark = Math.max(
      mode === 'gone' ? since() / 350 : 0,
      1 - since() / LIGHT_MS,
      mode === 'peel' ? (since() - PEEL_MS + 300) / 300 : 0,
    );
    if (dark <= 0 || (mode === 'run' && since() > LIGHT_MS)) return;
    g.fillStyle = `rgba(13,15,22,${Math.min(1, dark).toFixed(3)})`;
    g.fillRect(0, 0, stage.width, stage.height);
  }

  return {
    update,
    render,
    inspect: () => {
      const ahead = onRoute(chase.mine + 14);
      return {
        part: 'alley',
        step: mode,
        tries,
        chase: {
          ...chase,
          trail: chase.trail.length,
          cell: cellAt(chase.me),
          /** 봇이 따라갈 곳 */
          ahead,
        },
      };
    },
  };
}
