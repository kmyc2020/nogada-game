/**
 * 내 배로 바다 (M9-60a): 위에서 내려다보며 작은 배를 몬다. 안개를 걷으며 섬 열 곳을 찾고, 내려서 논다.
 * 시간 제한도 잃는 것도 없다. 바위에는 튕기고, 소용돌이는 빙글 돌릴 뿐이고, 고래는 밀어 준다.
 */
import { createRng } from '../../core/rng';
import { HARBOR, SEA_COLS, SEA_ROWS } from '../../core/sail';
import { cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import type { Ctx } from '../../gfx/figure';
import { Controls } from '../duel/controls';
import { disc, emojiAt, textAt } from '../duel/draw';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext, StageView } from '../engine/types';
import { drawBoat, drawIsle, drawPier, drawRock, drawWhale, gull } from './art';
import { Cargo, type CargoPlan } from './cargo';
import { Visit, type PlanIsle } from './visit';

export interface SailPlan {
  seed: string;
  /** 이미 걷은 안개 */
  fog: readonly number[];
  isles: PlanIsle[];
  /** 썰물이면 물살이 거꾸로 흐른다 */
  ebb: boolean;
  /** 뱃길 장사: 실은 짐 */
  cargo?: CargoPlan;
  /** 맛보기: 이 섬 곁에서 시작한다 */
  start?: string;
}
export interface SailResult {
  found: number;
  /** 짐을 내렸으면 온전한 상자 수 */
  delivered: number | null;
}
type Point = { x: number; y: number };

const CELL = 100;
const W = SEA_COLS * CELL;
const H = SEA_ROWS * CELL;
const SPEED = 185;
const GUST = 1.75;
const GUST_MS = 1300;
/** 안개가 걷히는 거리, 섬에 부딪히는 거리, 내릴 수 있는 거리 */
const SIGHT = 235;
const ISLE_R = 92;
const LAND_R = 165;
const BOAT_R = 22;
/** 물살: 가운데 줄을 따라 배를 밀어 준다. 밀물 때의 방향이고 썰물이면 거꾸로 */
const LANES = [
  { x: 1650, y: 330, a: 2.6, len: 620 },
  { x: 740, y: 560, a: 1.9, len: 380 },
  { x: 2150, y: 690, a: 0.9, len: 380 },
  { x: 1330, y: 1330, a: 1.2, len: 400 },
  { x: 2200, y: 1500, a: 1.2, len: 520 },
  { x: 880, y: 2030, a: 0.3, len: 480 },
  { x: 2050, y: 2250, a: -0.9, len: 560 },
];
const WIND_W = 62;
const SWIRLS = [
  { x: 1150, y: 850 },
  { x: 1700, y: 1250 },
  { x: 820, y: 2150 },
  { x: 2500, y: 1420 },
];

