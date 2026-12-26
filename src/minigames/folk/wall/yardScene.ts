/** 곶감 서리 ③④: 장독대와 둘만 아는 일(M9-91). 규칙은 jars */
import { cue } from '../../../audio/cue';
import { drawFigure, HERO, shadow, type Ctx } from '../../../gfx/figure';
import { textAt } from '../../duel/draw';
import type { InputFrame, StageView } from '../../engine/types';
import type { Kit, Part } from '../../first/kit';
import { createVoice } from './hands';
import {
  ENTER,
  GATE,
  JAR,
  JARS,
  looking,
  nearJar,
  startJars,
  stepJars,
  type JarEvent,
} from './jars';
import {
  DOL,
  drawDol,
  drawFelt,
  drawFruit,
  drawGuard,
  drawJar,
  drawNecklace,
  drawOurJar,
  drawSock,
  FINE_HAND,
} from './people';
import { drawSky, drawYard } from './place';

const LIGHT_MS = 400;
const GUARD_K = 1.5;

export function createYard(kit: Kit, strings: number, done: () => void): Part {
  const { calm, controls } = kit;
  const voice = createVoice(kit);
  const jars = startJars();
  const born = kit.now();
  let step = 0;
  let divedAt = -1e9;
  let seenAt = -1e9;
  let walkedAt = -1e9;
  let outAt: number | null = null;
  const dol = { x: ENTER.x - 24, y: ENTER.y + 6 };
  const t = () => kit.now() / 1000;

  function hear(e: JarEvent) {
    switch (e.type) {
      case 'in':
        cue('thud', 6);
        kit.shake(4);
        divedAt = kit.now();
        return;
      case 'arrive':
        cue('knock', -2);
        return;
      case 'turn':
        cue('tap', -7);
        return;
      case 'look':
        cue('block', 3);
        return;
      case 'seen':
        cue('crack', 3);
        seenAt = kit.now();
        kit.later(600, () => cue('no', -3));
        kit.later(JAR.scene * 1000 - 120, () => cue('block', -2));
        return;
      case 'kind':
      case 'again':
        return;
      case 'out':
        cue('good');
        outAt = kit.now();
    }
  }

  function update(dtMs: number, input: InputFrame) {
    const dt = dtMs / 1000;
    controls.mates = [];
    controls.roaming = false;
    controls.strides = controls.strip = controls.stickless = false;
    controls.only = jars.inJar === null ? ['eat'] : [];
    controls.roaming = jars.inJar !== null;
    controls.read(input, { bomb: false, pet: false }, kit.now());
    const k = controls.take();
    if (outAt !== null) {
      if (kit.now() - outAt > 450) done();
      return;
    }
    for (const e of stepJars(jars, k.moveX, k.moveY, k.eat || k.attackPressed, dt)) hear(e);
    if (jars.me.moving) {
      step += dt * 13;
      walkedAt = kit.now();
    }
    if (jars.inJar !== null) return;
    const d = Math.hypot(jars.me.x - dol.x, jars.me.y - dol.y);
    if (d > 30) {
      dol.x += ((jars.me.x - dol.x) / d) * Math.min(d - 30, 170 * dt);
      dol.y += ((jars.me.y - dol.y) / d) * Math.min(d - 30, 170 * dt);
    }
  }

  function drawGuards(g: Ctx, i: number) {
    const p = jars.guards[i]!;
    const at = JARS[p.jar]!;
    const left = i % 2 === 0 || at.x > 280;
    const x = at.x + (left ? -30 : 30);
    const y = at.y - 2;
    const dir = Math.sign(jars.me.x - x) || 1;
    shadow(g, x, y + 22, 17);
    g.save();
    g.translate(x, y);
    if (p.mode === 'open') g.rotate((left ? 1 : -1) * 0.42);
    // 돌아보기 전에 어깨가 먼저 들썩인다
    if (p.mode === 'turn') {
      const k = Math.min(1, p.t / JAR.shoulder);
      g.translate(0, -Math.sin(k * Math.PI) * 4);
      g.rotate(dir * 0.16 * Math.sin(k * Math.PI * 3));
    }
    g.scale(GUARD_K, GUARD_K);
    drawGuard(g, {
      look: p.mode === 'look' ? dir : left ? 1 : -1,
      back: p.mode !== 'look',
      club: 0.2,
    });
    if (p.mode !== 'look') drawFelt(g);
    g.restore();
    if (p.mode === 'turn') textAt(g, '!', x, y - 54, 22, '#f08c1a');
    if (p.mode !== 'look') return;
    // 눈길
    const a = Math.atan2(jars.me.y - y + 20, jars.me.x - x);
    const long = Math.hypot(jars.me.x - x, jars.me.y - y) + 26;
    g.fillStyle = 'rgba(255,214,110,0.2)';
    g.beginPath();
    g.moveTo(x, y - 20);
    g.lineTo(x + Math.cos(a - 0.17) * long, y - 20 + Math.sin(a - 0.17) * long);
    g.lineTo(x + Math.cos(a + 0.17) * long, y - 20 + Math.sin(a + 0.17) * long);
    g.fill();
  }

  /** 뚜껑이 열리고 눈이 마주친다 */
  function drawSeen(g: Ctx, ms: number, view: StageView) {
    const pale = Math.max(0, Math.min(1, (ms - 700) / 350));
    const shut = Math.max(0, (ms - (JAR.scene * 1000 - 260)) / 260);
    g.fillStyle = '#15100c';
    g.fillRect(0, 0, view.width, view.height);
    g.save();
    g.beginPath();
    g.ellipse(180, 270, 168, 190 * (1 - shut) + 1, 0, 0, Math.PI * 2);
    g.clip();
    drawSky(g, view.width, view.height, { x: 292, y: 146, r: 24 });
    const k = Math.min(1, ms / 160);
    g.translate(180, 330 + (1 - k) * 120);
    if (!calm && pale > 0 && pale < 1) g.translate(Math.sin(ms / 14) * 4, 0);
    g.scale(9.5, 9.5);
    drawGuard(g, { look: 0, club: -0.6 });
    // 큰 얼굴: 눈이 휘둥그레지고 하얘진다
    g.fillStyle = '#f7d9b9';
    g.fillRect(-6, -15.5, 12, 5.5);
    g.fillStyle = `rgba(238,244,255,${(pale * 0.75).toFixed(3)})`;
    g.beginPath();
    g.arc(0, -13, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    const wide = 1.5 + pale * 1.1;
    for (const x of [-3, 3]) {
      g.beginPath();
      g.arc(x, -13, wide, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#222';
    for (const x of [-3, 3]) {
      g.beginPath();
      g.arc(x + 0.2, -12.8, 1.1 - pale * 0.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#6b2f28';
    g.beginPath();
    g.ellipse(0, -8.2, 1 + pale * 0.6, 0.6 + pale * 1.3, 0, 0, Math.PI * 2);
    g.fill();
    if (pale > 0.4)
      for (const [x, y] of [
        [6.4, -17],
        [-7, -15],
      ] as const) {
        g.fillStyle = '#8fd0f5';
        g.beginPath();
        g.ellipse(x, y + ((ms / 260) % 2), 0.7, 1.1, 0, 0, Math.PI * 2);
        g.fill();
      }
    drawFelt(g);
    g.restore();
    // 항아리 속의 두 뒤통수
    for (const [x, hero] of [
      [104, true],
      [256, false],
    ] as const) {
      g.save();
      g.translate(x, 590);
      g.scale(4.4, 4.4);
      drawFigure(g, hero ? HERO : DOL, { back: true });
      g.restore();
    }
    const key = ms > 900 && ms < 1750 ? 'seen.1' : ms >= 1750 && shut === 0 ? 'seen.2' : null;
    if (key) voice.say('guard', key, 100);
    voice.draw(g, view, { guard: { x: 180, y: 116 } });
  }

  function render(g: Ctx, view: StageView) {
    const seen = kit.now() - seenAt;
    if (seen < JAR.scene * 1000) {
      drawSeen(g, seen, view);
      return;
    }
    drawYard(g);
    const { me, inJar } = jars;
    const things: { y: number; draw(): void }[] = [];
    for (const [i, p] of JARS.entries()) {
      if (i === inJar) continue;
      const guard = jars.guards.find((q) => q.jar === i && q.mode === 'open');
      things.push({
        y: p.y,
        draw: () => {
          shadow(g, p.x, p.y + 24, 24);
          g.save();
          g.translate(p.x, p.y);
          drawJar(g, guard ? 5 : 0, i % 3 === 0 ? '#4f3a34' : '#5a3f2e');
          g.restore();
          if (nearJar(jars) !== i) return;
          g.strokeStyle = 'rgba(255,240,190,0.9)';
          g.lineWidth = 3;
          g.beginPath();
          g.ellipse(p.x, p.y, 33, 37, 0, 0, Math.PI * 2);
          g.stroke();
        },
      });
    }
    for (const i of jars.guards.keys())
      things.push({ y: JARS[jars.guards[i]!.jar]!.y - 1, draw: () => drawGuards(g, i) });
    if (inJar === null) {
      const stride = me.moving ? Math.sin(step * 1.1) : 0;
      for (const [p, mine] of [
        [me, true],
        [dol, false],
      ] as const)
        things.push({
          y: p.y,
          draw: () => {
            shadow(g, p.x, p.y + 20, 15);
            g.save();
            g.translate(p.x, p.y);
            g.scale(1.5, 1.5);
            if (mine) drawFigure(g, HERO, { look: me.face, step: stride });
            else drawDol(g, { look: me.face, step: stride, got: strings, bounce: step });
            g.restore();
          },
        });
    } else
      things.push({
        y: me.y,
        draw: () => {
          g.save();
          g.translate(me.x, me.y);
          const pop = Math.min(1, (kit.now() - divedAt) / 260);
          g.scale(1 + Math.sin(pop * Math.PI) * 0.16, 1 - Math.sin(pop * Math.PI) * 0.12);
          const walking = me.moving || kit.now() - divedAt < 700;
          drawOurJar(g, {
            step: me.moving ? step : t() * 14,
            walking,
            peek: !walking && kit.now() - walkedAt > 120,
            t: t(),
          });
          g.restore();
        },
      });
    things.sort((a, b) => a.y - b.y);
    for (const it of things) it.draw();
    controls.draw(g, {
      ...(inJar === null && {
        eat: { on: nearJar(jars) !== null, title: kit.label('dive'), beat: kit.beat('dive') },
      }),
    });
    const dark = Math.max(
      1 - (kit.now() - born) / LIGHT_MS,
      outAt === null ? 0 : (kit.now() - outAt) / 450,
    );
    if (dark <= 0) return;
    g.fillStyle = `rgba(13,15,22,${Math.min(1, dark).toFixed(3)})`;
    g.fillRect(0, 0, view.width, view.height);
  }

  return {
    update,
    render,
    inspect: () => ({
      part: 'yard',
      step: jars.inJar === null ? 'find' : 'walk',
      jars: { ...jars, guards: jars.guards.map((p) => ({ ...p })), watched: looking(jars) >= 0 },
      gate: GATE,
    }),
  };
}

// ── 둘만 아는 일 ──────────────────────────────────────

const TEAR_MS = 1300;
const LID_MS = 700;
const CLIMB_MS = 1300;
const SOCK_MS = 1500;

/** 항아리 속. 캄캄하고 눈 넷. 뚜껑이 열리면 달이고, 돌쇠가 담을 넘는다 */
export function createLast(kit: Kit, strings: number, done: () => void): Part {
  const voice = createVoice(kit);
  const lines = ['last.1', 'last.2', 'last.3'];
  let at = -1;
  let beatAt = kit.now();
  let ended = false;
  const since = () => kit.now() - beatAt;
  kit.later(500, () => cue('crack', 6));
  const next = () => {
    at++;
    beatAt = kit.now();
    if (at === lines.length) {
      cue('block', -3);
      kit.later(LID_MS + 200, () => cue('dash', 2));
      kit.later(LID_MS + CLIMB_MS * 0.5, () => cue('knock', 3));
    }
  };

  function update(_: number, input: InputFrame) {
    kit.controls.read(input, { bomb: false, pet: false }, kit.now());
    kit.controls.take();
    if (at < 0) {
      if (since() > TEAR_MS) next();
    } else if (at < lines.length) {
      if ((since() > 350 && kit.pressed(input)) || since() > 4200) next();
    } else if (since() > LID_MS + CLIMB_MS + SOCK_MS && !ended) {
      ended = true;
      done();
    }
  }

  function drawEyes(g: Ctx) {
    const s = kit.now() / 1000;
    for (const [i, x] of [112, 146, 214, 248].entries()) {
      const mine = i < 2;
      if ((s + (mine ? 0 : 1.1)) % 2.7 < 0.13) continue;
      g.fillStyle = '#fff';
      g.beginPath();
      g.ellipse(x, 330, 11, 13, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#16130f';
      g.beginPath();
      // 서로를 본다. 둘만 아는 일이라고 할 때 돌쇠는 앞을 본다
      const look = at === 1 && !mine ? 0 : mine ? 3.5 : -3.5;
      g.arc(x + look, 331, 5.4, 0, Math.PI * 2);
      g.fill();
    }
    if (at >= 0) return;
    // 곶감 하나를 둘로 찢는다. 빈손으로 왔으면 소매에서 나온 것이다
    const k = Math.max(0, Math.min(1, (since() - 450) / 250));
    g.globalAlpha = Math.min(1, since() / 250);
    for (const s2 of [-1, 1]) {
      g.save();
      g.translate(180 + s2 * (5 + k * 26), 402);
      g.rotate(s2 * k * 0.4);
      g.beginPath();
      g.rect(s2 < 0 ? -20 : 0, -20, 20, 40);
      g.clip();
      drawFruit(g, 0, 0, 14);
      g.restore();
      g.fillStyle = s2 > 0 ? FINE_HAND : '#f7d9b9';
      g.beginPath();
      g.arc(180 + s2 * (26 + k * 26), 408, 9, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawMoon(g: Ctx, view: StageView) {
    const ms = since();
    const open = Math.min(1, ms / LID_MS);
    g.save();
    g.beginPath();
    g.arc(180, 300, 170 * open + 0.1, 0, Math.PI * 2);
    g.clip();
    drawSky(g, view.width, view.height, { x: 222, y: 236, r: 46 });
    const climb = Math.max(0, Math.min(1, (ms - LID_MS) / CLIMB_MS));
    // 담 위로 올라가는 뒷모습. 마지막에 발 하나가 남는다
    g.fillStyle = '#aaa79f';
    g.fillRect(0, 372, 360, 120);
    g.fillStyle = '#3c4257';
    g.fillRect(0, 360, 360, 14);
    for (let i = 0; i < 15; i++) {
      g.beginPath();
      g.arc(12 + i * 24, 374, 11, 0, Math.PI * 2);
      g.fill();
    }
    const legs = 1 - climb;
    g.save();
    g.beginPath();
    // 담 너머로 넘어간 몸은 안 보인다
    g.rect(0, 0, 360, climb >= 1 ? 362 : 640);
    g.clip();
    g.translate(150, 420 - climb * 74);
    g.rotate(climb * 1.15);
    g.scale(3, 3);
    if (climb < 1) {
      drawFigure(g, DOL, { back: true, step: Math.sin(ms / 70) });
      drawNecklace(g, Math.min(strings, 4), 0);
      drawSock(g, -4, 14, 1);
      drawSock(g, 4, 14, 1);
    }
    g.restore();
    if (legs <= 0) {
      // 담 너머로 막 넘어가는 발: 바짓단과 비단 버선
      g.save();
      g.beginPath();
      g.rect(0, 0, 360, 364);
      g.clip();
      g.translate(186, 366);
      g.rotate(-0.42);
      g.fillStyle = '#5d4c36';
      g.beginPath();
      g.moveTo(-19, 40);
      g.lineTo(-17, -34);
      g.lineTo(17, -34);
      g.lineTo(19, 40);
      g.fill();
      g.fillStyle = '#4c3d2a';
      g.fillRect(-18, -38, 36, 7);
      g.fillStyle = '#f4eef8';
      g.beginPath();
      g.moveTo(-12, -37);
      g.lineTo(-13, -66);
      g.quadraticCurveTo(-13, -84, 4, -84);
      g.quadraticCurveTo(26, -82, 46, -92);
      g.quadraticCurveTo(50, -62, 20, -56);
      g.quadraticCurveTo(13, -52, 12, -37);
      g.fill();
      g.strokeStyle = '#d9cde4';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-6, -40);
      g.quadraticCurveTo(-2, -66, 34, -76);
      g.stroke();
      g.fillStyle = '#8d4fa8';
      g.beginPath();
      g.arc(45, -88, 7, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  function render(g: Ctx, view: StageView) {
    g.fillStyle = '#0b0906';
    g.fillRect(0, 0, view.width, view.height);
    if (at >= lines.length) return drawMoon(g, view);
    drawEyes(g);
    if (at < 0) return;
    voice.say('dol', lines[at]!, 200);
    voice.draw(g, view, { dol: { x: 231, y: 300 } });
    if (since() > 900) textAt(g, kit.label('next'), 180, 590, 14, '#cbb68b', false);
  }
  return { update, render, inspect: () => ({ part: 'last', step: at }) };
}
