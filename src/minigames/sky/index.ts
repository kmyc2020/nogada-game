/**
 * 하늘 날기 (M9-05 ③): 위에서 내려다보며 난다. 발아래로 우리 고장이 지나가고, 구름 위 섬에 보물이 있다.
 * 시간 제한도 지는 일도 없다. 먹구름에 부딪히면 밀려날 뿐이다. 섬에서 꺼낸 것은 그 자리에서 규칙에 알린다.
 */
import type { PetLook } from '../../core/pets';
import { createRng } from '../../core/rng';
import type { RegionMap } from '../../data/schema';
import { cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, HERO, type Ctx } from '../../gfx/figure';
import { drawPet } from '../../gfx/pet';
import { drawGround, drawPlace, drawProp } from '../../world/art';
import { drawClouds } from '../../world/skyIsle';
import { Controls } from '../duel/controls';
import { emojiAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { skyMap, SKY_SIZE, type Point } from './map';

export interface SkyPlan {
  seed: string;
  pet: { emoji: string; look: PetLook; speed: number };
  /** 발아래로 보이는 고장 */
  region: RegionMap;
  season: string;
  isles: {
    id: string;
    name: string;
    emoji: string;
    color: string;
    /** 아까 이미 다녀온 섬 */
    open: boolean;
    loot: { emoji: string; qty: number }[];
  }[];
}
export interface SkyResult {
  found: number;
}

/** 나는 빠르기(탄 펫의 걸음 배수를 곱한다)와 바람을 탈 때의 배수 */
const FLY = 165;
const GUST = 1.75;
const GUST_MS = 1100;
/** 이만큼 다가가면 내려앉을 수 있다 */
const LAND_R = 95;
const LAND_MS = 700;
const OPEN_MS = 1500;
const RING_R = 34;
const STORM_R = 46;
/** 땅은 멀리 있어 천천히 지나간다 */
const FAR = 0.4;
const GROUND_K = 0.55;
const PAD = 1000;
const BYE_MS = 1700;

export function createSkyScene(plan: SkyPlan, ctx: SceneContext<SkyResult>): Scene<SkyResult> {
  const calm = isCalm();
  const label = (key: string) => ctx.labels[key] ?? key;
  const rng = createRng(plan.seed, 'sky.scene');
  const map = skyMap(plan.seed, plan.isles.length);
  const isles = plan.isles.map((def, i) => ({ def, ...map.isles[i]!, open: def.open }));
  type Isle = (typeof isles)[number];
  const rings = map.rings.map((r) => ({ ...r, usedAt: -1e9 }));
  const storms = map.storms.map((s) => ({ ...s, home: { x: s.x, y: s.y }, a: rng.range(0, 6.28) }));
  /** 스쳐 가는 구름: 깊이가 저마다 달라 높이가 느껴진다 */
  const wisps = Array.from({ length: 46 }, () => ({
    x: rng.range(0, SKY_SIZE),
    y: rng.range(0, SKY_SIZE),
    r: rng.range(30, 80),
    far: rng.range(0.55, 0.9),
  }));
  const controls = new Controls();
  controls.roaming = true;
  controls.strip = false;
  const me = { x: SKY_SIZE / 2, y: SKY_SIZE / 2, vx: 0, vy: 0, face: 1, tilt: 0, spin: -1e9 };
  const top = FLY * plan.pet.speed;
  let now = 0;
  let wind = 0.5;
  let gustUntil = -1e9;
  let target: Point | null = null;
  let landing: { isle: Isle; at: number; from: Point; told: boolean } | null = null;
  let byeAt = Infinity;
  let over = false;
  let view: StageView = { width: 360, height: 640 };
  const trail: (Point & { at: number })[] = [];
  let notes: (Point & { text: string; at: number; size: number; color: string })[] = [];
  const found = () => isles.filter((s) => s.open).length;
  const say = (text: string, x: number, y: number, size = 18, color = '#1c5d8c') =>
    notes.push({ text, x, y, size, color, at: now });
  const near = () =>
    isles.find((s) => !s.open && Math.hypot(s.x - me.x, s.y - me.y) < LAND_R) ?? null;
  const cam = () => ({ x: me.x - view.width / 2, y: me.y - view.height / 2 });
  const finish = () => {
    if (over) return;
    over = true;
    ctx.finish({ found: found() });
  };

  function land(isle: Isle) {
    landing = { isle, at: now, from: { x: me.x, y: me.y }, told: false };
    target = null;
    me.vx = me.vy = 0;
    cue('dash');
  }
  function stepLand() {
    const { isle, at, from } = landing!;
    const k = Math.min(1, (now - at) / LAND_MS);
    me.x = from.x + (isle.x - 34 - from.x) * k;
    me.y = from.y + (isle.y + 4 - from.y) * k;
    me.tilt = 0;
    me.face = 1;
    if (k < 1) return;
    if (!landing!.told) {
      landing!.told = true;
      const { ok } = ctx.report?.({ type: 'sky/take', isle: isle.def.id }) ?? { ok: true };
      isle.open = true;
      if (ok) {
        cue('great');
        say(isle.def.name, isle.x, isle.y - 92, 22, '#d9480f');
        isle.def.loot.forEach((l, i) =>
          say(`${l.emoji} +${l.qty}`, isle.x + 24, isle.y - 62 + i * 24, 20, '#2b8a3e'),
        );
      }
      if (isles.every((s) => s.open)) byeAt = now + OPEN_MS + BYE_MS;
    }
    if (now - at < LAND_MS + OPEN_MS) return;
    landing = null;
    if (byeAt < Infinity) say(label('all'), me.x, me.y - 70, 20, '#d9480f');
  }

  function fly(dt: number, cmd: { x: number; y: number; boost: boolean }) {
    let { x, y } = cmd;
    const len = Math.hypot(x, y);
    if (len > 0.15) {
      target = null;
      if (len > 1) [x, y] = [x / len, y / len];
    } else if (target) {
      const d = Math.hypot(target.x - me.x, target.y - me.y);
      if (d < 24) target = null;
      else [x, y] = [(target.x - me.x) / d, (target.y - me.y) / d];
    }
    if (cmd.boost && wind >= 0.34 && now >= gustUntil) {
      wind -= 0.34;
      gustUntil = now + GUST_MS;
      cue('dash');
    }
    const fast = top * (now < gustUntil ? GUST : 1);
    // 미끄러지듯 따라붙는다. 손을 놓으면 떠서 천천히 멈춘다
    const k = 1 - Math.exp(-dt * (Math.hypot(x, y) > 0.15 ? 5 : 1.8));
    me.vx += (x * fast - me.vx) * k;
    me.vy += (y * fast - me.vy) * k;
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    // 하늘 끝에서는 바람이 되밀어 준다
    for (const axis of ['x', 'y'] as const) {
      const v = axis === 'x' ? 'vx' : 'vy';
      if (me[axis] < 60) me[v] += (60 - me[axis]) * 14 * dt;
      if (me[axis] > SKY_SIZE - 60) me[v] -= (me[axis] - SKY_SIZE + 60) * 14 * dt;
      me[axis] = Math.max(20, Math.min(SKY_SIZE - 20, me[axis]));
    }
    if (Math.abs(me.vx) > 25) me.face = Math.sign(me.vx);
    me.tilt += (Math.max(-0.5, Math.min(0.5, me.vy / 700)) - me.tilt) * Math.min(1, dt * 7);
    for (const r of rings) {
      if (now - r.usedAt < 6000 || Math.hypot(r.x - me.x, r.y - me.y) > RING_R) continue;
      r.usedAt = now;
      wind = Math.min(1, wind + 0.25);
      gustUntil = Math.max(gustUntil, now + 500);
      cue('item');
    }
    for (const s of storms) {
      const d = Math.hypot(s.x - me.x, s.y - me.y);
      if (d > STORM_R + 14 || now - me.spin < 900) continue;
      me.spin = now;
      gustUntil = -1e9;
      const a = d > 0.1 ? Math.atan2(me.y - s.y, me.x - s.x) : 0;
      me.vx = Math.cos(a) * top * 1.6;
      me.vy = Math.sin(a) * top * 1.6;
      target = null;
      cue('zap');
      say(label('bump'), me.x, me.y - 60, 17, '#5f3dc4');
    }
  }

  function update(dtMs: number, input: InputFrame): void {
    now += dtMs;
    if (over) return;
    controls.place(view.width, view.height);
    controls.read(input, { bomb: false, pet: false });
    const cmd = controls.take();
    for (const s of storms) {
      s.a += (dtMs / 1000) * 0.5;
      s.x = s.home.x + Math.cos(s.a) * 70;
      s.y = s.home.y + Math.sin(s.a * 1.3) * 50;
    }
    notes = notes.filter((n) => now - n.at < 1900);
    if (landing) return stepLand();
    const isle = near();
    // 다른 곳에서 '들어가기'인 E도 섬 곁에서는 내려앉는다
    if (now >= byeAt || (cmd.eat && !isle)) return finish();
    if (controls.tap) {
      const c = cam();
      target = { x: c.x + controls.tap.x, y: c.y + controls.tap.y };
    }
    fly(dtMs / 1000, { x: cmd.moveX, y: cmd.moveY, boost: cmd.dash });
    if ((cmd.attackPressed || cmd.eat) && isle) land(isle);
    if (now - (trail.at(-1)?.at ?? 0) > 45) trail.push({ x: me.x, y: me.y + 10, at: now });
    while (trail[0] && now - trail[0].at > 700) trail.shift();
  }

  // ── 그림 ────────────────────────────────────────────

  let ground: HTMLCanvasElement | null = null;
  const { region } = plan;
  const landW = (region.width + PAD * 2) * GROUND_K;
  const landH = (region.height + PAD * 2) * GROUND_K;
  function groundCanvas(): HTMLCanvasElement {
    if (ground) return ground;
    ground = document.createElement('canvas');
    ground.width = Math.ceil(landW);
    ground.height = Math.ceil(landH);
    const c = ground.getContext('2d')!;
    c.scale(GROUND_K, GROUND_K);
    c.translate(PAD, PAD);
    const all = { x: -PAD, y: -PAD, w: region.width + PAD * 2, h: region.height + PAD * 2 };
    drawGround(c, region, plan.season, all);
    for (const p of [...region.props].sort((a, b) => a.y - b.y)) drawProp(c, p, plan.season, 0, 0);
    for (const p of region.places) drawPlace(c, p, { locked: false, lit: false }, plan.season, 0);
    // 마을 바깥은 구름바다: 그림의 끝이 네모나게 보이지 않는다
    const { width: rw, height: rh } = region;
    const soft = createRng(plan.seed, 'sky.edge');
    c.fillStyle = '#e8f4fb';
    c.fillRect(-PAD, -PAD, all.w, PAD - 60);
    c.fillRect(-PAD, rh + 60, all.w, PAD);
    c.fillRect(-PAD, -PAD, PAD - 60, all.h);
    c.fillRect(rw + 60, -PAD, PAD, all.h);
    const edge = (x: number, y: number) =>
      puff(c, x + soft.range(-30, 30), y + soft.range(-24, 24), soft.range(105, 150), '#e8f4fb');
    for (let x = -120; x <= rw + 120; x += 95) for (const y of [-40, rh + 40]) edge(x, y);
    for (let y = -80; y <= rh + 80; y += 70) for (const x of [-60, rw + 60]) edge(x, y);
    for (let i = 0; i < 90; i++) {
      const x = soft.range(-PAD, rw + PAD);
      const y = soft.range(-PAD, rh + PAD);
      if (x > -200 && x < rw + 200 && y > -160 && y < rh + 160) continue;
      puff(c, x, y + 16, soft.range(60, 130), '#c3dff0');
      puff(c, x, y, soft.range(60, 130), '#f6fbff');
    }
    return ground;
  }

  function render(g: Ctx, stage: StageView) {
    view = stage;
    const { width: w, height: h } = stage;
    const c = cam();
    // 땅: 하늘 한가운데 아래에 마을 한가운데가 온다
    const gx = w / 2 - landW / 2 - (me.x - SKY_SIZE / 2) * FAR;
    const gy = h / 2 - landH / 2 - (me.y - SKY_SIZE / 2) * FAR;
    g.fillStyle = '#e8f4fb';
    g.fillRect(0, 0, w, h);
    g.drawImage(groundCanvas(), gx, gy);
    const haze = g.createLinearGradient(0, 0, 0, h);
    haze.addColorStop(0, 'rgba(176,220,250,0.62)');
    haze.addColorStop(1, 'rgba(214,238,255,0.4)');
    g.fillStyle = haze;
    g.fillRect(0, 0, w, h);
    // 땅에 비친 내 그림자
    g.fillStyle = 'rgba(20,40,60,0.2)';
    g.beginPath();
    g.ellipse(w / 2 + 40, h / 2 + 130, 20, 8, 0, 0, 7);
    g.fill();
    for (const p of wisps) {
      const x = w / 2 + (p.x - me.x) * p.far;
      const y = h / 2 + (p.y - me.y) * p.far;
      if (x < -160 || x > w + 160 || y < -90 || y > h + 90) continue;
      puff(g, x, y, p.r * p.far, 'rgba(255,255,255,0.5)');
    }

    g.save();
    g.translate(-c.x, -c.y);
    const seen = (p: Point, pad = 150) =>
      p.x > c.x - pad && p.x < c.x + w + pad && p.y > c.y - pad && p.y < c.y + h + pad;
    for (const s of isles) if (seen(s)) drawIsle(g, s);
    for (const r of rings) if (seen(r, 60)) drawWindRing(g, r, now, now - r.usedAt < 6000);
    for (const [i, p] of trail.entries()) {
      if (i === 0) continue;
      const q = 1 - (now - p.at) / 700;
      g.strokeStyle = `rgba(255,255,255,${(q * (now < gustUntil ? 0.9 : 0.45)).toFixed(3)})`;
      g.lineWidth = 3 + q * (now < gustUntil ? 9 : 4);
      g.beginPath();
      g.moveTo(trail[i - 1]!.x, trail[i - 1]!.y);
      g.lineTo(p.x, p.y);
      g.stroke();
    }
    drawMe(g);
    for (const s of storms) if (seen(s)) drawStorm(g, s, now, calm);
    for (const n of notes) {
      const q = (now - n.at) / 1900;
      g.globalAlpha = Math.min(1, 2.4 - q * 2.4);
      textAt(g, n.text, n.x, n.y - q * 26, n.size, n.color);
    }
    g.globalAlpha = 1;
    g.restore();
    for (const s of isles) if (!s.open) pointAt(g, s, c);
    paintHud(g);
  }

  function drawMe(g: Ctx) {
    const sit = landing ? Math.min(1, (now - landing.at) / LAND_MS) : 0;
    const bob = calm ? 0 : Math.sin(now / 260) * 5 * (1 - sit);
    const q = (now - me.spin) / 600;
    g.save();
    g.translate(me.x, me.y + bob);
    g.rotate(me.tilt * me.face + (q < 1 && !calm ? q * Math.PI * 2 : 0));
    drawPet(g, plan.pet.emoji, 0, 10, now, {
      ...plan.pet.look,
      size: 60,
      face: me.face,
      moving: false,
      lift: 0,
    });
    g.translate(-me.face * 4, -20);
    drawFigure(g, HERO, { step: 0, look: me.face });
    g.restore();
  }

  function drawIsle(g: Ctx, s: Isle) {
    drawClouds(g, [
      { x: s.x - 92, y: s.y - 34, w: 184, h: 84 },
      { x: s.x - 58, y: s.y - 58, w: 116, h: 60 },
    ]);
    g.fillStyle = s.def.color;
    g.globalAlpha = 0.45;
    g.beginPath();
    g.ellipse(s.x, s.y + 6, 74, 30, 0, 0, 7);
    g.fill();
    g.globalAlpha = 1;
    emojiAt(g, s.def.emoji, s.x + 2, s.y - 38, 56);
    for (const [dx, dy, size] of [
      [-60, 2, 20],
      [62, -6, 18],
    ] as const)
      emojiAt(g, s.def.emoji, s.x + dx, s.y + dy, size);
    const x = s.x + 26;
    const y = s.y + 18;
    if (!s.open) {
      const r = 30 + (calm ? 0 : Math.sin(now / 260) * 4);
      const light = g.createRadialGradient(x, y, 4, x, y, r);
      light.addColorStop(0, 'rgba(255,226,120,0.95)');
      light.addColorStop(1, 'rgba(255,226,120,0)');
      g.fillStyle = light;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    chest(g, x, y, s.open);
    if (!s.open && near() === s) textAt(g, s.def.name, s.x, s.y - 92, 19, '#1c5d8c');
  }

  /** 화면 밖의 섬이 있는 쪽 */
  function pointAt(g: Ctx, s: Isle, c: Point) {
    const { width: w, height: h } = view;
    const x = s.x - c.x;
    const y = s.y - c.y;
    if (x > 20 && x < w - 20 && y > 60 && y < h - 20) return;
    const a = Math.atan2(y - h / 2, x - w / 2);
    // 아래쪽 단추와 위의 띠를 비켜 화면 테두리에 둔다
    const low = Math.sin(a) > 0;
    const wide = w > 700;
    const rx = w / 2 - (low && wide ? 230 : 34);
    const ry = Math.min(h / 2 - (low ? (wide ? 110 : 195) : 78), 230);
    const k = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
    const px = w / 2 + Math.cos(a) * k;
    const py = h / 2 + Math.sin(a) * k;
    g.save();
    g.translate(px, py);
    g.fillStyle = 'rgba(255,253,246,0.94)';
    g.strokeStyle = '#3b7ea8';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 20, 0, 7);
    g.fill();
    g.stroke();
    emojiAt(g, '🏝️', 0, 0, 21);
    g.rotate(a);
    g.fillStyle = '#3b7ea8';
    g.beginPath();
    g.moveTo(33, 0);
    g.lineTo(23, -8);
    g.lineTo(23, 8);
    g.fill();
    g.restore();
  }

  function paintHud(g: Ctx) {
    const { width: w } = view;
    g.fillStyle = 'rgba(24,52,78,0.6)';
    g.beginPath();
    g.roundRect(w / 2 - 78, 8, 156, 32, 16);
    g.fill();
    isles.forEach((s, i) => {
      g.globalAlpha = s.open ? 1 : 0.4;
      emojiAt(g, s.open ? s.def.emoji : '🏝️', w / 2 + (i - (isles.length - 1) / 2) * 44, 24, 21);
    });
    g.globalAlpha = 1;
    if (now < 5200) {
      g.globalAlpha = Math.min(1, (5200 - now) / 500);
      g.fillStyle = 'rgba(24,52,78,0.6)';
      g.beginPath();
      g.roundRect(w / 2 - 156, 48, 312, 32, 14);
      g.fill();
      textAt(g, label('hint'), w / 2, 64, 14, '#fff', false);
      g.globalAlpha = 1;
    }
    const can = !landing && near() !== null;
    controls.draw(g, {
      attack: { on: can, title: label('land') },
      dash: { on: wind >= 0.34 && !landing, title: label('boost'), energy: wind },
      eat: { on: !landing, title: label('home'), color: '#7a5c2e' },
    });
  }

  return {
    update,
    render,
    currentResult: () => ({ found: found() }),
    inspect: () => ({
      x: me.x,
      y: me.y,
      wind,
      landing: landing !== null,
      found: found(),
      isles: isles.map((s) => ({ id: s.def.id, x: s.x, y: s.y, open: s.open })),
    }),
  };
}

function puff(g: Ctx, x: number, y: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  for (const [dx, dy, k] of [
    [-0.9, 0.1, 0.62],
    [0, -0.12, 0.85],
    [0.85, 0.08, 0.66],
  ] as const) {
    g.moveTo(x + dx * r + r * k, y + dy * r);
    g.ellipse(x + dx * r, y + dy * r, r * k, r * k * 0.62, 0, 0, 7);
  }
  g.fill();
}

/** 바람 고리: 지나면 힘이 찬다 */
function drawWindRing(g: Ctx, { x, y }: Point, now: number, used: boolean) {
  g.save();
  g.translate(x, y);
  g.globalAlpha = used ? 0.25 : 1;
  for (const [r, w, color] of [
    [RING_R, 9, 'rgba(255,255,255,0.55)'],
    [RING_R, 4, '#ffd43b'],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.ellipse(0, 0, r, r * 0.92, 0, 0, 7);
    g.stroke();
  }
  g.fillStyle = '#fff';
  for (let i = 0; i < 3; i++) {
    const a = now / 420 + (i * Math.PI * 2) / 3;
    g.beginPath();
    g.arc(Math.cos(a) * RING_R, Math.sin(a) * RING_R * 0.92, 4.5, 0, 7);
    g.fill();
  }
  g.restore();
}

function drawStorm(g: Ctx, { x, y, a }: Point & { a: number }, now: number, calm: boolean) {
  puff(g, x, y + 12, STORM_R * 1.05, 'rgba(40,44,70,0.35)');
  puff(g, x, y, STORM_R, '#5c6380');
  puff(g, x - 4, y - 9, STORM_R * 0.72, '#7b839f');
  if (!calm && Math.sin(now / 170 + a * 9) < 0.2) return;
  g.strokeStyle = '#ffe066';
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x + 4, y + 14);
  g.lineTo(x - 7, y + 30);
  g.lineTo(x + 4, y + 30);
  g.lineTo(x - 5, y + 47);
  g.stroke();
}

function chest(g: Ctx, x: number, y: number, open: boolean) {
  g.fillStyle = '#7a4f2a';
  g.beginPath();
  g.roundRect(x - 15, y - 8, 30, 18, 3);
  g.fill();
  g.fillStyle = open ? '#5f3d20' : '#a06a3a';
  g.beginPath();
  g.roundRect(x - 16, y - (open ? 24 : 16), 32, 11, 5);
  g.fill();
  g.fillStyle = '#ffd43b';
  g.fillRect(x - 3, y - 8, 6, 7);
}

export const skyMinigame = defineMinigame<SkyPlan, SkyResult>('sky.ride', createSkyScene, {
  pad: true,
});
