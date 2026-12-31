/** 졸개의 움직임과 덤비는 차례표(M9-97). 한꺼번에 덤비는 것은 넷: 가까이 셋, 멀리 하나 */
import type { Rng } from '../../core/rng';
import { stepBear } from './bear';
import { stepBat } from './bat';
import { roll } from './bowl';
import { stepBoss } from './boss';
import { bank, bankSpin, CAVE, carom } from './cave';
import { stepSmelt } from './smelt';
import { inReach, nextStep } from './dens';
import {
  addFire,
  addMob,
  apart,
  clampX,
  clampY,
  fell,
  FLAT_MS,
  gap,
  HOLES,
  hurtMe,
  KINDS,
  myR,
  near,
  POP,
  ROOM,
  smite,
  standing,
  TAU,
  toward,
  type Horde,
  type Kind,
  type Mob,
  type Shot,
} from './horde';
import { drown, onMine, settle, stepHop, thinOut } from './ice';
import { surface } from './iceRooms';
import { feed } from '../soul/yard';
import { slide } from './lands';
import { strike } from './me';

export const TURNS = { every: 260 } as const;
const isFar = (k: Kind) => k === 'dart' || k === 'spit';
const fights = (k: Kind) => k !== 'drum' && k !== 'pop' && k !== 'gold' && k !== 'boss';
/** 덥석과 집게가 닿는 거리(몸 가운데에서), 부채꼴의 반 */
export const BITE = { half: Math.PI / 3 } as const;
export const biteOf = (k: Kind) => (k === 'tote' ? 54 : k === 'shell' ? 46 : 40);
/** 날쌘이가 스치는 길 */
export const LANE = { long: 300, wide: 12, speed: 340 } as const;
const SPIT = { far: 260, speed: 140, r: 7 } as const;
const HURT = 5;
const DRUM = { near: 200, haste: 1.5, raise: 6000 } as const;
const GO_MS = 2600;
const SPIN_MS = 2000;
/** 팽이 방에서는 끝없이 돈다 */
const tops = (h: Horde) => h.den?.id === 'tops';
/** 날아가는 몸이 이웃에 닿았는지 볼 거리 */
const TOUCH = 34;

/** 구멍에서 0.25초에 하나씩 나온다 */
export function spawn(h: Horde, rng: Rng): void {
  const alive = h.mobs.filter((m) => m.mode !== 'flat').length;
  const next = h.waves[0];
  if (next && h.queue.length === 0 && alive <= next.when) {
    h.queue.push(...next.kinds);
    h.waves.shift();
  }
  if (h.queue.length === 0 || h.t < h.spawnAt || alive >= h.cap) return;
  if (h.floe) return surface(h, rng);
  if (h.yard?.room === 0) return feed(h, rng);
  // 떼로 들어오는 방은 구멍 여럿에서 한꺼번에
  const { den } = h;
  const gates = den?.gates ?? HOLES;
  if (gates.length === 0) return;
  const many = den ? 1 : h.queue.length > 24 ? 3 : h.queue.length > 8 ? 2 : 1;
  for (let i = 0; i < many && h.queue.length > 0; i++) {
    const at = gates[(h.nextId + i) % gates.length]!;
    addMob(
      h,
      h.queue.shift()!,
      { x: at.x + rng.range(-14, 14), y: at.y + rng.range(-14, 14) },
      rng,
    );
  }
  h.spawnAt = h.t + (den?.every ?? 250);
}

function giveTurns(h: Horde): void {
  if (h.tame || h.over || h.t < h.turnAt) return;
  let [close, far] = [0, 0];
  for (const m of h.mobs) if (h.turns.has(m.id)) isFar(m.kind) ? far++ : close++;
  let best: Mob | null = null;
  let least = Infinity;
  for (const m of h.mobs) {
    if (m.mode !== 'ring' || !fights(m.kind) || m.rest > h.t || !inReach(h, m)) continue;
    if (isFar(m.kind) ? far >= h.seats.far : close >= h.seats.near) continue;
    const d = gap(m, h.me);
    if (d < least) [best, least] = [m, d];
  }
  if (!best) return;
  h.turns.add(best.id);
  best.mode = 'go';
  best.until = h.t + GO_MS;
  h.turnAt = h.t + TURNS.every;
}

