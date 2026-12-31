/**
 * 메아리 박쥐(jobs/cave.md §2): 덮치기를 비키면 부리가 얼음에 박힌다. 그때 꾹 치면 보스가 공이 된다.
 * 예고는 모두 1초 이상이고, 칠 때와 피할 때가 겹치지 않는다
 */
import type { Rng } from '../../core/rng';
import type { Point } from '../../world/walk';
import { carom, MID, PILLAR, sweep, tell } from './cave';
import { addMob, apart, gap, hurtMe, myR, smite, TAU, toward, type Horde, type Mob } from './horde';
import { dry, keep, shoveMe } from './ice';

export type BatDo = 'fly' | 'hang' | 'stuck' | 'ball' | 'dizzy' | 'home' | 'swell' | 'cry';
export type BatTell =
  | 'hang'
  /** 박혔다(n: 1이면 나를 맞혔다, 2면 날아온 졸개에 맞아 떨어졌다) */
  | 'plunge'
  | 'launch'
  | 'bounce'
  | 'smash'
  | 'regrow'
  | 'dizzy'
  | 'swell'
  | 'cry'
  /** 벽이 되돌려 보내는 소리 */
  | 'again'
  | 'up'
  /** 누구야!(n: 몇째 말) */
  | 'who';
/** 둥근 소리. 벽에 튕겨 돌아온다. base: 틈 하나의 쪽 */
export interface Cry {
  at: number;
  inward: boolean;
  base: number;
  hit: boolean;
}
export interface Bat {
  does: BatDo;
  at: number;
  until: number;
  /** 지금까지 한 짓의 수. 셋째마다 운다 */
  turns: number;
  from: Point;
  spot: Point;
  slot: number;
  v: { vx: number; vy: number };
  /** 남은 튕김과, 이번 공이 튕긴 수 */
  left: number;
  bounced: number;
  relaunched: number;
  cries: Cry[];
  base: number;
  half: boolean;
  /** 그림에만: 어디에 부딪혀 찌그러졌나 */
  squash: { at: number; dir: number };
  readonly r: number;
  readonly speed: number;
  /** 지금 꾹 치면 날아가나 */
  ready: (t: number) => boolean;
}
export const BAT = {
  hp: 600,
  r: 36,
  fly: 1500,
  speed: 160,
  hang: 1100,
  reach: 54,
  hurt: 12,
  shove: 90,
  stuck: 2500,
  caught: 1400,
  kick: 640,
  bounces: 4,
  again: 2,
  most: 8,
  wall: 0.02,
  pillar: 0.06,
  dizzy: 1600,
  swell: 1000,
  wave: 190,
  gap: 0.5,
  gaps: 3,
  cryHurt: 8,
  echo: 900,
} as const;

export function startBat(h: Horde, rng: Rng): void {
  h.chief = {
    id: 'bat',
    name: '',
    emoji: '🦇',
    acts: ['leap'],
    hard: false,
    hp: BAT.hp,
    leaps: 0,
    shot: '',
  };
  const m = addMob(h, 'boss', { x: MID.x, y: 170 }, rng);
  m.hp = BAT.hp;
  const b: Bat = {
    does: 'fly',
    at: 0,
    until: 2400,
    turns: 0,
    from: { x: m.x, y: m.y },
    spot: { x: m.x, y: m.y },
    slot: -Math.PI / 2,
    v: { vx: 0, vy: 0 },
    left: 0,
    bounced: 0,
    relaunched: 0,
    cries: [],
    base: 0,
    half: false,
    squash: { at: -1e9, dir: 0 },
    r: BAT.r,
    speed: BAT.kick,
    ready: (t) => b.does === 'stuck' || (b.does === 'ball' && t - b.at > 250),
  };
  h.floe!.cave!.bat = b;
  h.nudge = (mob, dir, heavy) => launch(h, mob, b, dir, heavy);
}

/** 떠 있어서 몸에 안 막히는 동안 */
const ALOFT: ReadonlySet<BatDo> = new Set(['fly', 'hang', 'ball', 'home']);
const turn = (h: Horde, m: Mob, b: Bat, does: BatDo, ms: number): void => {
  b.does = does;
  b.at = h.t;
  b.until = h.t + ms;
  b.from = { x: m.x, y: m.y };
  m.aloft = ALOFT.has(does) ? Infinity : 0;
  m.mode = m.aloft ? 'hop' : 'ring';
  // 박혔거나 어질어질하면 두 배로 아프다
  m.flipped = does === 'stuck' || does === 'dizzy' ? b.until : 0;
};

