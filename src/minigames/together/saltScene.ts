/**
 * 달래와 소금 붓기(M9-76b): 아무리 부어도 "싱겁네". 한 꼬집이 가마니가 되고, 솥 위에 소금산이 선다.
 * 규칙은 salt.ts, 그림은 saltArt.ts. 지시서는 docs/design/jobs/salt.md
 */
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble } from '../../world/art';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { ease, words } from '../fair/frame';
import { createFx } from '../horde/fx';
import { drawDallae } from './art';
import { drawGauge, drawKitchen, drawPot, drawSteam, POT } from './fireArt';
import {
  colX,
  peak,
  progress,
  pulled,
  SALT,
  spout,
  startSalt,
  stepSalt,
  VESSELS,
  type SaltEvent,
} from './salt';
import {
  drawApron,
  drawCrates,
  drawFloor,
  drawGreens,
  drawGuest,
  drawHeap,
  drawLine,
  drawStove,
  drawStream,
  drawVessel,
  guestShadow,
  LIP,
  POT_Y,
} from './saltArt';

export type SaltPlan = Record<string, never>;
export interface SaltResult {
  ms: number;
  /** 흘린 소금(되) */
  lost: number;
  won: boolean;
}
const PUP = BUILD.pup.k * 1.35;
const HER: Point = { x: -138, y: 10 };
const GUESTS = [
  { look: { shirt: '#6f8f5a', hat: 'straw' }, x: 122, y: 26 },
  { look: { shirt: '#8a6fb0', hat: 'gat' }, x: 156, y: 14 },
] as const;
/** 마지막 말. who: 누가 하나, ms: 머무는 시간 */
const LINES = [
  { who: 'her', ms: 2000 },
  { who: 'her', ms: 2600 },
  { who: 'guest', ms: 2200 },
  { who: 'her', ms: 2400 },
  { who: 'her', ms: 2300 },
  { who: 'her', ms: 3000 },
] as const;
/** 앞치마가 걸리는 줄 */
const APRON = 4;
const WIDE_STREAM = [5, 12, 18, 24] as const;

