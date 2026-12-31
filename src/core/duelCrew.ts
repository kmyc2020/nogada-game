/**
 * 열 층 보스 곁의 졸개(M9-101 라, design/jobs/abyss.md §14). 숫자는 손으로 정한 목표.
 * 체력이 절반 남으면 쏟아지고, 보스는 졸개를 집어 던지고, 나는 졸개를 날려 보스를 맞힌다.
 * 보스의 짓은 하나도 안 바꾼다. 부르거나 던지는 동안 보스는 다른 것을 안 한다(stepCrew가 참).
 */
import type { DuelEvent, DuelState, Spot } from './duel';

export const CREW = {
  below: 0.5,
  all: 20,
  first: 12,
  /** 이 밑으로 줄면 이어서 떨어진다 */
  few: 6,
  call: 1400,
  drop: 420,
  every: 75,
  r: 9,
  speed: 62,
  /** 물기: 한꺼번에 몇, 사이, 예고, 너비, 피해(보스 한 대의 몇 배) */
  bites: 2,
  bite: { rest: 850, tell: 620, r: 21, k: 0.22 },
  /** 날기 */
  fly: { speed: 440, ms: 560, help: Math.PI / 3, hit: 1.2 },
  /** 보스를 셋 맞히면 주저앉는다 */
  stun: { hits: 3, within: 4000, ms: 1900, grace: 6000 },
  toss: { rest: 4500, lift: 750, air: 480, r: 34, k: 0.6, times: 2, back: 3, speed: 560 },
  down: 420,
} as const;

export interface CrewMob extends Spot {
  id: number;
  mode: 'drop' | 'come' | 'go' | 'tell' | 'held' | 'thrown' | 'fly' | 'down';
  dir: number;
  /** 지금 모습의 처음과 끝 */
  from: number;
  until: number;
  vx: number;
  vy: number;
  /** 겨눈 자리(물기·떨어질 자리)와 던진 자리 */
  aim: Spot;
  start: Spot;
  /** 내 둘레의 제자리 */
  a: number;
  far: number;
  /** 되받아친 것 */
  back: boolean;
}
export interface Crew {
  mobs: CrewMob[];
  /** 아직 안 나온 수 */
  left: number;
  made: number;
  callUntil: number;
  biteAt: number;
  tossAt: number;
  tosses: number;
  /** 요즘 보스를 맞힌 때 */
  hits: number[];
  stunAt: number;
  /** 큰 재주 하나에 한 번만 쓸린다 */
  swept: boolean;
}
export type CrewEvent =
  | { type: 'crew'; what: 'call' | 'lift' | 'toss' | 'stun' }
  | { type: 'crew'; what: 'fly' | 'land' | 'hit' | 'back'; x: number; y: number };

export interface CrewHands {
  /** 보스의 반지름 */
  r: number;
  meR: number;
  arena: { left: number; right: number; top: number; bottom: number };
  /** 보스 한 대의 피해 */
  sting: number;
  /** 뛰어올랐거나 숨어서 안 맞는다 */
  away: boolean;
  charging: boolean;
  /** 온 바닥을 덮는 큰 공격이 남아 있다 */
  busy: boolean;
  /** 둔갑했거나 숨은 동안은 주저앉히지 않는다 */
  firm: boolean;
  /** 큰 재주를 터뜨리는 중 */
  sweeping: boolean;
  hurtMe(amount: number, x: number, y: number): void;
  /** 가벼운 한 대의 mul배로 보스를 친다 */
  hitFoe(mul: number): void;
  floor(ms: number): void;
}

const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a: Spot, b: Spot) => Math.atan2(b.y - a.y, b.x - a.x);
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const tell = (s: DuelState, e: DuelEvent) => s.events.push(e);
/** 칠 수 있는 것 */
const stands = (m: CrewMob) => m.mode === 'come' || m.mode === 'go' || m.mode === 'tell';

export const startCrew = (): Crew => ({
  mobs: [],
  left: CREW.all,
  made: 0,
  callUntil: -1,
  biteAt: 0,
  tossAt: 0,
  tosses: 0,
  hits: [],
  stunAt: -1e9,
  swept: false,
});

function pour(s: DuelState, c: Crew, n: number, { arena }: CrewHands): void {
  const { left, right, top, bottom } = arena;
  for (let i = 0; i < Math.min(n, c.left); i++) {
    const id = c.made++;
    // 씨앗 없이도 고르게 흩어진다
    const x = left + 20 + ((id * 0.618) % 1) * (right - left - 40);
    const y = top + 26 + ((id * 0.755) % 1) * (bottom - top - 60);
    // 내 머리 위로는 안 떨어진다
    const near = gap({ x, y }, s.me) < 46;
    const at = near ? { x: x < (left + right) / 2 ? x + 90 : x - 90, y } : { x, y };
    c.mobs.push({
      id,
      ...at,
      mode: 'drop',
      dir: Math.PI / 2,
      from: s.t + i * CREW.every,
      until: s.t + i * CREW.every + CREW.drop,
      vx: 0,
      vy: 0,
      aim: at,
      start: at,
      a: id * 2.4,
      far: 52 + ((id * 17) % 46),
      back: false,
    });
  }
  c.left = Math.max(0, c.left - n);
}

