/** 첫 5분의 마을(M9-72): 진짜 물빛나루 그림 위에 막아서는 것들과 놀라는 사람들을 얹는다 */
import type { RegionMap } from '../../data';
import type { Look } from '../../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../../gfx/figure';
import { BUILD, drawPup } from '../../gfx/pupArt';
import { drawBubble, drawGround, drawPlace, drawProp, drawWaves, type Rect } from '../../world/art';
import type { Point } from '../../world/walk';
import { disc, textAt } from '../duel/draw';
import type { StageView } from '../engine/types';
import { BUNDLE, HIDE, NET, PLANK, plankY, PUDDLE, type Chase, type ChaseEvent } from './chase';

const SEASON = 'season.spring';
/** 발은 걷는 자리보다 이만큼 아래에 있다 */
const FEET = 13;
const FLAT = new Set(['spot', 'farm', 'lot', 'ring', 'trail', 'gate']);
const SMOKY = ['place.home', 'place.tools', 'place.bank'];
const WALK_PACE = 80;
/** 마을의 주인공이라 조금 크게 그린다 */
const DOG_K = BUILD.pup.k * 1.35;
const TALK_MS = 1700;
const TOFU = { x: 690, y: 722 };

interface Folk extends Point {
  look: Look;
  face: number;
  step: number;
}
interface Walker extends Folk {
  path: readonly (readonly [number, number])[];
  to: number;
}
interface Bit {
  kind: 'gull' | 'drop' | 'tofu' | 'word' | 'star';
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  ms: number;
  text?: string;
  size?: number;
}
interface Item {
  y: number;
  draw(): void;
}

/** 보자기로 싼 짐. (x, y)는 바닥 한가운데 */
export function drawBundle(g: Ctx, x: number, y: number, k = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#8f5f7a';
  g.beginPath();
  g.ellipse(0, -7, 10, 8, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#6f4560';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(-8, -10);
  g.quadraticCurveTo(0, -4, 8, -10);
  g.stroke();
  g.fillStyle = '#a9738f';
  g.beginPath();
  g.ellipse(-4, -16, 5, 2.6, 0.5, 0, Math.PI * 2);
  g.ellipse(4, -16, 5, 2.6, -0.5, 0, Math.PI * 2);
  g.fill();
  disc(g, 0, -14.5, 2.4, '#6f4560');
  g.restore();
}

/** 6px 눈의 그물이 두 점 사이에 늘어진다 */
function drawMesh(g: Ctx, a: Point, b: Point, tall: number) {
  g.strokeStyle = '#8d8a7c';
  g.lineWidth = 1;
  const n = Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  const at = (i: number, j: number): [number, number] => {
    const k = i / n;
    const sag = Math.sin(k * Math.PI) * 5;
    return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - tall + sag + j * (tall - 4)];
  };
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    for (const lean of [-4, 4]) {
      if (i + lean < 0 || i + lean > n) continue;
      g.moveTo(...at(i, 0));
      g.lineTo(...at(i + lean, 1));
    }
  }
  g.stroke();
  g.lineWidth = 2.4;
  g.strokeStyle = '#6d6a5e';
  g.beginPath();
  for (const j of [0, 1])
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i, j);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  g.stroke();
}