const endTurn = (h: Horde, m: Mob, rng: Rng) => {
  h.turns.delete(m.id);
  m.mode = 'ring';
  m.rest = h.t + 1200 + rng.next() * 900;
};

/** 그 점으로 걷는다. 닿았으면 참 */
function walk(h: Horde, m: Mob, x: number, y: number, speed: number, dt: number): boolean {
  ({ x, y } = nextStep(h, m, { x, y }));
  const d = Math.hypot(x - m.x, y - m.y);
  const step = (speed * dt) / 1000;
  if (d <= step + 1) return true;
  m.x += ((x - m.x) / d) * step;
  m.y += ((y - m.y) / d) * step;
  m.moving = true;
  return false;
}

function warn(h: Horde, m: Mob): void {
  m.mode = 'wind';
  m.until = h.t + KINDS[m.kind].wind;
  m.dir = toward(m, h.me);
  // 쿵이는 지금 내가 선 자리를 찍는다
  m.aim = m.kind === 'thud' ? { x: h.me.x, y: h.me.y, dir: m.dir } : { x: m.x, y: m.y, dir: m.dir };
  h.events.push({ type: 'warn', kind: m.kind, x: m.x, y: m.y });
}

/** 배밀이가 미끄러지는 길, 쿵이가 찍는 자리 */
export const CHARGE = {
  belly: { near: 220, speed: 330, ms: 1100, wide: 14 },
  thud: { near: 150, r: 54, fall: 280, hurt: 10 },
} as const;
/** 덤빌 자리까지 다가간다 */
function go(h: Horde, m: Mob, speed: number, rng: Rng, dt: number): void {
  const { me } = h;
  const d = gap(m, me);
  m.dir = toward(m, me);
  if (h.t > m.until) return endTurn(h, m, rng);
  if (m.kind === 'dart') return warn(h, m);
  if (m.kind === 'spit') {
    if (d < SPIT.far) return warn(h, m);
  } else if (m.kind === 'belly' || m.kind === 'thud') {
    // 다른 판에서는 안 덤빈다: 저 혼자 물로 뛰어들지 않게
    if (d < CHARGE[m.kind].near && onMine(h, m)) return warn(h, m);
  } else if (d < (m.kind === 'tote' ? 42 : m.kind === 'shell' ? 36 : 31) + myR(h) - 13)
    return warn(h, m);
  walk(h, m, me.x, me.y, speed * 1.35, dt);
}

/** 예고가 끝나 덤비는 순간 */
function act(h: Horde, m: Mob): void {
  const { me } = h;
  m.mode = 'act';
  if (m.kind === 'dart') {
    m.until = h.t + (LANE.long / LANE.speed) * 1000;
    return;
  }
  if (m.kind === 'belly' || m.kind === 'thud') {
    m.until = h.t + (m.kind === 'belly' ? CHARGE.belly.ms : CHARGE.thud.fall);
    if (m.kind === 'thud') m.hopAt = h.t - 100;
    return;
  }
  m.until = h.t + 200;
  if (m.kind === 'spit') {
    const { dir } = m.aim;
    h.shots.push({
      kind: 'spit',
      x: m.x + Math.cos(dir) * 14,
      y: m.y + Math.sin(dir) * 14,
      vx: Math.cos(dir) * SPIT.speed,
      vy: Math.sin(dir) * SPIT.speed,
      until: h.t + 4000,
      skips: 0,
      hit: new Set(),
      by: m.id,
    });
    h.events.push({ type: 'spit' });
    return;
  }
  const reach = biteOf(m.kind);
  if (gap(m.aim, me) < reach + myR(h) * 0.6 && apart(toward(m.aim, me), m.aim.dir) < BITE.half)
    hurtMe(h, HURT * (m.kind === 'tote' ? 1.5 : 1), m, me);
}