/** 꾹 한 대: 박힌 것은 뽑혀 나가 튕긴다. 구르는 것을 또 치면 두 번 더 */
function launch(h: Horde, m: Mob, b: Bat, dir: number | null, heavy: boolean): void {
  if (h.over || !heavy || dir === null || !b.ready(h.t)) return;
  const again = b.does === 'ball';
  if (again) {
    if (b.bounced + b.left >= BAT.most) return;
    b.left = Math.min(BAT.most - b.bounced, b.left + BAT.again);
    b.relaunched++;
    b.at = h.t;
  } else {
    turn(h, m, b, 'ball', 6000);
    b.left = BAT.bounces;
    b.bounced = b.relaunched = 0;
  }
  b.v = { vx: Math.cos(dir) * BAT.kick, vy: Math.sin(dir) * BAT.kick };
  tell(h, 'launch', m, b.relaunched);
}
/** 벽 2%, 기둥 6%. 기둥은 와장창 */
function ball(h: Horde, m: Mob, b: Bat, dt: number): void {
  const c = h.floe!.cave!;
  m.x += (b.v.vx * dt) / 1000;
  m.y += (b.v.vy * dt) / 1000;
  const stood = c.pillars.filter((p) => p.back === 0);
  const hit = carom(h.floe!, m, b.v, BAT.r, stood);
  sweep(h, m, BAT.r + 6, 2, 480);
  if (!hit) return;
  b.left--;
  b.bounced++;
  b.squash = { at: h.t, dir: toward(m, hit) };
  const pillar = hit.on >= 0 ? stood[hit.on]! : null;
  if (pillar) {
    pillar.back = h.t + PILLAR.back;
    tell(h, 'smash', pillar);
  } else tell(h, 'bounce', hit, b.bounced);
  smite(h, [m.id], BAT.hp * (pillar ? BAT.pillar : BAT.wall), null, { by: 'pet' });
  if (h.over) return;
  // 튕기면서도 느려지지 않는다: 끝까지 시원하게
  const v = Math.hypot(b.v.vx, b.v.vy);
  const k = Math.max(480, v) / Math.max(1, v);
  [b.v.vx, b.v.vy] = [b.v.vx * k, b.v.vy * k];
  if (b.left > 0) return;
  turn(h, m, b, 'dizzy', BAT.dizzy);
  tell(h, 'dizzy', m);
}

/** 내리꽂힌다 */
function plunge(h: Horde, m: Mob, b: Bat): void {
  const { me } = h;
  [m.x, m.y] = [b.spot.x, b.spot.y];
  const got =
    gap(m, me) < BAT.reach + myR(h) * 0.4 && !me.dash && h.t >= me.safe && !h.done && !h.over;
  turn(h, m, b, 'stuck', got ? BAT.caught : BAT.stuck);
  tell(h, 'plunge', m, got ? 1 : 0);
  sweep(h, m, BAT.reach, 1, 420);
  if (!got) return;
  hurtMe(h, BAT.hurt, m, me);
  if (!h.over) shoveMe(h, gap(m, me) < 4 ? Math.PI / 2 : toward(m, me), BAT.shove);
}

/** 소리의 지금 반지름. 벽에 닿으면 되돌아온다. 아직이면 null, 다 갔으면 -1 */
export function cryAt(h: Horde, c: Cry): number | null {
  const wall = h.floe!.plates[0]!.r;
  const far = ((h.t - c.at) * BAT.wave) / 1000;
  if (far < 0) return null;
  if (c.inward) return far > wall ? -1 : wall - far;
  return far > wall * 2 ? -1 : far > wall ? wall * 2 - far : far;
}
/** 그 쪽에 틈이 있나 */
export const inGap = (c: Cry, a: number): boolean =>
  Array.from({ length: BAT.gaps }, (_, i) => c.base + (i * TAU) / BAT.gaps).some(
    (g) => apart(g, a) < BAT.gap,
  );