/** 날린다. 보스가 그쪽에 있으면 보스에게로 휜다 */
function fling(s: DuelState, m: CrewMob, dir: number, help: number, speed: number): void {
  const at = toward(m, s.foe);
  // 숨은 보스의 자리는 알려 주지 않는다
  const hidden = s.foe.twins.length > 0 || s.foe.dive !== null;
  const a = !hidden && apart(at, dir) <= help ? at : dir;
  Object.assign(m, { mode: 'fly', dir: a, from: s.t, until: s.t + CREW.fly.ms });
  [m.vx, m.vy] = [Math.cos(a) * speed, Math.sin(a) * speed];
  tell(s, { type: 'crew', what: 'fly', x: m.x, y: m.y });
}

/** 휘두른 것이 닿았다. 날아오던 것은 보스에게 되돌아간다 */
export function knockCrew(
  s: DuelState,
  dir: number,
  reached: (size: number) => (x: number, y: number) => boolean,
): void {
  for (const m of s.crew?.mobs ?? []) {
    if (stands(m) && (reached(CREW.r + 3)(m.x, m.y) || gap(m, s.me) < 20))
      fling(s, m, gap(m, s.me) < 6 ? dir : toward(s.me, m), CREW.fly.help, CREW.fly.speed);
    else if (m.mode === 'thrown' && (reached(30)(m.x, m.y) || gap(m, s.me) < 44)) {
      m.back = true;
      fling(s, m, toward(m, s.foe), Math.PI, CREW.toss.speed);
      m.until = s.t + 1200;
      tell(s, { type: 'crew', what: 'back', x: m.x, y: m.y });
    }
  }
}
/** 초승달이나 둥근 달이 지나간 자리의 졸개를 날린다(M9-89) */
export function sweepCrew(s: DuelState, at: Spot, r: number): void {
  for (const m of s.crew?.mobs ?? [])
    if (stands(m) && gap(m, at) <= r + CREW.r)
      fling(s, m, toward(s.me, m), CREW.fly.help, CREW.fly.speed);
}
/** 겨누지 않고 칠 때: 보스가 안 닿으면 닿는 졸개 쪽을 본다 */
export function crewAim(s: DuelState, reach: number, foeR: number): number | null {
  if (!s.crew || gap(s.me, s.foe) - foeR <= reach) return null;
  const near = s.crew.mobs
    .filter((m) => stands(m) && gap(m, s.me) - CREW.r <= reach)
    .sort((a, b) => gap(a, s.me) - gap(b, s.me))[0];
  return near ? toward(s.me, near) : null;
}

function hitFoe(s: DuelState, c: Crew, m: CrewMob, hands: CrewHands): void {
  tell(s, { type: 'crew', what: 'hit', x: m.x, y: m.y });
  hands.hitFoe(m.back ? CREW.toss.back : CREW.fly.hit);
  if (s.outcome !== 'playing') return;
  const { hits, within, ms, grace } = CREW.stun;
  if (s.t < c.stunAt + grace || hands.firm) return;
  c.hits = [...c.hits.filter((t) => s.t - t < within), s.t];
  if (c.hits.length < hits) return;
  c.hits = [];
  c.stunAt = s.t;
  tell(s, { type: 'crew', what: 'stun' });
  hands.floor(ms);
}

function flyOn(s: DuelState, c: Crew, m: CrewMob, dt: number, hands: CrewHands): void {
  const { left, right, top, bottom } = hands.arena;
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  for (const o of c.mobs)
    if (stands(o) && gap(o, m) < CREW.r * 2 + 5) {
      const side = toward(m, o);
      fling(s, o, apart(side, m.dir) < 1 ? side : m.dir, 0.5, CREW.fly.speed * 0.9);
    }
  const hit = !hands.away && gap(m, s.foe) < hands.r + CREW.r;
  if (hit) hitFoe(s, c, m, hands);
  const wall = m.x < left + 8 || m.x > right - 8 || m.y < top + 8 || m.y > bottom - 8;
  if (!hit && !wall && s.t < m.until) return;
  m.x = clamp(m.x, left + 8, right - 8);
  m.y = clamp(m.y, top + 8, bottom - 8);
  Object.assign(m, { mode: 'down', from: s.t, until: s.t + CREW.down });
}