export function createSailScene(plan: SailPlan, ctx: SceneContext<SailResult>): Scene<SailResult> {
  const calm = isCalm();
  const label = (key: string) => ctx.labels[key] ?? key;
  const rng = createRng(plan.seed, 'sail.scene');
  // 바위 자리는 날마다 같아야 길을 외울 수 있다
  const fixed = createRng('sea', 'rocks');
  const isles = plan.isles.map((p) => ({ ...p, x: p.def.at[0], y: p.def.at[1] }));
  type Isle = (typeof isles)[number];
  const rocks: (Point & { r: number })[] = [];
  while (rocks.length < 46) {
    const r = { x: fixed.range(80, W - 80), y: fixed.range(320, H - 60), r: fixed.range(18, 34) };
    const clear = (p: Point, d: number) => Math.hypot(p.x - r.x, p.y - r.y) > d;
    if (isles.every((s) => clear(s, 190)) && rocks.every((s) => clear(s, 120))) rocks.push(r);
  }
  const winds = LANES.map((s) => (plan.ebb ? { ...s, a: s.a + Math.PI } : s));
  const whale = { x: 1500, y: 1650, a: 0, face: 1, at: -1e9 };
  const fog = Array.from({ length: SEA_ROWS }, (_, r) => plan.fog[r] ?? 0);
  const open = (c: number, r: number) => ((fog[r]! / 2 ** c) & 1) === 1;
  /** 칸마다 안개의 짙기. 걷힐 때 스르르 옅어진다 */
  const mist = new Float32Array(SEA_COLS * SEA_ROWS).map((_, i) =>
    open(i % SEA_COLS, Math.floor(i / SEA_COLS)) ? 0 : 1,
  );
  const controls = new Controls();
  controls.roaming = true;
  controls.strip = false;
  const me = { x: HARBOR.x, y: HARBOR.y + 80, vx: 0, vy: 40, face: 1, tilt: 0, spin: -1e9 };
  const by = isles.find((s) => s.def.id === plan.start);
  if (by) Object.assign(me, { x: by.x, y: by.y + 125, vy: 0 });
  let now = 0;
  let wind = 1;
  let gustUntil = -1e9;
  let target: Point | null = null;
  let visit: Visit | null = null;
  let over = false;
  /** 짐을 실었으면 지도부터 펴 길을 고른다 */
  let big = !!plan.cargo;
  let delivered: number | null = null;
  let bumped = -1e9;
  let bumps = 0;
  let cleared = false;
  let flockAt = 3500;
  let flock: (Point & { vx: number; vy: number; at: number }) | null = null;
  let view: StageView = { width: 360, height: 640 };
  const wake: (Point & { at: number })[] = [];
  let notes: (Point & { text: string; at: number; color: string })[] = [];
  const spied = new Set(isles.filter((s) => s.open).map((s) => s.def.id));
  const say = (text: string, x: number, y: number, color = '#1c5d8c') =>
    notes.push({ text, x, y, color, at: now });
  const goal = isles.find((s) => s.def.id === plan.cargo?.to);
  let cargo =
    plan.cargo && goal ? new Cargo(plan.cargo, plan.seed, goal, HARBOR, { label, say }) : null;
  const near = () =>
    isles.find((s) => Math.hypot(s.x - me.x, (s.y - me.y) * 1.25) < LAND_R) ?? null;
  const cam = () => ({
    x: Math.max(-120, Math.min(W + 120 - view.width, me.x - view.width / 2)),
    y: Math.max(-120, Math.min(H + 120 - view.height, me.y - view.height / 2)),
  });
  const found = () => isles.filter((s) => s.open).length;
  const keepFog = () => {
    if (cleared) ctx.report?.({ type: 'sail/fog', fog: [...fog] });
    cleared = false;
  };
  const finish = () => {
    if (over) return;
    over = true;
    keepFog();
    ctx.finish({ found: found(), delivered });
  };

  function clearAround() {
    const c0 = Math.floor(me.x / CELL);
    const r0 = Math.floor(me.y / CELL);
    for (let r = r0 - 3; r <= r0 + 3; r++)
      for (let c = c0 - 3; c <= c0 + 3; c++) {
        if (r < 0 || c < 0 || r >= SEA_ROWS || c >= SEA_COLS || open(c, r)) continue;
        if (Math.hypot((c + 0.5) * CELL - me.x, (r + 0.5) * CELL - me.y) > SIGHT) continue;
        fog[r]! += 2 ** c;
        cleared = true;
      }
  }

  function land(isle: Isle) {
    target = null;
    me.vx = me.vy = 0;
    if (cargo && isle === goal && unload(isle)) return;
    cue('dash');
    let gift: string | null = null;
    if (!isle.open && (ctx.report?.({ type: 'sail/find', isle: isle.def.id }) ?? { ok: true }).ok) {
      isle.open = true;
      cue('great');
      const g = isle.gift;
      gift = g ? `${g.emoji} ${g.name}${g.qty > 1 ? ` ×${g.qty}` : ''}` : `🌟 ${label('fame')}`;
    }
    keepFog();
    const { id } = isle.def;
    visit = new Visit(isle, gift, `${plan.seed}/${Math.floor(now)}`, {
      label,
      win() {
        if (!isle.won) ctx.report?.({ type: 'sail/win', isle: id });
        isle.won = true;
      },
      trade() {
        const ok = (ctx.report?.({ type: 'sail/trade', isle: id }) ?? { ok: true }).ok;
        // 하루에 한 번이라 오늘은 다른 섬에서도 끝이다
        if (ok) for (const s of isles) if (s.deal) s.deal = { ...s.deal, why: 'already-done' };
        return ok;
      },
      leave() {
        visit = null;
        cue('splash');
        if (gift && isles.every((s) => s.open))
          say(`🗺️ ${label('all')}`, me.x, me.y - 90, '#d9480f');
      },
    });
  }

  /** 짐을 내리고 삯을 받는다. 배는 그대로 있으니 한 번 더 누르면 섬에 내린다 */
  function unload(isle: Isle): boolean {
    const { left, plan: p } = cargo!;
    const { ok } = ctx.report?.({ type: 'sail/deliver', isle: isle.def.id, kept: left }) ?? {
      ok: true,
    };
    if (!ok) return false;
    delivered = left;
    cargo = null;
    cue(left === p.boxes ? 'great' : 'coin');
    say(`${p.kind.emoji} ${left}/${p.boxes}  +${p.pay[left - 1]}`, me.x, me.y - 108, '#2b8a3e');
    say(label(left === p.boxes ? 'whole' : 'delivered'), me.x, me.y - 78, '#2b8a3e');
    keepFog();
    return true;
  }

  /** 통 튕긴다. 잃는 것은 없다 */
  function bounce(p: Point, r: number, loud: boolean) {
    const dx = me.x - p.x;
    const dy = me.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d >= r) return;
    const [nx, ny] = [dx / d, dy / d];
    me.x = p.x + nx * r;
    me.y = p.y + ny * r;
    const into = me.vx * nx + me.vy * ny;
    if (into >= 0) return;
    me.vx -= nx * into * 1.7;
    me.vy -= ny * into * 1.7;
    target = null;
    if (now - bumped < 700 || into > -60) return;
    bumped = now;
    cue('thud');
    if (loud) cargo?.hurt('rock', now, me);
    if (loud) say(label('bump').split('|')[bumps++ % 3]!, me.x, me.y - 80);
  }

  function steer(dt: number, cmd: { x: number; y: number; boost: boolean }) {
    let { x, y } = cmd;
    const len = Math.hypot(x, y);
    if (len > 0.15) {
      target = null;
      if (len > 1) [x, y] = [x / len, y / len];
    } else if (target) {
      const d = Math.hypot(target.x - me.x, target.y - me.y);
      if (d < 26) target = null;
      else [x, y] = [(target.x - me.x) / d, (target.y - me.y) / d];
    }
    wind = Math.min(1, wind + dt / 9);
    if (cmd.boost && wind >= 0.34) {
      wind -= 0.34;
      gustUntil = now + GUST_MS;
      cue('dash');
    }
    const top = SPEED * (now < gustUntil ? GUST : 1);
    const k = 1 - Math.exp(-dt * (Math.hypot(x, y) > 0.15 ? 2.8 : 1.1));
    me.vx += (x * top - me.vx) * k;
    me.vy += (y * top - me.vy) * k;
    for (const s of winds) {
      const [cos, sin] = [Math.cos(s.a), Math.sin(s.a)];
      const along = (me.x - s.x) * cos + (me.y - s.y) * sin;
      const side = Math.abs(-(me.x - s.x) * sin + (me.y - s.y) * cos);
      if (Math.abs(along) > s.len / 2 || side > WIND_W) continue;
      me.vx += cos * 330 * dt;
      me.vy += sin * 330 * dt;
    }
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    for (const [axis, lo, hi] of [
      ['x', 50, W - 50],
      ['y', 175, H - 50],
    ] as const) {
      const v = axis === 'x' ? 'vx' : 'vy';
      if (me[axis] < lo) me[v] = Math.abs(me[v]) * 0.5;
      if (me[axis] > hi) me[v] = -Math.abs(me[v]) * 0.5;
      me[axis] = Math.max(lo, Math.min(hi, me[axis]));
    }
    for (const r of rocks) bounce(r, r.r + BOAT_R, true);
    // 섬은 납작하게 보이니 위아래로는 더 다가갈 수 있다
    for (const s of isles) {
      const flat = { x: s.x, y: me.y + (s.y - me.y) * 1.25 };
      if (Math.hypot(me.x - flat.x, me.y - flat.y) < ISLE_R + BOAT_R)
        bounce({ x: s.x, y: s.y }, Math.hypot(me.x - s.x, me.y - s.y) + 1.5, false);
    }
    for (const s of SWIRLS) {
      if (Math.hypot(s.x - me.x, s.y - me.y) > 46 || now - me.spin < 2600) continue;
      me.spin = now;
      const a = rng.range(0, 6.28);
      me.vx = Math.cos(a) * 330;
      me.vy = Math.sin(a) * 330;
      target = null;
      cue('splash');
      say(label('swirl'), me.x, me.y - 80);
    }
    if (Math.hypot(whale.x - me.x, whale.y - me.y) < 78 && now - whale.at > 4000) {
      whale.at = now;
      me.vx = whale.face * 420;
      me.vy = Math.sin(whale.a) * 160;
      gustUntil = now + 900;
      cue('splash');
      say(label('whale'), me.x, me.y - 80);
    }
    if (Math.abs(me.vx) > 18) me.face = Math.sign(me.vx);
    me.tilt += ((me.vy / 900) * me.face - me.tilt) * Math.min(1, dt * 5);
  }

  /** 갈매기 떼가 아직 못 찾은 가장 가까운 섬 쪽으로 난다 */
  function fly(dt: number) {
    if (flock) {
      flock.x += flock.vx * dt;
      flock.y += flock.vy * dt;
      if (now - flock.at > 4200) {
        flock = null;
        flockAt = now + 5000;
      }
      return;
    }
    if (now < flockAt) return;
    const to = isles
      .filter((s) => !s.open)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (!to) return;
    const a = Math.atan2(to.y - me.y, to.x - me.x);
    flock = {
      x: me.x - Math.cos(a) * 200,
      y: me.y - Math.sin(a) * 200 - 60,
      vx: Math.cos(a) * 215,
      vy: Math.sin(a) * 215,
      at: now,
    };
  }

  const mapBox = () => {
    if (!big) return { x: view.width - 104, y: 10, k: 94 / W };
    const k = Math.min((view.width - 40) / W, (view.height - 110) / H);
    return { x: (view.width - W * k) / 2, y: Math.max(50, (view.height - H * k) / 2 - 20), k };
  };

  function update(dtMs: number, input: InputFrame): void {
    now += dtMs;
    if (over) return;
    if (visit) return visit.update(dtMs, input);
    controls.place(view.width, view.height);
    controls.read(input, { bomb: false, pet: false });
    const cmd = controls.take();
    const dt = dtMs / 1000;
    for (let i = 0; i < mist.length; i++)
      if (mist[i]! > 0 && open(i % SEA_COLS, Math.floor(i / SEA_COLS)))
        mist[i] = Math.max(0, mist[i]! - dt * 1.6);
    whale.a += dt * 0.22;
    const wx = 1500 + Math.cos(whale.a) * 560;
    whale.face = wx >= whale.x ? 1 : -1;
    whale.x = wx;
    whale.y = 1700 + Math.sin(whale.a * 2) * 170;
    notes = notes.filter((n) => now - n.at < 1900);
    const { tap } = controls;
    if (tap) {
      const m = mapBox();
      if (big || (tap.x > m.x - 10 && tap.y < m.y + H * m.k + 10)) {
        big = !big;
        cue('tap');
        return;
      }
    }
    if (cmd.throw) big = !big;
    if (big) return;
    const isle = near();
    if ((cmd.attackPressed || cmd.eat) && isle) return land(isle);
    if (cmd.eat) return finish();
    if (tap) {
      const c = cam();
      target = { x: c.x + tap.x, y: c.y + tap.y };
      // 섬을 바로 누르면 곁까지 가서 내린다
      if (isle && Math.hypot(target.x - isle.x, target.y - (isle.y - 40)) < 90) return land(isle);
    }
    steer(dt, { x: cmd.moveX, y: cmd.moveY, boost: cmd.dash });
    cargo?.update(dt, now, me);
    clearAround();
    if (!cargo) fly(dt);
    for (const s of isles) {
      if (spied.has(s.def.id) || Math.hypot(s.x - me.x, s.y - me.y) > SIGHT + 40) continue;
      spied.add(s.def.id);
      cue('bell');
      say(label('spy'), me.x, me.y - 84, '#d9480f');
    }
    if (now - (wake.at(-1)?.at ?? 0) > 60) wake.push({ x: me.x, y: me.y + 12, at: now });
    while (wake[0] && now - wake[0].at > 1100) wake.shift();
  }

  // ── 그림 ────────────────────────────────────────────

  let puff: HTMLCanvasElement | null = null;
  function puffCanvas() {
    if (puff) return puff;
    puff = document.createElement('canvas');
    puff.width = puff.height = 128;
    const c = puff.getContext('2d')!;
    const l = c.createRadialGradient(64, 64, 20, 64, 64, 64);
    l.addColorStop(0, 'rgba(228,238,243,1)');
    l.addColorStop(0.6, 'rgba(228,238,243,0.92)');
    l.addColorStop(1, 'rgba(228,238,243,0)');
    c.fillStyle = l;
    c.fillRect(0, 0, 128, 128);
    return puff;
  }

  function drawSea(g: Ctx, c: Point) {
    const { width: w, height: h } = view;
    g.fillStyle = '#3f97bd';
    g.fillRect(0, 0, w, h);
    const t = calm ? 0 : now;
    // 물결: 바다에 붙어 있고 저마다 살랑인다
    const step = 74;
    for (let y = Math.floor(c.y / step) * step; y < c.y + h + step; y += step)
      for (let x = Math.floor(c.x / step) * step; x < c.x + w + step; x += step) {
        const n = Math.abs(Math.sin(x * 12.9 + y * 78.2) * 43758) % 1;
        const px = x + n * 60 - c.x + Math.sin(t / 900 + n * 9) * 6;
        const py = y + ((n * 7) % 1) * 60 - c.y;
        g.strokeStyle = n > 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(20,80,120,0.28)';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(px, py, 9, 3.6, 5.8);
        g.arc(px + 16, py, 9, 3.6, 5.8);
        g.stroke();
      }
  }

  function render(g: Ctx, stage: StageView) {
    view = stage;
    if (visit) return visit.render(g, stage);
    const { width: w, height: h } = stage;
    const c = cam();
    drawSea(g, c);
    g.save();
    g.translate(-c.x, -c.y);
    const seen = (p: Point, pad = 170) =>
      p.x > c.x - pad && p.x < c.x + w + pad && p.y > c.y - pad && p.y < c.y + h + pad;
    const t = calm ? 0 : now;
    // 뭍
    g.fillStyle = '#e6d3a1';
    g.fillRect(-200, -200, W + 400, 300);
    g.fillStyle = 'rgba(255,255,255,0.6)';
    for (let x = Math.floor(c.x / 60) * 60; x < c.x + w + 60; x += 60) {
      g.beginPath();
      g.ellipse(x, 100, 40, 9 + Math.sin(t / 700 + x) * 3, 0, 0, 7);
      g.fill();
    }
    for (let x = 60; x < W; x += 170)
      if (Math.abs(x - HARBOR.x) > 90 && seen({ x, y: 40 })) emojiAt(g, '🌲', x, 40, 44);
    g.save();
    g.translate(HARBOR.x, HARBOR.y);
    drawPier(g);
    g.restore();
    textAt(g, label('harbor'), HARBOR.x, HARBOR.y - 62, 17, '#7a4a20');
    for (const s of winds) if (seen(s, s.len)) drawWind(g, s, t);
    for (const s of SWIRLS) if (seen(s)) drawSwirl(g, s, t);
    for (const [i, p] of wake.entries()) {
      if (i === 0) continue;
      const q = 1 - (now - p.at) / 1100;
      g.strokeStyle = `rgba(255,255,255,${(q * 0.6).toFixed(3)})`;
      g.lineWidth = 3 + (1 - q) * 20;
      g.beginPath();
      g.moveTo(wake[i - 1]!.x, wake[i - 1]!.y);
      g.lineTo(p.x, p.y);
      g.stroke();
    }
    const things = [
      ...rocks.map((r) => ({ y: r.y, x: r.x, draw: () => drawRock(g, r.r, t + r.x) })),
      ...isles.map((s) => ({
        x: s.x,
        y: s.y,
        draw: () => drawIsle(g, s.def.id, { now: t, won: s.won }),
      })),
      { x: whale.x, y: whale.y, draw: () => drawWhale(g, t, whale.face) },
      {
        x: me.x,
        y: me.y,
        draw: () => {
          const q = (now - me.spin) / 900;
          g.translate(0, Math.sin(t / 420) * 2.5);
          drawBoat(g, {
            face: me.face,
            tilt: me.tilt * me.face * 0.6 + Math.sin(t / 600) * 0.03,
            sail: now < gustUntil ? 1 : 0.35,
            spin: q < 1 && !calm ? q * 12.56 : 0,
          });
        },
      },
    ];
    for (const o of things.filter((x) => seen(x)).sort((a, b) => a.y - b.y)) {
      g.save();
      g.translate(o.x, o.y);
      o.draw();
      g.restore();
    }
    drawFog(g, c, t);
    if (cargo && goal) cargo.draw(g, now, calm, me, goal);
    for (const s of isles)
      if (seen(s) && spied.has(s.def.id)) {
        const name = s.open ? `${s.won ? '⭐ ' : ''}${s.def.name}` : '?';
        textAt(g, name, s.x, s.y + 46, s.open ? 18 : 28, s.open ? '#1c5d8c' : '#d9480f');
      }
    if (flock)
      for (const [dx, dy] of [
        [0, 0],
        [-34, 22],
        [-30, -26],
        [-66, 40],
      ] as const)
        gull(
          g,
          flock.x + dx * Math.sign(flock.vx || 1),
          flock.y + dy,
          1.2,
          Math.sin(now / 130 + dy),
          Math.sign(flock.vx || 1),
        );
    for (const n of notes) {
      const q = (now - n.at) / 1900;
      g.globalAlpha = Math.min(1, 2.4 - q * 2.4);
      textAt(g, n.text, n.x, n.y - q * 24, 19, n.color);
    }
    g.globalAlpha = 1;
    g.restore();
    paintHud(g);
  }

  function drawFog(g: Ctx, c: Point, t: number) {
    const img = puffCanvas();
    const col = Math.floor(c.x / CELL);
    const row = Math.floor(c.y / CELL);
    for (let r = row - 1; r <= row + view.height / CELL + 2; r++)
      for (let k = col - 1; k <= col + view.width / CELL + 2; k++) {
        // 바다 끝은 늘 안개다. 뭍 쪽은 맑다
        const inside = r >= 0 && k >= 0 && r < SEA_ROWS && k < SEA_COLS;
        const a = r < 1 ? 0 : inside ? mist[r * SEA_COLS + k]! : 1;
        if (a <= 0) continue;
        g.globalAlpha = a;
        const sway = Math.sin(t / 1600 + k * 1.7 + r * 2.3) * 7;
        g.drawImage(img, (k + 0.5) * CELL - 105 + sway, (r + 0.5) * CELL - 105, 210, 210);
      }
    g.globalAlpha = 1;
  }

  function drawMap(g: Ctx) {
    const { x, y, k } = mapBox();
    if (big) {
      g.fillStyle = 'rgba(18,40,58,0.6)';
      g.fillRect(0, 0, view.width, view.height);
    }
    g.fillStyle = '#f2e2bb';
    g.strokeStyle = '#8a6a42';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x - 6, y - 6, W * k + 12, H * k + 12, 8);
    g.fill();
    g.stroke();
    const s = CELL * k;
    g.fillStyle = '#8cc3d6';
    for (let r = 1; r < SEA_ROWS; r++)
      for (let c = 0; c < SEA_COLS; c++)
        if (open(c, r)) g.fillRect(x + c * s, y + r * s, s + 0.6, s + 0.6);
    g.fillStyle = '#c9a866';
    g.fillRect(x, y, W * k, s);
    if (big)
      for (const l of winds) {
        g.save();
        g.translate(x + l.x * k, y + l.y * k);
        g.rotate(l.a);
        g.strokeStyle = 'rgba(255,255,255,0.95)';
        g.lineWidth = 4;
        const half = (l.len * k) / 2;
        g.beginPath();
        g.moveTo(-half, 0);
        g.lineTo(half, 0);
        g.moveTo(half - 8, -7);
        g.lineTo(half, 0);
        g.lineTo(half - 8, 7);
        g.stroke();
        g.restore();
      }
    cargo?.drawMap(g, x, y, k, big);
    if (cargo && goal) {
      g.strokeStyle = '#e8590c';
      g.lineWidth = big ? 4 : 2;
      g.beginPath();
      g.arc(x + goal.x * k, y + goal.y * k, big ? 21 : 8, 0, 7);
      g.stroke();
    }
    if (big) {
      textAt(g, label(plan.ebb ? 'ebb' : 'flood'), view.width / 2, y - 24, 16, '#ffffff', false);
      const foot = y + H * k + 26;
      if (cargo) textAt(g, label('route'), view.width / 2, foot, 15, '#ffe8a3', false);
      textAt(g, label('fold'), view.width / 2, foot + (cargo ? 24 : 0), 14, '#ffffff', false);
    }
    for (const i of isles) {
      const [px, py] = [x + i.x * k, y + i.y * k];
      if (i.open) {
        emojiAt(g, i.def.emoji, px, py, big ? 26 : 13);
        if (big) textAt(g, `${i.won ? '⭐' : ''}${i.def.name}`, px, py + 22, 13, '#5a3420');
      } else if (spied.has(i.def.id)) textAt(g, '?', px, py, big ? 24 : 13, '#d9480f');
    }
    disc(g, x + me.x * k, y + me.y * k, big ? 7 : 3.5, '#e03131');
  }

  function paintHud(g: Ctx) {
    if (!big) {
      g.fillStyle = 'rgba(24,52,78,0.62)';
      g.beginPath();
      g.roundRect(10, 10, 92, 32, 16);
      g.fill();
      textAt(g, `🏝️ ${found()}/${isles.length}`, 56, 27, 16, '#fff', false);
      if (cargo && goal) cargo.drawHud(g, goal.def.name, now);
      if (now < 6000 && found() < 3) {
        g.globalAlpha = Math.min(1, (6000 - now) / 500);
        g.fillStyle = 'rgba(24,52,78,0.66)';
        g.beginPath();
        g.roundRect(view.width / 2 - 130, 116, 260, 32, 14);
        g.fill();
        textAt(g, label('hint'), view.width / 2, 133, 15, '#fff', false);
        g.globalAlpha = 1;
      }
      controls.draw(g, {
        attack: {
          on: near() !== null,
          title: label(cargo && near() === goal ? 'unload' : 'land'),
        },
        dash: { on: wind >= 0.34, title: label('boost'), energy: wind },
        throw: { on: true, title: label('map') },
        eat: { on: true, title: label('home'), color: '#7a5c2e' },
      });
    }
    drawMap(g);
  }

  return {
    update,
    render,
    currentResult: () => {
      keepFog();
      return { found: found(), delivered };
    },
    inspect: () => ({
      at: { x: me.x, y: me.y },
      big,
      near: near()?.def.id ?? null,
      found: found(),
      visit: visit?.inspect() ?? null,
      cargo: cargo?.inspect() ?? null,
      stage: { ...view },
      isles: isles.map((s) => ({ id: s.def.id, x: s.x, y: s.y, open: s.open })),
    }),
  };
}