/** 뻥! 둘레의 졸개를 모두 날린다 */
function explode(h: Horde, m: Mob): void {
  h.pops = { n: h.t - h.pops.at < 1000 ? h.pops.n + 1 : 1, at: h.t };
  const at = { x: m.x, y: m.y };
  h.events.push({ type: 'pop', ...at, nth: h.pops.n });
  const { mine } = m;
  if (mine) Object.assign(m, { fuse: 0, mine: false });
  else fell(h, m, 'flat', 1);
  const ids = near(h, at, POP.r)
    .filter((o) => mine || o.id !== m.id)
    .map((o) => o.id);
  smite(h, ids, 1, { dir: (o) => toward(at, o), speed: 520 }, { by: 'pop', from: at });
  if (!mine && gap(at, h.me) < POP.r + myR(h) * 0.5)
    // 버섯밭에서는 줄줄이 터지니 절반만 다친다
    hurtMe(h, POP.hurt * (h.den?.id === 'shrooms' ? 0.5 : 1), m, at);
}

function fly(h: Horde, m: Mob, dt: number): void {
  const b = m.ball!;
  const others = near(h, m, TOUCH)
    .filter((o) => o.id !== m.id && o.mode !== 'flat' && o.mode !== 'fly' && o.mode !== 'tied')
    .map((o) => ({ id: o.id, x: o.x, y: o.y, r: KINDS[o.kind].r + 5 }));
  const icy = slide(h, m, dt);
  const going = roll(
    b,
    m,
    others,
    dt,
    (id, next) => {
      const dir = Math.atan2(next.vy, next.vx);
      smite(h, [id], 1, { dir: () => dir, speed: 0 }, { by: 'ball', from: m, ball: next });
      if (h.powers.has('ember')) addFire(h, m, h.gifts.ember, 1500);
    },
    (h.powers.has('fist') ? 3 : 2) + (icy ? 1 : 0),
  );
  if (h.floe?.cave) bank(h, m, b);
  else if (h.floe && drown(h, m)) return;
  const { r } = KINDS[m.kind];
  const [x, y] = [clampX(m.x, r), clampY(m.y, r)];
  const crash = (x !== m.x || y !== m.y) && Math.hypot(b.vx, b.vy) * (1 - b.age / 500) > 90;
  if (crash) {
    m.hp -= h.might;
    const dir = Math.atan2(m.y - y, m.x - x);
    h.events.push({ type: 'wall', x: x + Math.cos(dir) * r, y: y + Math.sin(dir) * r, dir });
  }
  [m.x, m.y] = [x, y];
  if (going && !crash) return;
  m.ball = null;
  if (m.kind === 'pop') m.mode = 'fuse';
  else if (m.kind === 'shell' && (!m.spun || tops(h))) {
    // 뒤집혀 돌면서 미끄러진다. 쓰러진 것은 한 번만
    m.spun = m.hp <= 0 || tops(h);
    m.mode = 'spin';
    m.until = h.t + SPIN_MS;
    const a = crash ? toward(m, { x: ROOM.w / 2, y: ROOM.h / 2 }) : Math.atan2(b.vy, b.vx);
    const v = tops(h) ? 270 : h.floe?.cave ? CAVE.spin : 150;
    [m.kx, m.ky] = [Math.cos(a) * v, Math.sin(a) * v];
    m.trod = 0;
  } else if (m.hp <= 0) fell(h, m, 'flat', FLAT_MS);
  else {
    m.mode = 'stun';
    m.until = h.t + 520;
  }
}

function spin(h: Horde, m: Mob, dt: number): void {
  m.x += (m.kx * dt) / 1000;
  m.y += (m.ky * dt) / 1000;
  const { r } = KINDS.shell;
  if (h.floe?.cave) bankSpin(h, m);
  if (m.x !== clampX(m.x, r)) m.kx *= -1;
  if (m.y !== clampY(m.y, r)) m.ky *= -1;
  [m.x, m.y] = [clampX(m.x, r), clampY(m.y, r)];
  const slow = tops(h) ? 1 : Math.pow(0.55, dt / 1000);
  m.kx *= slow;
  m.ky *= slow;
  if (h.t > m.trod) {
    const hit = near(h, m, r + 6).filter((o) => o.id !== m.id && standing(o) && o.mode !== 'spin');
    if (hit.length > 0) {
      const ids = hit.map((o) => o.id);
      smite(h, ids, 1, { dir: (o) => toward(m, o), speed: 340 }, { by: 'ball', from: m });
      m.trod = h.t + 120;
    }
  }
  if (h.t < m.until || tops(h)) return;
  if (m.hp <= 0) fell(h, m, 'flat', FLAT_MS);
  else m.mode = 'ring';
  m.kx = m.ky = 0;
}