/** 집어 들고 던진다. 하는 동안 참 */
function toss(s: DuelState, c: Crew, hands: CrewHands): boolean {
  const { foe, me } = s;
  const { lift, air, r, k, times, rest } = CREW.toss;
  const held = c.mobs.find((m) => m.mode === 'held');
  if (held) {
    [held.x, held.y] = [foe.x, foe.y];
    // 맞고 주저앉으면 놓친다
    if (foe.phase !== 'gap') {
      Object.assign(held, { mode: 'down', from: s.t, until: s.t + CREW.down });
      c.tosses = 0;
      c.tossAt = s.t + rest;
      return false;
    }
    if (s.t < held.from + lift * 0.6) held.aim = { x: me.x, y: me.y };
    foe.dir = toward(foe, held.aim);
    if (s.t < held.until) return true;
    Object.assign(held, { mode: 'thrown', from: s.t, until: s.t + air, dir: foe.dir });
    held.start = { x: foe.x, y: foe.y };
    tell(s, { type: 'crew', what: 'toss' });
  }
  const flying = c.mobs.find((m) => m.mode === 'thrown');
  if (flying) {
    const q = clamp((s.t - flying.from) / air, 0, 1);
    flying.x = flying.start.x + (flying.aim.x - flying.start.x) * q;
    flying.y = flying.start.y + (flying.aim.y - flying.start.y) * q;
    if (q < 1) return true;
    Object.assign(flying, { mode: 'down', from: s.t, until: s.t + CREW.down });
    tell(s, { type: 'crew', what: 'land', x: flying.x, y: flying.y });
    for (const m of c.mobs)
      if (stands(m) && gap(m, flying) < r) fling(s, m, toward(flying, m), 0, CREW.fly.speed * 0.7);
    if (gap(me, flying) <= r + hands.meR * 0.7) hands.hurtMe(hands.sting * k, flying.x, flying.y);
  }
  if (foe.phase !== 'gap' || hands.busy || hands.firm || hands.sweeping || s.outcome !== 'playing')
    return false;
  if (c.tosses === 0 && s.t < c.tossAt) return false;
  const next = c.mobs.filter(stands).sort((a, b) => gap(a, foe) - gap(b, foe))[0];
  if (c.tosses >= times || !next) {
    c.tosses = 0;
    c.tossAt = s.t + rest;
    return false;
  }
  c.tosses++;
  Object.assign(next, { mode: 'held', from: s.t, until: s.t + lift, aim: { x: me.x, y: me.y } });
  tell(s, { type: 'crew', what: 'lift' });
  return true;
}

function walk(m: CrewMob, to: Spot, speed: number, dt: number): void {
  const d = gap(m, to);
  if (d < 3) return;
  m.dir = toward(m, to);
  m.x += Math.cos(m.dir) * Math.min(d, speed * dt);
  m.y += Math.sin(m.dir) * Math.min(d, speed * dt);
}

function live(s: DuelState, c: Crew, dt: number, tossing: boolean, hands: CrewHands): void {
  const { me, foe } = s;
  const { left, right, top, bottom } = hands.arena;
  const { rest, tell: ms, r, k } = CREW.bite;
  // 보스가 큰 것을 하는 동안은 구경만 한다
  const calm = !tossing && !hands.sweeping && foe.phase !== 'windup' && foe.phase !== 'act';
  if (
    calm &&
    s.t >= c.biteAt &&
    c.mobs.filter((m) => m.mode === 'go' || m.mode === 'tell').length < CREW.bites
  ) {
    const next = c.mobs
      .filter((m) => m.mode === 'come' && gap(m, me) < 130)
      .sort((a, b) => gap(a, me) - gap(b, me))[0];
    if (next) next.mode = 'go';
    c.biteAt = s.t + rest;
  }
  for (const m of c.mobs) {
    if (m.mode === 'tell') {
      if (!calm) m.mode = 'come';
      else if (s.t >= m.until) {
        m.mode = 'come';
        if (gap(me, m.aim) < r + hands.meR * 0.6) hands.hurtMe(hands.sting * k, m.x, m.y);
      }
      continue;
    }
    if (m.mode !== 'come' && m.mode !== 'go') continue;
    if (m.mode === 'go') {
      if (!calm) m.mode = 'come';
      else if (gap(m, me) < 30) {
        m.dir = toward(m, me);
        const aim = { x: m.x + Math.cos(m.dir) * 15, y: m.y + Math.sin(m.dir) * 15 };
        Object.assign(m, { mode: 'tell', from: s.t, until: s.t + ms, aim });
        continue;
      } else walk(m, me, CREW.speed * 1.4, dt);
    } else {
      m.a += 0.35 * dt;
      walk(m, { x: me.x + Math.cos(m.a) * m.far, y: me.y + Math.sin(m.a) * m.far }, CREW.speed, dt);
    }
    for (const o of c.mobs) {
      const d = gap(m, o);
      if (o.id >= m.id || !stands(o) || d > 19 || d < 0.01) continue;
      m.x += ((m.x - o.x) / d) * 30 * dt;
      m.y += ((m.y - o.y) / d) * 30 * dt;
    }
    // 보스의 발밑으로는 안 들어간다
    const off = gap(m, foe);
    if (off < hands.r + 8 && off > 0.01) {
      m.x = foe.x + ((m.x - foe.x) / off) * (hands.r + 8);
      m.y = foe.y + ((m.y - foe.y) / off) * (hands.r + 8);
    }
    m.x = clamp(m.x, left + 10, right - 10);
    m.y = clamp(m.y, top + 10, bottom - 10);
  }
}