function cries(h: Horde, m: Mob, b: Bat): void {
  const { me } = h;
  const wall = h.floe!.plates[0]!.r;
  for (const c of b.cries) {
    const r = cryAt(h, c);
    if (r === null || r < 40) continue;
    // 돌아올 때 한 번 더 맞을 수 있다
    if (!c.inward && ((h.t - c.at) * BAT.wave) / 1000 > wall && c.hit) {
      c.hit = false;
      c.inward = true;
      c.at = h.t - ((wall - r) / BAT.wave) * 1000;
    }
    if (c.hit || me.dash || h.t < me.safe || h.over || h.done) continue;
    if (Math.abs(gap(me, MID) - r) > 8 + myR(h) * 0.4 || inGap(c, toward(MID, me))) continue;
    c.hit = true;
    hurtMe(h, BAT.cryHurt, m, me);
  }
  b.cries = b.cries.filter((c) => cryAt(h, c) !== -1);
}
/** 누구야! 누구야! …나지? …나지? */
function whos(h: Horde): void {
  [0, 900, 2300, 3300].forEach((late, i) =>
    h.later.push({ at: h.t + late, run: () => !h.over && tell(h, 'who', MID, i) }),
  );
}
function scream(h: Horde, m: Mob, b: Bat): void {
  const wall = h.floe!.plates[0]!.r;
  const long = (wall / BAT.wave) * 1000;
  b.cries.push({ at: h.t, inward: false, base: b.base, hit: false });
  let all = long * 2;
  if (m.hp <= BAT.hp / 2) {
    // 벽 너머의 메아리가 한 번 더 보낸다. 틈은 60도 돌아가 있다
    const at = h.t + all + BAT.echo;
    b.cries.push({ at, inward: true, base: b.base + TAU / BAT.gaps / 2, hit: false });
    h.later.push({ at: h.t + all, run: () => tell(h, 'again', MID) });
    all += BAT.echo + long;
    if (!b.half) whos(h);
    b.half = true;
  }
  turn(h, m, b, 'cry', all);
  tell(h, 'cry', m);
}

function glide(m: Mob, to: Point, speed: number, dt: number): boolean {
  const d = gap(m, to);
  const step = Math.min(d, (speed * dt) / 1000);
  if (d < 2) return true;
  const a = toward(m, to);
  m.x += Math.cos(a) * step;
  m.y += Math.sin(a) * step;
  m.dir = a;
  return d - step < 2;
}
function fly(h: Horde, m: Mob, b: Bat, rng: Rng, dt: number): void {
  const { me } = h;
  b.slot += (0.7 * dt) / 1000;
  const to = { x: me.x + Math.cos(b.slot) * 125, y: me.y + Math.sin(b.slot) * 110 };
  keep(h.floe!, to, 60);
  glide(m, to, BAT.speed, dt);
  if (h.t < b.until || h.tame) return;
  const cry = b.turns % 3 === 2 || (!b.half && m.hp <= BAT.hp / 2);
  b.turns++;
  if (cry) {
    b.turns = 0;
    return turn(h, m, b, 'home', 4000);
  }
  // 그림자는 지금 내 자리에 굳는다
  b.spot = { x: me.x, y: me.y };
  if (!dry(h.floe!, b.spot, 30)) keep(h.floe!, b.spot, 30);
  b.slot = rng.range(0, TAU);
  turn(h, m, b, 'hang', BAT.hang);
  tell(h, 'hang', b.spot);
}

export function stepBat(h: Horde, m: Mob, rng: Rng, dt: number): void {
  const b = h.floe!.cave!.bat!;
  m.moving = false;
  if (h.over === 'won') return;
  cries(h, m, b);
  // 날아온 졸개 셋에 맞으면 떨어져 박힌다
  if (b.does === 'ball') m.flipped = 0;
  else if (m.flipped > h.t && b.does !== 'stuck' && b.does !== 'dizzy') {
    turn(h, m, b, 'stuck', BAT.stuck);
    tell(h, 'plunge', m, 2);
  }
  switch (b.does) {
    case 'fly':
      return fly(h, m, b, rng, dt);
    case 'hang': {
      const q = Math.min(1, (h.t - b.at) / (BAT.hang * 0.8));
      m.x = b.from.x + (b.spot.x - b.from.x) * q;
      m.y = b.from.y + (b.spot.y - b.from.y) * q;
      if (h.t >= b.until) plunge(h, m, b);
      return;
    }
    case 'ball':
      return ball(h, m, b, dt);
    case 'home':
      if (!glide(m, MID, 300, dt) && h.t < b.until) return;
      [m.x, m.y] = [MID.x, MID.y];
      // 틈은 내 쪽에서 조금 비켜난 데에
      b.base = toward(MID, h.me) + (rng.chance(0.5) ? 0.9 : -0.9);
      turn(h, m, b, 'swell', BAT.swell);
      return tell(h, 'swell', m);
    case 'swell':
      if (h.t >= b.until) scream(h, m, b);
      return;
    default:
      if (h.t < b.until) return;
      tell(h, 'up', m);
      return turn(h, m, b, 'fly', BAT.fly);
  }
}