export function createTown(region: RegionMap, words: (key: string) => string, calm: boolean) {
  const { width: W, height: H } = region;
  const whole: Rect = { x: 0, y: 0, w: W, h: H };
  let ground: HTMLCanvasElement | null = null;
  const walkers: Walker[] = region.walkers.slice(0, 3).map((w) => ({
    look: w.look,
    path: w.path,
    x: w.path[0]![0],
    y: w.path[0]![1],
    to: 1,
    face: 1,
    step: 0,
  }));
  const seller: Folk = { ...TOFU, look: { shirt: '#c9b07a', hat: 'scarf' }, face: -1, step: 0 };
  const washer: Folk = {
    x: 560,
    y: 604,
    look: { shirt: '#6f9a8a', hat: 'scarf' },
    face: 1,
    step: 0,
  };
  const porters: Folk[] = [-1, 1].map((s) => ({
    x: PLANK.x,
    y: PLANK.y + s * (PLANK.half - 4),
    look: { shirt: s < 0 ? '#b5702f' : '#7a6a4a', hat: 'scarf' },
    face: -1,
    step: 0,
  }));
  let bits: Bit[] = [];
  let talk: { who: Point; text: string; until: number } | null = null;
  let spilt = false;
  let lifted = -1e9;

  const say = (who: Point, key: string, now: number) => {
    talk = { who, text: words(key), until: now + TALK_MS };
  };
  const word = (key: string, x: number, y: number, size: number, now: number) =>
    bits.push({ kind: 'word', x, y, vx: 0, vy: -22, at: now, ms: 800, text: words(key), size });

  /** 일어난 일의 그림. 소리와 흔들림은 부르는 쪽에서 */
  function react(e: ChaseEvent, now: number) {
    const { x, y } = e;
    switch (e.type) {
      case 'bark':
        word('bark', x, y - 24, 16, now);
        return;
      case 'gulls':
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.42;
          bits.push({
            kind: 'gull',
            x: x + (i - 2) * 16 + 20,
            y: y + 10 - (i % 2) * 8,
            vx: Math.cos(a) * 150,
            vy: Math.sin(a) * 170,
            at: now + i * 40,
            ms: 1700,
          });
        }
        return;
      case 'almost':
        word('almost', x, y - 38, 20, now);
        return;
      case 'bonk':
        for (let i = 0; i < 3; i++)
          bits.push({ kind: 'star', x: i, y: 0, vx: 0, vy: 0, at: now, ms: 620 });
        word('bonk', x - 6, y - 36, 16, now);
        return;
      case 'lift':
        lifted = now;
        say(porters[0]!, 'lift', now);
        return;
      case 'tofu':
        spilt = true;
        for (let i = 0; i < 6; i++) {
          const a = -Math.PI * 0.12 - (i / 5) * Math.PI * 0.76;
          bits.push({
            kind: 'tofu',
            x: TOFU.x - 4,
            y: TOFU.y + 14,
            vx: Math.cos(a) * (46 + (i % 3) * 14),
            vy: 0,
            at: now,
            ms: Infinity,
            size: i,
          });
        }
        say(seller, 'tofu', now);
        return;
      case 'splash':
      case 'wade': {
        const n = e.type === 'splash' ? 18 : 6;
        for (let i = 0; i < n; i++) {
          const a = -Math.PI * (0.06 + (0.88 * i) / (n - 1));
          const v = (n > 6 ? 150 : 70) * (0.65 + ((i * 7) % 5) * 0.14);
          bits.push({
            kind: 'drop',
            x,
            y: y + FEET,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            at: now,
            ms: 560,
          });
        }
        if (e.type === 'splash') say(washer, 'splash', now);
      }
    }
  }

  function step(dtMs: number, dog: Point, now: number) {
    bits = bits.filter((b) => now - b.at < b.ms);
    for (const w of walkers) {
      const near = Math.hypot(dog.x - w.x, dog.y - w.y) < 130;
      if (near) {
        // 강아지가 지나가면 서서 돌아본다
        w.step = 0;
        w.face = Math.sign(dog.x - w.x) || w.face;
        continue;
      }
      const [tx, ty] = w.path[w.to]!;
      const d = Math.hypot(tx - w.x, ty - w.y);
      const go = (WALK_PACE * dtMs) / 1000;
      if (d <= go) {
        w.to = (w.to + 1) % w.path.length;
        continue;
      }
      w.x += ((tx - w.x) / d) * go;
      w.y += ((ty - w.y) / d) * go;
      if (Math.abs(tx - w.x) > 4) w.face = Math.sign(tx - w.x);
      w.step = Math.sin(now / 90);
    }
    for (const f of [seller, washer, ...porters])
      if (Math.hypot(dog.x - f.x, dog.y - f.y) < 190) f.face = Math.sign(dog.x - f.x) || f.face;
  }

  function groundCanvas(): HTMLCanvasElement {
    if (ground) return ground;
    ground = document.createElement('canvas');
    ground.width = W;
    ground.height = H;
    drawGround(ground.getContext('2d')!, region, SEASON, whole);
    return ground;
  }

  function person(g: Ctx, f: Folk, lift = 0) {
    shadow(g, f.x, f.y + FEET, 11);
    g.save();
    g.translate(f.x, f.y - lift);
    drawFigure(g, f.look, { look: f.face, step: f.step });
    g.restore();
  }

  function smoke(g: Ctx, now: number) {
    for (const id of SMOKY) {
      const a = region.places.find((p) => p.id === id)?.art;
      if (!a) continue;
      const x = a.x + a.w * 0.76;
      const y = a.y + 2;
      g.fillStyle = '#8b6f5a';
      g.fillRect(x - 5, y - 12, 10, 18);
      g.fillStyle = '#6f5646';
      g.fillRect(x - 6.5, y - 14, 13, 4);
      for (let i = 0; i < 7; i++) {
        const k = calm ? (i + 0.5) / 7 : (now / 2333 + i / 7) % 1;
        g.globalAlpha = 0.62 * (1 - k);
        disc(g, x + Math.sin(k * 5 + i) * 5 + k * 16, y - 18 - k * 54, 4.5 + k * 9, '#fff');
      }
      g.globalAlpha = 1;
    }
    // 달래 주막에도 굴뚝은 있다. 연기만 없다
    const inn = region.places.find((p) => p.id === 'place.inn')?.art;
    if (!inn) return;
    g.fillStyle = '#8b6f5a';
    g.fillRect(inn.x + inn.w * 0.76 - 5, inn.y - 10, 10, 18);
    g.fillStyle = '#6f5646';
    g.fillRect(inn.x + inn.w * 0.76 - 6.5, inn.y - 12, 13, 4);
  }

  function puddle(g: Ctx, now: number) {
    const { x, y: at, w, h } = PUDDLE;
    const y = at + FEET;
    g.fillStyle = 'rgba(127,180,207,0.8)';
    for (const [dx, dy, kx, ky] of [
      [0, 0, 0.5, 0.42],
      [-w * 0.2, 3, 0.3, 0.42],
      [w * 0.2, -3, 0.31, 0.42],
    ] as const) {
      g.beginPath();
      g.ellipse(x + dx, y + dy, w * kx, h * ky, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (const [dx, dy, len] of [
      [-20, -4, 24],
      [14, 4, 18],
    ] as const) {
      const s = calm ? 0 : Math.sin(now / 500 + dx) * 3;
      g.beginPath();
      g.moveTo(x + dx + s, y + dy);
      g.lineTo(x + dx + len + s, y + dy);
      g.stroke();
    }
  }

  function net(g: Ctx, c: Chase): Item[] {
    const a = { x: NET.a.x, y: NET.a.y + FEET };
    const b = { x: NET.b.x, y: NET.b.y + FEET };
    const pole = (p: Point) => ({
      y: p.y,
      draw() {
        shadow(g, p.x, p.y, 7);
        g.fillStyle = '#7d5a30';
        g.fillRect(p.x - 2.5, p.y - 46, 5, 46);
      },
    });
    if (c.net === 'down') return [pole(a), pole(b)];
    return [
      pole(a),
      pole(b),
      {
        y: (a.y + b.y) / 2,
        draw() {
          drawMesh(g, a, b, 40);
          // 강아지만 한 구멍
          const k = 0.76;
          g.fillStyle = '#e9d8a6';
          g.strokeStyle = '#6d6a5e';
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - 11, 11, 11, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        },
      },
    ];
  }

  function plank(g: Ctx, c: Chase, now: number): Item[] {
    const y = plankY(c);
    const [far, near] = porters as [Folk, Folk];
    far.y = y - PLANK.half + 4;
    near.y = y + PLANK.half - 4;
    const up = c.plank === 'high' ? 22 * Math.min(1, (now - lifted) / 250) : 0;
    const top = y + FEET - 22 - up;
    return [
      { y: far.y + FEET, draw: () => person(g, far) },
      { y: near.y + FEET, draw: () => person(g, near) },
      {
        // 어깨에 멘 널빤지는 앞사람의 머리 뒤, 밑을 지나는 사람의 위
        y: near.y + FEET - 1,
        draw() {
          g.fillStyle = 'rgba(60,50,20,0.2)';
          g.fillRect(PLANK.x - 9, y - PLANK.half + FEET, 18, PLANK.half * 2);
          g.fillStyle = '#b98a55';
          g.beginPath();
          g.roundRect(PLANK.x - 9, top - PLANK.half, 18, PLANK.half * 2, 2);
          g.fill();
          g.strokeStyle = '#8a6236';
          g.lineWidth = 1.5;
          g.stroke();
          g.beginPath();
          for (const dx of [-3, 3]) {
            g.moveTo(PLANK.x + dx, top - PLANK.half + 6);
            g.lineTo(PLANK.x + dx, top + PLANK.half - 8);
          }
          g.stroke();
          g.fillStyle = '#8a6236';
          g.fillRect(PLANK.x - 9, top + PLANK.half - 2, 18, 5);
        },
      },
    ];
  }

  function tray(g: Ctx) {
    const { x, y } = TOFU;
    const at = y + 24;
    if (spilt) {
      g.save();
      g.translate(x - 16, at + 4);
      g.rotate(-0.5);
      g.fillStyle = '#9a7040';
      g.fillRect(-14, -3, 28, 6);
      g.restore();
      return;
    }
    g.fillStyle = '#7d5a30';
    g.fillRect(x - 14, at - 4, 3, 12);
    g.fillRect(x + 11, at - 4, 3, 12);
    g.fillStyle = '#9a7040';
    g.fillRect(x - 18, at - 8, 36, 6);
    g.fillStyle = '#fffdf4';
    for (const dx of [-15, -4, 7]) {
      g.fillRect(x + dx, at - 16, 9, 8);
      g.strokeStyle = '#d8d2c0';
      g.lineWidth = 1;
      g.strokeRect(x + dx, at - 16, 9, 8);
    }
  }

  function bit(g: Ctx, b: Bit, now: number, c: Chase) {
    const t = now - b.at;
    if (t < 0) return;
    const s = t / 1000;
    const k = Math.min(1, t / b.ms);
    if (b.kind === 'gull') {
      const x = b.x + b.vx * s;
      const y = b.y + b.vy * s - 20 * s * s;
      const flap = Math.sin(t / 55) * 7;
      g.globalAlpha = 1 - Math.max(0, k - 0.7) / 0.3;
      g.strokeStyle = '#fff';
      g.lineWidth = 3.4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - 13, y - flap);
      g.quadraticCurveTo(x - 5, y - 4, x, y);
      g.quadraticCurveTo(x + 5, y - 4, x + 13, y - flap);
      g.stroke();
      disc(g, x, y, 3.4, '#f4f6f8');
    } else if (b.kind === 'drop') {
      g.globalAlpha = 1 - k;
      disc(g, b.x + b.vx * s, b.y + b.vy * s + 260 * s * s, 3.6, '#a9d6ea');
    } else if (b.kind === 'tofu') {
      const q = Math.min(1, t / 420);
      const i = b.size!;
      const x = b.x + b.vx * q * 0.8;
      const y = b.y + 8 + ((i * 5) % 4) * 5 * q - Math.sin(q * Math.PI) * 38;
      g.save();
      g.translate(x, y);
      g.rotate(q * (1.2 + i) + i);
      g.fillStyle = '#fffdf4';
      g.fillRect(-5, -4, 10, 8);
      g.strokeStyle = '#d8d2c0';
      g.lineWidth = 1;
      g.strokeRect(-5, -4, 10, 8);
      g.restore();
    } else if (b.kind === 'star') {
      const a = t / 130 + (b.x * Math.PI * 2) / 3;
      textAt(g, '★', c.me.x + Math.cos(a) * 16, c.me.y - 28 + Math.sin(a) * 5, 13, '#e59a00');
    } else {
      g.globalAlpha = Math.min(1, 2.5 - k * 2.5);
      textAt(g, b.text!, b.x, b.y + b.vy * s, b.size!, '#3b2a1e');
    }
    g.globalAlpha = 1;
  }

  function hero(g: Ctx, c: Chase, now: number) {
    const { me, dog } = c;
    const rolling = c.t < me.rollUntil;
    const stuck = c.net === 'down' && c.t < me.stuckUntil;
    shadow(g, me.x, me.y + FEET, 12);
    g.save();
    g.translate(me.x, me.y);
    if (stuck && !calm) g.rotate(Math.sin(now / 45) * 0.16);
    if (rolling) {
      g.translate(0, 3);
      g.rotate((1 - (me.rollUntil - c.t) / 230) * Math.PI * 2 * me.face);
      g.scale(0.88, 0.88);
    }
    if (dog.mode === 'slip') g.translate(0, 3);
    drawFigure(g, HERO, {
      look: me.face,
      step: me.moving && !rolling ? Math.sin(now / 65) : 0,
      back: me.back && me.moving && !rolling && dog.mode !== 'slip',
      ...(stuck && { flash: '#5f8fa8' }),
    });
    if (dog.mode === 'slip') {
      // 두 손이 허공을 잡는다
      const a = Math.atan2(c.slipFrom!.y - me.y + 6, c.slipFrom!.x - me.x);
      g.strokeStyle = '#2f6f8f';
      g.lineWidth = 5;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        const hx = Math.cos(a) * 21 - Math.sin(a) * 6 * s;
        const hy = Math.sin(a) * 14 + 2 + Math.cos(a) * 6 * s;
        g.beginPath();
        g.moveTo(s * 5, -2);
        g.lineTo(hx, hy);
        g.stroke();
        disc(g, hx, hy, 3.4, '#f7d9b9');
      }
    }
    g.restore();
    if (stuck) drawMesh(g, { x: me.x - 20, y: me.y + 18 }, { x: me.x + 20, y: me.y + 18 }, 46);
  }

  function pup(g: Ctx, c: Chase, now: number, tame: boolean) {
    const { dog } = c;
    if (!dog.has && c.t < 1200) return;
    const run = dog.mode === 'run' || dog.mode === 'slip' || (!dog.has && !tame);
    const y = dog.y + FEET;
    // 웅덩이는 훌쩍 뛰어넘는다
    const over = Math.max(0, 1 - Math.abs(dog.x - PUDDLE.x) / 70);
    const hop = dog.y > 560 && dog.y < 620 ? Math.sin((over * Math.PI) / 2) * 22 : 0;
    if (hop) shadow(g, dog.x, y, 10);
    drawPup(g, 'pup', dog.x, y - hop, calm && !run ? 0 : now, {
      face: dog.face,
      moving: run,
      bare: hop > 0,
      k: DOG_K,
    });
    if (dog.has) drawBundle(g, dog.x + dog.face * 17, y - hop + 1, 0.68);
  }

  /** tame: 이름을 지은 뒤. 강아지가 짐 없이 나를 따라다닌다 */
  function draw(g: Ctx, view: StageView, cam: Point, c: Chase, now: number, tame = false) {
    const rect: Rect = { x: cam.x, y: cam.y, w: view.width, h: view.height };
    g.save();
    g.translate(-cam.x, -cam.y);
    g.drawImage(groundCanvas(), rect.x, rect.y, rect.w, rect.h, rect.x, rect.y, rect.w, rect.h);
    drawWaves(g, region, rect, calm ? 0 : now);
    puddle(g, now);
    const seen = (x: number, y: number, w: number, h: number) =>
      x < rect.x + rect.w + 40 &&
      x + w > rect.x - 40 &&
      y < rect.y + rect.h + 40 &&
      y + h > rect.y - 60;
    const items: Item[] = [];
    for (const p of region.props)
      if (seen(p.x - 40, p.y - 80, 80, 90))
        items.push({ y: p.y, draw: () => drawProp(g, p, SEASON, now, calm ? 0 : 1) });
    for (const p of region.places) {
      const { x, y, w, h, kind } = p.art;
      if (!seen(x - 20, y - 40, w + 40, h + 50)) continue;
      const draw = () => drawPlace(g, p, { locked: false, lit: false }, SEASON, now);
      if (FLAT.has(kind)) draw();
      else items.push({ y: y + h, draw });
    }
    for (const w of walkers)
      if (seen(w.x - 20, w.y - 40, 40, 60)) items.push({ y: w.y + FEET, draw: () => person(g, w) });
    items.push(
      { y: seller.y + FEET, draw: () => person(g, seller) },
      { y: TOFU.y + 30, draw: () => tray(g) },
      { y: washer.y + FEET, draw: () => person(g, washer) },
      ...net(g, c),
      ...plank(g, c, now),
      // 타고 온 배와 강아지가 숨은 짐 더미
      { y: 1056, draw: () => drawProp(g, { kind: 'boat', x: 542, y: 1056 }, SEASON, now, 0) },
      {
        y: HIDE.y + 14,
        draw() {
          for (const [dx, dy] of [
            [-4, 6],
            [-4, -10],
            [12, 14],
          ] as const)
            drawProp(g, { kind: 'crate', x: HIDE.x + dx, y: HIDE.y + dy }, SEASON, now, 0);
        },
      },
      { y: c.me.y + FEET, draw: () => hero(g, c, now) },
    );
    items.push({ y: c.dog.y + FEET + 0.5, draw: () => pup(g, c, now, tame) });
    if (!c.dog.has && !tame)
      items.push({ y: BUNDLE.y + FEET, draw: () => drawBundle(g, BUNDLE.x, BUNDLE.y + 8) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
    smoke(g, now);
    for (const b of bits) bit(g, b, now, c);
    // 말은 지나온 쪽 사람에게서만
    if (talk && now < talk.until && talk.who.y < rect.y + rect.h * 0.8)
      drawBubble(g, talk.text, talk.who.x, talk.who.y - 28, rect);
    g.restore();
  }

  return { react, step, draw, width: W, height: H };
}
export type Town = ReturnType<typeof createTown>;