/** 돌진하는 보스, 나가 있는 펫, 돌과 화살에 닿은 것도 날아간다 */
function brush(s: DuelState, c: Crew, hands: CrewHands): void {
  const { foe, pack } = s;
  if (hands.sweeping && !c.swept)
    for (const m of c.mobs.filter(stands)) fling(s, m, toward(s.me, m), 0, CREW.fly.speed);
  c.swept = hands.sweeping;
  for (const m of c.mobs) {
    if (!stands(m)) continue;
    if (hands.charging && gap(m, foe) < hands.r + 14) {
      fling(s, m, toward(foe, m), 0, CREW.fly.speed);
      continue;
    }
    const mate = pack?.mates.find(
      (p) => (p.mode === 'rush' || p.mode === 'stand') && gap(p, m) < p.def.size * 0.5 + CREW.r,
    );
    if (mate) {
      fling(s, m, toward(mate, m), CREW.fly.help, CREW.fly.speed);
      continue;
    }
    // 돌과 화살은 졸개를 날리고도 보스에게 간다
    const rock = s.rocks.find((q) => gap(q, m) < CREW.r + 9);
    if (rock) fling(s, m, Math.atan2(rock.vy, rock.vx), CREW.fly.help, CREW.fly.speed);
  }
}

/** 시간이 멎은 동안(M9-80b) 졸개의 시계도 멎는다 */
export function holdCrew(s: DuelState, ms: number): void {
  const c = s.crew;
  if (!c) return;
  for (const m of c.mobs) {
    m.from += ms;
    m.until += ms;
  }
  c.callUntil += ms;
  c.biteAt += ms;
  c.tossAt += ms;
}

/** 한 간격. 보스가 부르거나 던지는 중이면 참: 그동안 보스의 시계는 멎는다 */
export function stepCrew(s: DuelState, dt: number, hands: CrewHands): boolean {
  const c = s.crew;
  if (!c) return false;
  const { foe } = s;
  if (c.made === 0) {
    if (foe.hp > foe.maxHp * CREW.below || foe.phase !== 'gap' || hands.busy || hands.firm)
      return false;
    c.callUntil = s.t + CREW.call;
    c.biteAt = c.callUntil + 600;
    c.tossAt = c.callUntil + 1200;
    pour(s, c, CREW.first, hands);
    tell(s, { type: 'crew', what: 'call' });
  }
  for (const m of c.mobs) {
    if (m.mode === 'drop' && s.t >= m.until) m.mode = 'come';
    if (m.mode === 'fly') flyOn(s, c, m, dt, hands);
    if (s.outcome !== 'playing') return false;
  }
  c.mobs = c.mobs.filter((m) => m.mode !== 'down' || s.t < m.until);
  brush(s, c, hands);
  const calling = s.t < c.callUntil && foe.phase === 'gap';
  const tossing = !calling && toss(s, c, hands);
  live(s, c, dt, calling || tossing, hands);
  if (s.t >= c.callUntil && c.left > 0 && c.mobs.filter((m) => m.mode !== 'down').length < CREW.few)
    pour(s, c, CREW.few, hands);
  return calling || tossing;
}

/** 곧 다칠 자리 */
export const crewThreats = (s: DuelState) =>
  (s.crew?.mobs ?? []).flatMap((m) => {
    const circle = (r: number, from: number, until: number) => ({
      kind: 'circle' as const,
      ...m.aim,
      r,
      progress: clamp((s.t - from) / (until - from), 0, 1),
    });
    const { lift, air, r } = CREW.toss;
    if (m.mode === 'held') return [circle(r, m.from, m.from + lift + air)];
    if (m.mode === 'thrown') return [circle(r, m.from - lift, m.until)];
    return m.mode === 'tell' ? [circle(CREW.bite.r, m.from, m.until)] : [];
  });