/** 나를 둘러싸고 폴짝거린다. 저마다 자리가 하나씩 */
function ring(h: Horde, m: Mob, speed: number, rng: Rng, dt: number): void {
  const { me } = h;
  if (h.t > m.shift) {
    m.shift = h.t + 800;
    m.slot = toward(me, m) + rng.range(-0.35, 0.35);
  }
  const far = m.far + myR(h) - 13;
  const to = {
    x: clampX(me.x + Math.cos(m.slot) * far, 14),
    y: clampY(me.y + Math.sin(m.slot) * far, 14),
  };
  const off = Math.hypot(to.x - m.x, to.y - m.y);
  if (off > 6) walk(h, m, to.x, to.y, off > 60 ? speed : speed * 0.5, dt);
  m.dir = toward(m, me);
}

/** 금딱지: 1.4초 달아나고 0.9초 헐떡인다. 구석에 몰리면 갈 데가 없다 */
const FLEE = { run: 1400, all: 2300, near: 230 } as const;
function flee(h: Horde, m: Mob, speed: number, dt: number): void {
  const { me } = h;
  if (m.mode === 'come' && m.x > 60 && m.x < 500 && m.y > 60 && m.y < 460) m.mode = 'ring';
  const pant = (h.t + m.id * 311) % FLEE.all > FLEE.run;
  if (pant || gap(m, me) > FLEE.near) return;
  let [best, most] = [m.dir, -1e9];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const p = { x: clampX(m.x + Math.cos(a) * 70, 16), y: clampY(m.y + Math.sin(a) * 70, 16) };
    const score = gap(p, me) - apart(a, m.dir) * 12;
    if (score > most) [best, most] = [a, score];
  }
  m.dir = best;
  m.x = clampX(m.x + (Math.cos(best) * speed * dt) / 1000, 14);
  m.y = clampY(m.y + (Math.sin(best) * speed * dt) / 1000, 14);
  m.moving = true;
}

/** 벌에 쏘인 놈: 뛰어다니며 부딪히는 놈을 날린다. 저도 지치면 비틀거린다 */
function amok(h: Horde, m: Mob, dt: number): void {
  const { r } = KINDS[m.kind];
  m.x += (m.kx * dt) / 1000;
  m.y += (m.ky * dt) / 1000;
  if (m.x !== clampX(m.x, r)) m.kx *= -1;
  if (m.y !== clampY(m.y, r)) m.ky *= -1;
  [m.x, m.y] = [clampX(m.x, r), clampY(m.y, r)];
  m.dir = Math.atan2(m.ky, m.kx);
  m.moving = true;
  if (h.t > m.trod) {
    const hit = near(h, m, r + 8).filter((o) => o.id !== m.id && standing(o) && o.mode !== 'amok');
    if (hit.length > 0) {
      m.trod = h.t + 160;
      const ids = hit.map((o) => o.id);
      smite(h, ids, 1, { dir: (o) => toward(m, o), speed: 420 }, { by: 'ball', from: m });
    }
  }
  if (h.t < m.until) return;
  m.kx = m.ky = 0;
  if (m.hp <= 0) return fell(h, m, 'down', 600);
  m.mode = 'stun';
  m.until = h.t + 700;
}
/** 어둠 속: 가장 가까운 저희를 나로 안다 */
function dark(h: Horde, m: Mob, speed: number, dt: number): void {
  if (h.t >= m.until) {
    m.mode = 'stun';
    m.until = h.t + 500;
    return;
  }
  const foe = near(h, m, 120)
    .filter((o) => o.id !== m.id && standing(o))
    .sort((a, b) => gap(a, m) - gap(b, m))[0];
  if (!foe) return;
  m.dir = toward(m, foe);
  if (gap(m, foe) > KINDS[m.kind].r + KINDS[foe.kind].r + 4)
    walk(h, m, foe.x, foe.y, speed * 1.5, dt);
  else if (h.t > m.trod) {
    m.trod = h.t + 600;
    const { dir } = m;
    smite(h, [foe.id], 1, { dir: () => dir, speed: 330 }, { by: 'ball', from: m });
  }
}