export function createSaltScene(_: SaltPlan, ctx: SceneContext<SaltResult>): Scene<SaltResult> {
  const L = words(ctx.labels);
  const calm = isCalm();
  const fx = createFx();
  const s = startSalt();
  let view: StageView = { width: 360, height: 640 };
  let now = 0;
  let down = false;
  let hold = false;
  let want = 0;
  let mouse = false;
  let tilt = 0;
  let steam = 0.5;
  let soundAt = 0;
  let shake = { at: -1e9, k: 0 };
  let say: { text: string; until: number; who: 'her' | 0 | 1 } | null = null;
  let salty: { who: number; at: number } | null = null;
  let dropped: { dir: 1 | -1; at: number; x: number; y: number } | null = null;
  let lickAt = -1e9;
  let lickLost = 0;
  /** 바닥에 쌓인 소금. 왼쪽과 오른쪽 */
  const floor = [0, 0];
  let line = -1;
  let lineAt = 0;
  let done = false;
  const toss: { at: number; n: number }[] = [];

  const result = (): SaltResult => ({
    ms: Math.round(s.t),
    lost: Math.ceil(Math.floor(s.lost) / 1000),
    won: s.phase === 'end',
  });
  const speak = (key: string, ms = 2200, who: 'her' | 0 | 1 = 'her') =>
    (say = { text: L(`say.${key}`), until: now + ms, who });
  const jolt = (k: number) => (shake = { at: now, k });
  const lip = (): number => LIP[s.stage]!;
  const surface = (x: number): number => {
    const i = Math.floor(((x + SALT.rim) / (SALT.rim * 2)) * SALT.cols);
    return i < 0 || i >= SALT.cols ? 8 : POT_Y + 4 - s.heap[i]!;
  };

  const frame = () => {
    const tall = view.height > view.width;
    const z = Math.min(view.width / 348, (view.height - 58) / (tall ? 400 : 384), 1.7);
    const spare = view.height - 58 - 384 * z;
    return { z, x: view.width / 2, y: 58 + 344 * z + Math.max(0, spare) * 0.42 };
  };
  const seen = (p: Point): Point => {
    const f = frame();
    return { x: f.x + p.x * f.z, y: f.y + p.y * f.z };
  };

  function hear(e: SaltEvent) {
    switch (e.type) {
      case 'green':
        toss.push({ at: now, n: e.n });
        fx.ring('throw', e.n * 2);
        break;
      case 'vessel':
        speak(`vessel.${e.stage}`, 2400);
        fx.ring(e.stage > 1 ? 'thud' : 'pick', -e.stage);
        if (e.stage > 1) jolt(3 + e.stage * 2);
        break;
      case 'warn':
        speak(`stop.${s.tugs}`, 1500, e.dir > 0 ? 0 : 1);
        fx.ring('dash', 4);
        break;
      case 'grab':
        fx.ring('grab');
        jolt(7);
        fx.word(seen({ x: e.dir * 60, y: lip() - 20 }), L('grab'), 28, '#ffc9c9', 0);
        break;
      case 'drop':
        dropped = { dir: e.dir, at: now, x: spout(s) + e.dir * 40, y: lip() + 24 };
        fx.ring('dash', -4);
        break;
      case 'full':
        fx.ring('good', e.stage * 2);
        say = null;
        break;
      case 'taste':
        fx.ring('reel');
        break;
      case 'verdict':
        speak('bland', 2900);
        fx.ring('tap', -6);
        break;
      case 'guest': {
        const who = e.stage === 1 ? 1 : 0;
        say = { text: L(`guest.${e.stage}`), until: now + 1600, who };
        if (e.stage > 0) salty = { who, at: now };
        fx.ring(e.stage === 2 ? 'hurt' : 'eat', e.stage);
        if (e.stage === 2) {
          jolt(6);
          const p = GUESTS[who];
          fx.burst(seen({ x: p.x, y: p.y - 34 }), '#ff8787', 16, 220, 5);
        }
        break;
      }
      case 'summit':
        fx.ring('great', 4);
        jolt(12);
        fx.burst(seen({ x: 0, y: POT_Y - SALT.line }), '#ffffff', 26, 280, 6);
        speak('shake', 1e9);
        break;
      case 'grain':
        fx.ring('ice4', 6);
        fx.burst(seen({ x: 0, y: POT_Y - peak(s) }), '#ffffff', 14, 170, 5, true);
        break;
      case 'end':
        line = 0;
        lineAt = now;
        say = null;
    }
  }
  function update(dt: number, input: InputFrame, at: number) {
    if (done) return;
    now = at;
    fx.tick(now);
    const f = frame();
    const pressed = input.isDown && !down;
    down = input.isDown;
    hold = input.isDown;
    // 마우스는 가리킨 곳으로, 손가락은 아무 데서나 민 만큼
    if (input.moveDx !== 0 && input.dragDx === 0) mouse = true;
    if (mouse && input.moveDx !== 0) want = (input.x - f.x) / f.z;
    else if (!mouse) want += input.moveDx / f.z;
    want += (input.axis * 190 * dt) / 1000;
    want = Math.max(-SALT.reach, Math.min(SALT.reach, want));
    if (now > 300 && s.phase === 'greens' && !say) speak('start', 1e9);
    const before = s.lost;
    for (const e of stepSalt(s, { hold, pressed, x: want }, dt)) hear(e);
    floor[spout(s) < 0 ? 0 : 1]! += s.lost - before;
    while (toss[0] && now - toss[0].at > 360) {
      const { n } = toss.shift()!;
      fx.ring('splash', n);
      fx.burst(seen({ x: -90 + n * 44, y: POT_Y }), '#d8f5a2', 9, 170, 5);
    }
    tilt += ((s.pouring || s.phase === 'last' ? 1 : 0) - tilt) * Math.min(1, dt / 90);
    const cover = Math.min(1, peak(s) / 30);
    steam += (0.75 * (1 - cover) - steam) * Math.min(1, dt / 500);
    if (s.pouring) pourFx();
    if (s.phase === 'taste') {
      const age = s.t - s.tasteAt;
      if (age >= 900 && age - dt < 900) fx.ring('bite', -2);
    }
    if (dropped && now - dropped.at > 420 && now - dropped.at - dt <= 420) {
      fx.ring('thud');
      jolt(5);
      fx.cloud(seen({ x: dropped.x, y: 16 }), 26);
    }
    if (line >= 0) ending(pressed);
  }
  function pourFx() {
    const x = spout(s);
    const y = surface(x);
    if (s.stage === 3 && !calm) shake = { at: now, k: 1.6 };
    if (now > soundAt) {
      soundAt = now + 110 - s.stage * 14;
      fx.ring('tap', 8 - s.stage * 3 + ((now / 50) % 3));
      fx.burst(seen({ x, y }), '#ffffff', 2 + s.stage * 2, 80 + s.stage * 25, 3);
    }
    if (s.lost - lickLost > 420 && now - lickAt > 2600) {
      lickLost = s.lost;
      lickAt = now;
      fx.ring('nibble', 5);
      fx.word(seen({ x: 84, y: 2 }), L('pup'), 20, '#ffffff', 0);
    }
  }
  function ending(skip: boolean) {
    const age = now - lineAt;
    if (age <= LINES[line]!.ms && !(skip && age > 450)) return;
    if (line === LINES.length - 1) {
      done = true;
      ctx.finish(result());
      return;
    }
    line++;
    lineAt = now;
    if (line === 1) fx.ring('bell');
    else if (line === 2) {
      fx.ring('crack');
      for (const p of GUESTS) fx.cloud(seen({ x: p.x, y: p.y - 20 }), 26);
    } else if (line === APRON) fx.ring('knock', 3);
    else fx.ring('tap', line);
    if (line === LINES.length - 1) fx.ring('won');
  }

  // ── 그리기 ──────────────────────────────────────
  function render(g: Ctx, v: StageView) {
    view = v;
    const f = frame();
    const q = calm ? 0 : shake.k * Math.max(0, 1 - Math.max(0, now - shake.at) / 300);
    g.fillStyle = '#2b1d14';
    g.fillRect(0, 0, v.width, v.height);
    g.save();
    g.translate(Math.sin(now * 0.9) * q, Math.cos(now * 1.1) * q);
    g.save();
    g.translate(f.x, f.y);
    g.scale(f.z, f.z);
    inside(g, f.x / f.z + 20, f.y / f.z + 20, (v.height - f.y) / f.z + 20);
    g.restore();
    fx.over(g);
    g.restore();
    hud(g);
    bubble(g);
  }
  function inside(g: Ctx, half: number, up: number, low: number) {
    drawKitchen(g, half, up, low, 0.45);
    drawApron(
      g,
      line < APRON ? 0 : line > APRON ? 1 : ease(Math.min(1, (now - lineAt) / 400)),
      now,
    );
    const shown = s.phase === 'pour' || s.phase === 'last';
    const at = { x: shown ? spout(s) : s.x * 0.4, y: lip() };
    // 쏟아지는 소금에 얼굴이 가리지 않게 한 걸음 옆에
    const me = { x: at.x + (shown && s.stage > 0 ? 26 : 0), y: at.y };
    drawCrates(g, me.x, me.y + 62);
    hero(g, me, shown);
    drawStove(g, now);
    g.save();
    g.translate(0, POT_Y - POT.y);
    drawPot(g, { meat: 0, boil: 0.7 * (1 - Math.min(1, peak(s) / 20)), lid: null, now, calm });
    drawSteam(g, steam, now);
    g.restore();
    drawGreens(g, s.greens - toss.length, now);
    drawHeap(g, s.heap);
    if (s.stage === 3 && s.phase === 'pour') drawLine(g, progress(s) > 0.8);
    if (s.pouring) drawStream(g, at.x, at.y, surface(at.x), WIDE_STREAM[s.stage]!, now);
    if (shown) {
      g.save();
      g.translate(at.x, at.y);
      drawVessel(g, s.stage, tilt);
      g.restore();
    }
    if (s.grainAt >= 0 && s.phase === 'last') {
      const k = (s.t - s.grainAt) / SALT.fall;
      const y = at.y + (POT_Y - peak(s) - at.y) * k * k;
      for (const r of [9, 4])
        disc(g, at.x * (1 - k), y, r, r > 5 ? 'rgba(255,255,255,0.4)' : '#fff');
    }
    for (const m of toss) {
      const k = (now - m.at) / 360;
      g.font = '28px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🌿', (-90 + m.n * 44) * k, -150 + (POT_Y + 150) * k - Math.sin(k * Math.PI) * 50);
    }
    if (s.stage < 3 && s.phase === 'pour') drawGauge(g, progress(s), true);
    drawFloor(g, floor);
    dallae(g);
    for (const i of [1, 0] as const) guest(g, i, at);
    dog(g);
  }
  function hero(g: Ctx, at: Point, shown: boolean) {
    g.save();
    g.translate(at.x, at.y + 42);
    g.scale(1.35, 1.35);
    // 그릇을 받쳐 든 두 팔
    if (shown) {
      g.strokeStyle = HERO.shirt;
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      for (const k of [-1, 1]) {
        g.moveTo(k * 8, -2);
        g.lineTo(s.stage === 0 ? k * 4 : k * 9 - 16, -32);
      }
      g.stroke();
    }
    drawFigure(g, HERO, { look: 0, blink: now % 3100 < 120 });
    g.restore();
  }
  function dallae(g: Ctx) {
    const age = s.phase === 'taste' ? s.t - s.tasteAt : line === 0 ? now - lineAt : -1;
    const near = age < 0 ? 0 : Math.min(1, age / 260) * Math.min(1, Math.max(0, 3.2 - age / 400));
    g.save();
    g.translate(HER.x + near * 16, HER.y);
    drawDallae(g, now, {
      face: 1,
      moving: near > 0 && near < 1,
      ready: false,
      hit: age >= 0 ? Math.min(1, age / 700) : 1,
    });
    g.restore();
  }
  function guest(g: Ctx, i: 0 | 1, at: Point) {
    const home = GUESTS[i];
    const statue = line >= 2;
    const hot = salty?.who === i && (now - salty.at < 2600 || s.stage === 3);
    let p: Point = { x: home.x, y: home.y };
    let face = -1;
    let step = 0;
    let turn = 0;
    const dir = i === 0 ? 1 : -1;
    if (s.tug?.dir === dir) {
      const age = s.t - s.tug.at;
      const from = dir > 0 ? home.x : -96;
      const on = { x: at.x + dir * 40, y: at.y + 24 };
      face = -dir;
      if (age < SALT.warn) {
        const k = age / SALT.warn;
        const run = Math.min(1, k / 0.6);
        const jump = Math.max(0, (k - 0.6) / 0.4);
        p = { x: home.x + (from - home.x) * run, y: home.y };
        step = jump > 0 ? 0 : Math.sin(now / 50);
        p.x += (on.x - p.x) * jump;
        p.y += (on.y - p.y) * ease(jump);
      } else {
        p = on;
        step = Math.sin(now / 55);
        turn = dir * (-0.35 + Math.sin(now / 110) * 0.14);
      }
    } else if (dropped?.dir === dir && now - dropped.at < 1300) {
      const age = now - dropped.at;
      const k = Math.min(1, age / 420);
      const back = Math.max(0, (age - 620) / 680);
      p = { x: dropped.x + dir * 20 * k, y: dropped.y + (home.y - dropped.y) * k * k };
      p.x += (home.x - p.x) * back;
      turn = back > 0 ? 0 : dir * k * 1.5;
      step = back > 0 ? Math.sin(now / 50) : 0;
    } else if (hot && !statue && !calm) p.y -= Math.abs(Math.sin(now / 90)) * 5;
    g.save();
    g.translate(p.x, p.y);
    if (p.y > 0) guestShadow(g);
    g.translate(0, -18);
    g.rotate(turn);
    drawGuest(g, home.look, { face, step, salty: !!hot, statue, now });
    g.restore();
  }
  function dog(g: Ctx) {
    const lick = now - lickAt < 1500;
    drawPup(g, 'pup', 88, 34, now, {
      face: lick && Math.sin(now / 70) > 0 ? 1 : -1,
      sit: !lick,
      moving: lick,
      k: PUP,
    });
  }
  function bubble(g: Ctx) {
    const area = { x: 0, y: 54, w: view.width, h: view.height - 60 };
    const over = (p: Point, text: string) => {
      const q = seen(p);
      drawBubble(g, text, q.x, q.y, area);
    };
    const her = { x: HER.x, y: HER.y - 66 };
    if (line >= 0) {
      const who = LINES[line]!.who;
      over(who === 'her' ? her : { x: GUESTS[0].x, y: -28 }, L(`close.${line}`));
      return;
    }
    const age = s.t - s.tasteAt;
    if (s.phase === 'taste' && age > 750 && age < SALT.verdict) return over(her, '…');
    if (!say || now > say.until) return;
    if (say.who === 'her') return over(her, say.text);
    const p = GUESTS[say.who];
    over({ x: p.x, y: p.y - 54 }, say.text);
  }
  function hud(g: Ctx) {
    if (line >= 0) return;
    const pull = pulled(s);
    const [key, color] =
      s.phase === 'greens'
        ? (['greens', '#d8f5a2'] as const)
        : s.phase === 'taste'
          ? (['taste', '#ffe066'] as const)
          : s.phase === 'last'
            ? (['last', '#ffe066'] as const)
            : s.tug
              ? ([s.tug.dir > 0 ? 'left' : 'right', '#ffc9c9'] as const)
              : Math.abs(spout(s)) > SALT.rim
                ? (['out', '#ff8787'] as const)
                : ([`do.${s.stage}`, '#ffffff'] as const);
    const mid = view.width / 2;
    g.fillStyle = 'rgba(43,29,20,0.88)';
    g.beginPath();
    g.roundRect(mid - 158, 8, 316, 42, 16);
    g.fill();
    textAt(
      g,
      L(key, { n: s.greens, of: SALT.greens, k: Math.round(progress(s) * 100) }),
      mid,
      30,
      18,
      color,
      false,
    );
    if (pull === 0 && !s.tug) return;
    // 버틸 쪽을 가리키는 화살표
    const dir = s.tug!.dir;
    const p = seen({ x: spout(s) - dir * 62, y: lip() - 20 });
    const sway = calm ? 0 : Math.sin(now / 90) * 6;
    textAt(g, dir > 0 ? '◀' : '▶', p.x - dir * sway, p.y, 40, '#ffe066');
  }

  return {
    update,
    render,
    currentResult: result,
    inspect: () => ({
      ...result(),
      phase: line >= 0 ? 'told' : s.phase,
      stage: s.stage,
      greens: s.greens,
      x: s.x,
      spout: spout(s),
      poured: s.poured,
      peak: peak(s),
      tug: s.tug?.dir ?? 0,
      pull: pulled(s),
      line,
      vessel: VESSELS[s.stage]!.id,
      edge: colX(0),
    }),
  };
}
export const saltMinigame = defineMinigame<SaltPlan, SaltResult>('salt', createSaltScene);