function drawWind(g: Ctx, s: (typeof LANES)[number], t: number) {
  g.save();
  g.translate(s.x, s.y);
  g.rotate(s.a);
  g.fillStyle = 'rgba(190,235,250,0.2)';
  g.beginPath();
  g.roundRect(-s.len / 2, -WIND_W, s.len, WIND_W * 2, WIND_W);
  g.fill();
  g.lineWidth = 4;
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const q = (i / 9 + t / 2600) % 1;
    const x = (q - 0.5) * (s.len - 40);
    const y = ((i * 37) % 90) - 45;
    g.strokeStyle = `rgba(255,255,255,${(Math.sin(q * Math.PI) * 0.8).toFixed(3)})`;
    g.beginPath();
    g.moveTo(x - 34, y);
    g.lineTo(x, y);
    g.moveTo(x - 9, y - 7);
    g.lineTo(x, y);
    g.lineTo(x - 9, y + 7);
    g.stroke();
  }
  g.restore();
}
function drawSwirl(g: Ctx, s: Point, t: number) {
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 3.5;
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.ellipse(s.x, s.y, 14 + k * 15, 7 + k * 8, 0, t / 380 + k * 2, t / 380 + k * 2 + 4.2);
    g.stroke();
  }
}

export const sailMinigame = defineMinigame<SailPlan, SailResult>('sail', createSailScene, {
  pad: true,
});