/** 얼음에서만 나오는 둘이 덤비는 동안. 비키면 배밀이는 제가 빠진다 */
function lunge(h: Horde, m: Mob, rng: Rng, dt: number): void {
  const { me } = h;
  if (m.kind === 'belly') {
    m.x += (Math.cos(m.aim.dir) * CHARGE.belly.speed * dt) / 1000;
    m.y += (Math.sin(m.aim.dir) * CHARGE.belly.speed * dt) / 1000;
    m.moving = true;
    if (gap(m, me) < CHARGE.belly.wide + myR(h)) hurtMe(h, HURT + 2, m, me);
    if (drown(h, m)) return;
    if (h.t >= m.until) endTurn(h, m, rng);
    return;
  }
  const { fall, r, hurt } = CHARGE.thud;
  const q = Math.min(1, Math.max(0, 1 - (m.until - h.t) / fall));
  m.x += (m.aim.x - m.x) * q;
  m.y += (m.aim.y - m.y) * q;
  if (h.t < m.until) return;
  h.events.push({ type: 'stomp', x: m.x, y: m.y });
  if (gap(m, me) < r + myR(h) * 0.4) hurtMe(h, hurt, m, me);
  for (const o of near(h, m, r)) if (o.id !== m.id && standing(o)) o.hopAt = h.t;
  thinOut(h, m);
  endTurn(h, m, rng);
  m.rest = h.t + 2600;
}

function stepMob(h: Horde, m: Mob, rng: Rng, dt: number): void {
  if (m.kind === 'boss') {
    if (h.floe?.cave) return stepBat(h, m, rng, dt);
    if (h.floe?.smelt) return stepSmelt(h, m, rng, dt);
    return h.floe ? stepBear(h, m, rng, dt) : stepBoss(h, m, rng, dt);
  }
  const drummed =
    m.kind !== 'drum' &&
    h.mobs.some((o) => o.kind === 'drum' && standing(o) && gap(o, m) < DRUM.near);
  const speed = KINDS[m.kind].speed * (drummed ? DRUM.haste : 1);
  m.moving = false;
  if (m.fuse > 0 && h.t >= m.fuse && m.mode !== 'flat') return explode(h, m);
  if (m.fire > h.t && h.t > m.fireTick) {
    m.fireTick = h.t + 500;
    smite(h, [m.id], 1, null, { by: 'fire' });
  }
  if (m.kx || m.ky) {
    if (m.mode !== 'spin' && m.mode !== 'fly' && m.mode !== 'amok' && m.mode !== 'hop') {
      m.x += (m.kx * dt) / 1000;
      m.y += (m.ky * dt) / 1000;
      const slow = Math.pow(0.0003, dt / 1000);
      m.kx *= slow;
      m.ky *= slow;
      if (Math.hypot(m.kx, m.ky) < 6) m.kx = m.ky = 0;
      if (h.floe && drown(h, m)) return;
    }
  }
  if (m.kind === 'gold' && (m.mode === 'come' || m.mode === 'ring')) return flee(h, m, speed, dt);
  switch (m.mode) {
    case 'come':
      if (gap(m, h.me) < m.far + 30) m.mode = 'ring';
      walk(h, m, h.me.x, h.me.y, speed, dt);
      m.dir = toward(m, h.me);
      break;
    case 'ring':
      ring(h, m, speed, rng, dt);
      break;
    case 'go':
      go(h, m, speed, rng, dt);
      break;
    case 'wind':
      if (h.t >= m.until) act(h, m);
      break;
    case 'act':
      if (m.kind === 'dart') {
        m.x = clampX(m.x + (Math.cos(m.aim.dir) * LANE.speed * dt) / 1000, 11);
        m.y = clampY(m.y + (Math.sin(m.aim.dir) * LANE.speed * dt) / 1000, 11);
        m.moving = true;
        if (h.floe) drown(h, m);
        if (gap(m, h.me) < LANE.wide + myR(h)) hurtMe(h, HURT, m, h.me);
      }
      if (m.kind === 'belly' || m.kind === 'thud') return lunge(h, m, rng, dt);
      if (h.t >= m.until) endTurn(h, m, rng);
      break;
    case 'hop':
      stepHop(h, m);
      break;
    case 'fly':
      fly(h, m, dt);
      break;
    case 'spin':
      spin(h, m, dt);
      break;
    case 'stun':
      if (h.t >= m.until) m.mode = 'ring';
      break;
    case 'down':
      if (h.t >= m.until) fell(h, m, 'flat', FLAT_MS);
      break;
    case 'held':
      if (h.t < m.until) break;
      // 물길에 쓸려 온 것은 물이 마르면 눕는다
      if (h.soul && m.hp <= 0) fell(h, m, 'down', 500);
      else m.mode = 'ring';
      break;
    case 'amok':
      amok(h, m, dt);
      break;
    case 'dark':
      dark(h, m, speed, dt);
      break;
    default:
      break;
  }
}

const GROUND = new Set([
  'come',
  'ring',
  'go',
  'wind',
  'stun',
  'fuse',
  'herd',
  'down',
  'act',
  'amok',
  'dark',
]);
/** 졸개끼리는 반지름의 0.8배까지 겹친다. 나와 펫에게서는 비켜선다 */
function separate(h: Horde): void {
  for (const m of h.mobs) {
    if (!GROUND.has(m.mode)) continue;
    const { r } = KINDS[m.kind];
    const tight = m.mode === 'herd' || (m.mode === 'stun' && m.until > h.t + 520) ? 0.62 : 0.8;
    for (const o of near(h, m, r)) {
      if (o.id <= m.id || !GROUND.has(o.mode)) continue;
      const least = (r + KINDS[o.kind].r) * tight;
      const d = gap(m, o);
      if (d >= least) continue;
      const a = d < 0.01 ? (m.id * 2.4) % TAU : toward(m, o);
      const push = (least - d) / 2;
      const [heavy, light] = m.kind === 'boss' ? [0, 2] : o.kind === 'boss' ? [2, 0] : [1, 1];
      m.x -= Math.cos(a) * push * heavy;
      m.y -= Math.sin(a) * push * heavy;
      o.x += Math.cos(a) * push * light;
      o.y += Math.sin(a) * push * light;
    }
    if (m.kind !== 'boss' && m.mode !== 'down') {
      const shy = (p: { x: number; y: number }, least: number) => {
        const d = gap(m, p);
        if (d >= least || d < 0.01) return;
        m.x += ((m.x - p.x) / d) * (least - d);
        m.y += ((m.y - p.y) / d) * (least - d);
      };
      if (!h.me.dash) shy(h.me, r + myR(h) - 3);
      if (m.mode === 'ring' || m.mode === 'come') for (const p of h.pets) shy(p, r + 12);
    }
    // 얼음 위에서는 벽이 아니라 물이 둘레다(ice.ts의 settle)
    if (h.floe) continue;
    m.x = clampX(m.x, r);
    m.y = clampY(m.y, r);
  }
}

/** 북재비는 6초마다 쓰러진 꼬물이 하나를 일으킨다 */
function raise(h: Horde, rng: Rng): void {
  if (h.t < h.raiseAt || h.den) return;
  h.raiseAt = h.t + DRUM.raise;
  if (!h.mobs.some((m) => m.kind === 'drum' && standing(m))) return;
  const at = h.fallen.pop();
  if (!at) return;
  addMob(h, 'wrig', at, rng);
  h.events.push({ type: 'raise', ...at });
}

export function stepMobs(h: Horde, rng: Rng, dt: number): void {
  spawn(h, rng);
  raise(h, rng);
  giveTurns(h);
  // 죽은 차례는 비운다
  for (const id of h.turns) if (!h.mobs.some((m) => m.id === id)) h.turns.delete(id);
  for (const m of [...h.mobs]) stepMob(h, m, rng, dt);
  separate(h);
  if (h.floe) settle(h);
  h.mobs = h.mobs.filter((m) => m.mode !== 'flat' || h.t < m.until);
}

/** 화살이 나는 동안: 닿은 것을 꿰고, 다 꿰면 멎는다 */
function arrow(h: Horde, s: Shot): boolean {
  const hit = near(h, s, s.wide!).filter(
    (o) => !s.hit.has(o.id) && o.mode !== 'flat' && o.mode !== 'tied',
  );
  if (hit.length === 0) return true;
  for (const m of hit) s.hit.add(m.id);
  const dir = Math.atan2(s.vy, s.vx);
  const at = { x: s.x - Math.cos(dir) * 30, y: s.y - Math.sin(dir) * 30 };
  strike(h, hit, { at, dir, n: s.n!, k: s.hurt ?? 1, sure: false });
  s.skips -= hit.length;
  return s.skips >= 0;
}
/** 물빛 용 활: 꾹 당긴 화살은 되돌아오며 한 번 더 꿴다 */
function turnBack(h: Horde, s: Shot): boolean {
  if (s.n !== 0 || s.back || h.gifts.back <= 0) return false;
  s.back = true;
  [s.x, s.y] = [clampX(s.x, 5), clampY(s.y, 5)];
  s.hit.clear();
  s.hurt = (s.hurt ?? 1) * h.gifts.back;
  s.until = h.t + 800;
  [s.vx, s.vy] = [-s.vx, -s.vy];
  return true;
}

export function stepShots(h: Horde, dt: number): void {
  h.shots = h.shots.filter((s) => {
    s.x += (s.vx * dt) / 1000;
    s.y += (s.vy * dt) / 1000;
    const cave = h.floe?.cave && h.floe;
    // 동굴에서는 내 돌도 벽에 튕긴다
    if (cave && s.kind === 'stone') carom(cave, s, s, 4);
    const wall =
      (cave && gap(cave.plates[0]!, s) > cave.plates[0]!.r) ||
      s.x !== clampX(s.x, 4) ||
      s.y !== clampY(s.y, 4);
    if (h.t > s.until || wall) return s.kind === 'arrow' && turnBack(h, s);
    if (s.kind === 'spit') {
      if (gap(s, h.me) > SPIT.r + myR(h)) return true;
      if (h.me.dash) return true;
      hurtMe(h, s.hurt ?? HURT, h.mobs.find((m) => m.id === s.by) ?? null, h.me);
      return false;
    }
    if (s.kind === 'arrow') return arrow(h, s);
    const m = near(h, s, 8).find((o) => !s.hit.has(o.id) && o.mode !== 'flat' && o.mode !== 'down');
    if (!m) return true;
    s.hit.add(m.id);
    const from = { x: s.x - s.vx * 0.1, y: s.y - s.vy * 0.1 };
    smite(h, [m.id], 1, null, { by: 'me', from, light: true, k: h.gifts.stone });
    if (h.gifts.daze > 0 && m.kind !== 'boss' && m.mode === 'stun') m.until = h.t + h.gifts.daze;
    if (s.skips <= 0) return false;
    s.skips--;
    // 다음 놈에게 튕긴다
    const next = h.mobs
      .filter((o) => !s.hit.has(o.id) && standing(o))
      .sort((a, b) => gap(a, s) - gap(b, s))[0];
    if (!next || gap(next, s) > 200) return false;
    const [dir, v] = [toward(s, next), Math.hypot(s.vx, s.vy)];
    [s.vx, s.vy] = [Math.cos(dir) * v, Math.sin(dir) * v];
    return true;
  });
}

export function stepPools(h: Horde): void {
  h.pools = h.pools.filter((p) => {
    if (h.t > p.tick) {
      p.tick = h.t + 500;
      const ids = near(h, p, p.r)
        .filter(standing)
        .map((m) => m.id);
      smite(h, ids, 1, null, { by: 'fire', from: p });
    }
    return h.t < p.until;
  });
}
