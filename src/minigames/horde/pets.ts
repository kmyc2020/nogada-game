/** 펫 일곱의 청소법(M9-97 §2.5). 펫은 다치지 않고, 재주로 날아간 것도 이어진 수로 센다 */
import type { Point } from '../../world/walk';
import {
  addFire,
  apart,
  clampX,
  clampY,
  gap,
  near,
  ROOM,
  smite,
  standing,
  toward,
  type Horde,
  type HordePet,
  type Mob,
  type PetId,
} from './horde';

export const HERD = { ms: 2200, r: 170, front: 60, tight: 40, daze: 1000 } as const;
const GOAT = { back: 400, far: 420, speed: 700, wide: 40, fly: 520 } as const;
const HOG = { jump: 260, speed: 600, wide: 60, burn: 3000 } as const;
export const SPIDER = { ms: 1000, n: 10, r: 34, keep: 5000, roll: 700 } as const;
export const FLOOD = { wide: 160, speed: 400 } as const;
const TIGER = { every: 250, n: 8 } as const;
const PONY = { come: 260, kick: 420, arc: 120, r: 90, fly: 760 } as const;

type Run = NonNullable<HordePet['run']>;
type Trick = (h: Horde, p: HordePet, run: Run, dt: number) => boolean;

/** 날리고 때릴 수 있는 졸개 */
const open = (m: Mob) => m.mode !== 'flat' && m.mode !== 'tied' && m.mode !== 'fly';
const move = (p: HordePet, to: Point, speed: number, dt: number) => {
  const d = gap(p, to);
  const v = (speed * dt) / 1000;
  if (d < 1) return;
  if (Math.abs(to.x - p.x) > 2) p.face = Math.sign(to.x - p.x);
  p.x += ((to.x - p.x) / d) * Math.min(d, v);
  p.y += ((to.y - p.y) / d) * Math.min(d, v);
  p.moving = d > 3;
};
const told = (h: Horde, p: HordePet, what: 'hit' | 'end', dir = 0) =>
  h.events.push({ type: 'trick', id: p.id, what, x: p.x, y: p.y, dir });

const TRICK: Record<PetId, Trick> = {
  /** 한 바퀴 돌며 내 앞 한 점으로 몬다. 끝에는 내 한 방이 남는다 */
  pup(h, p, run, dt) {
    const age = h.t - run.at;
    const { me } = h;
    const to = {
      x: clampX(me.x + Math.cos(me.dir) * HERD.front, HERD.tight),
      y: clampY(me.y + Math.sin(me.dir) * HERD.front, HERD.tight),
    };
    const a = run.dir + Math.PI + (age / HERD.ms) * Math.PI * 2;
    move(
      p,
      { x: clampX(run.x + Math.cos(a) * 150, 14), y: clampY(run.y + Math.sin(a) * 150, 14) },
      620,
      dt,
    );
    if (run.n < Math.floor(age / 420)) {
      run.n++;
      told(h, p, 'hit');
    }
    const left = Math.max(120, HERD.ms - 250 - age);
    const end = age >= HERD.ms;
    for (const m of h.mobs) {
      if (m.kind === 'boss' || !standing(m) || m.mode === 'spin' || m.mode === 'tied') continue;
      if (!run.ids.has(m.id) && gap(m, run) > HERD.r) continue;
      run.ids.add(m.id);
      const d = gap(m, to);
      h.turns.delete(m.id);
      if (end) {
        m.mode = m.kind === 'pop' && m.fuse ? 'fuse' : 'stun';
        m.until = h.t + HERD.daze;
        continue;
      }
      m.mode = 'herd';
      m.dir = toward(m, to);
      if (d < 12) continue;
      const v = (Math.max(90, (d / left) * 1000) * dt) / 1000;
      m.x += Math.cos(m.dir) * Math.min(v, d);
      m.y += Math.sin(m.dir) * Math.min(v, d);
      m.moving = true;
    }
    return end;
  },
  /** 뒷걸음질 쳤다가 내가 보는 쪽으로 곧게 들이받는다 */
  goat(h, p, run, dt) {
    const age = h.t - run.at;
    if (age < GOAT.back) {
      move(p, { x: run.x - Math.cos(run.dir) * 34, y: run.y - Math.sin(run.dir) * 34 }, 420, dt);
      p.face = Math.cos(run.dir) < 0 ? -1 : 1;
      return false;
    }
    const v = (GOAT.speed * dt) / 1000;
    run.n += v;
    const [x, y] = [p.x + Math.cos(run.dir) * v, p.y + Math.sin(run.dir) * v];
    [p.x, p.y] = [clampX(x, 12), clampY(y, 12)];
    p.moving = true;
    ram(
      h,
      p,
      run,
      GOAT.wide / 2,
      (m) => run.dir + (side(m, p, run.dir) > 0 ? 0.7 : -0.7),
      GOAT.fly,
    );
    return run.n >= GOAT.far || Math.hypot(x - p.x, y - p.y) > 0.5;
  },
  /** 방 끝에서 끝까지 구른다. 지나간 길이 탄다 */
  hog(h, p, run, dt) {
    const age = h.t - run.at;
    const from = run.dir === 0 ? ROOM.wall + 16 : ROOM.w - ROOM.wall - 16;
    if (age < HOG.jump) {
      move(p, { x: from, y: run.y }, 2200, dt);
      return false;
    }
    if (run.n === 0) {
      [p.x, p.y, run.n] = [from, run.y, from];
      told(h, p, 'hit', run.dir);
    }
    const way = run.dir === 0 ? 1 : -1;
    p.x += (way * HOG.speed * dt) / 1000;
    p.face = way;
    p.moving = true;
    if (Math.abs(p.x - run.n) > 26) {
      run.n = p.x;
      addFire(h, p, HOG.wide / 2, HOG.burn);
    }
    ram(h, p, run, HOG.wide / 2, (m) => run.dir + (side(m, p, run.dir) > 0 ? 1 : -1), 520);
    return p.x < ROOM.wall + 14 || p.x > ROOM.w - ROOM.wall - 14;
  },
  /** 가까운 열을 실로 묶어 공을 만든다. 내가 치면 구른다 */
  spider(h, p, run, dt) {
    const age = h.t - run.at;
    if (run.ids.size === 0) {
      const all = h.mobs
        .filter((m) => m.kind !== 'boss' && open(m) && m.mode !== 'down')
        .sort((a, b) => gap(a, h.me) - gap(b, h.me))
        .slice(0, SPIDER.n);
      if (all.length === 0) return true;
      for (const m of all) {
        run.ids.add(m.id);
        h.turns.delete(m.id);
        m.mode = 'tied';
      }
      // 내 칼이 닿는 데에 만든다
      run.x = clampX(h.me.x + Math.cos(h.me.dir) * 62, SPIDER.r);
      run.y = clampY(h.me.y + Math.sin(h.me.dir) * 62, SPIDER.r);
    }
    move(p, { x: run.x, y: run.y - 30 }, 500, dt);
    const pull = Math.min(1, (dt * 5) / SPIDER.ms);
    for (const m of h.mobs) {
      if (!run.ids.has(m.id) || m.mode !== 'tied') continue;
      m.x += (run.x - m.x) * pull;
      m.y += (run.y - m.y) * pull;
    }
    if (age < SPIDER.ms) return false;
    h.clump = {
      x: run.x,
      y: run.y,
      ids: [...run.ids],
      vx: 0,
      vy: 0,
      rolling: 0,
      until: h.t + SPIDER.keep,
      hit: new Set(),
    };
    return true;
  },
  /** 물길이 방을 가로질러 모두를 한쪽 벽으로 쓸어 간다 */
  imugi(h, p, run, dt) {
    const way = run.dir === 0 ? 1 : -1;
    if (!h.wave) h.wave = { x: way > 0 ? -FLOOD.wide / 2 : ROOM.w + FLOOD.wide / 2, dir: way };
    const w = h.wave;
    w.x += (way * FLOOD.speed * dt) / 1000;
    p.x = clampX(w.x + way * 30, 16);
    p.y = 260 + Math.sin((h.t - run.at) / 140) * 60;
    p.face = way;
    p.moving = true;
    const front = w.x + (way * FLOOD.wide) / 2;
    const wall = way > 0 ? ROOM.w - ROOM.wall - 14 : ROOM.wall + 14;
    for (const m of [...h.mobs]) {
      if (!open(m) || run.ids.has(m.id)) continue;
      if (Math.abs(m.x - w.x) > FLOOD.wide / 2 && (front - m.x) * way < 0) continue;
      if (m.kind === 'boss') {
        run.ids.add(m.id);
        smite(h, [m.id], 2, null, { by: 'pet', from: { x: w.x, y: m.y } });
        continue;
      }
      h.turns.delete(m.id);
      if (m.mode !== 'down') {
        m.mode = 'stun';
        m.until = h.t + 200;
      }
      m.x = way > 0 ? Math.max(m.x, front - 30) : Math.min(m.x, front + 30);
      m.y += Math.sin(m.id * 1.7 + h.t / 90) * 1.4;
      if ((m.x - wall) * way < 0) continue;
      m.x = wall;
      run.ids.add(m.id);
      h.events.push({ type: 'wall', x: wall + way * 14, y: m.y, dir: run.dir });
      const back = run.dir + Math.PI + ((m.id * 0.37) % 1.2) - 0.6;
      smite(
        h,
        [m.id],
        1,
        { dir: () => back, speed: 430 },
        { by: 'pet', from: { x: wall, y: m.y } },
      );
    }
    const done = way > 0 ? w.x > ROOM.w : w.x < 0;
    if (done) h.wave = null;
    return done;
  },
  /** 사라졌다가 등 뒤에 나타나 하나씩 지운다. 여덟 */
  tiger(h, p, run) {
    if (h.t - run.at < (run.n + 1) * TIGER.every) return false;
    run.n++;
    const mark = h.mobs
      .filter((m) => open(m) && m.mode !== 'down' && !run.ids.has(m.id))
      .sort((a, b) => gap(a, h.me) - gap(b, h.me))[0];
    if (mark) {
      run.ids.add(mark.id);
      const behind = mark.dir + Math.PI;
      p.x = clampX(mark.x + Math.cos(behind) * 22, 14);
      p.y = clampY(mark.y + Math.sin(behind) * 22, 14);
      p.face = Math.cos(mark.dir) < 0 ? -1 : 1;
      told(h, p, 'hit', mark.dir);
      smite(h, [mark.id], 3, { dir: () => mark.dir, speed: 620 }, { by: 'pet', from: p });
    }
    return run.n >= TIGER.n || !mark;
  },
  /** 내 등 뒤에서 뒷발차기 */
  pony(h, p, run, dt) {
    const age = h.t - run.at;
    const { me } = h;
    const spot = { x: me.x + Math.cos(run.dir) * 22, y: me.y + Math.sin(run.dir) * 22 };
    if (age < PONY.kick) {
      move(p, spot, 700, dt);
      p.face = Math.cos(run.dir) < 0 ? 1 : -1;
      return false;
    }
    if (run.n > 0) return age > PONY.kick + 300;
    run.n = 1;
    told(h, p, 'hit', run.dir);
    const ids = near(h, p, PONY.r)
      .filter((m) => open(m) && apart(toward(p, m), run.dir) < (PONY.arc * Math.PI) / 360)
      .map((m) => m.id);
    smite(h, ids, 2, { dir: (m) => toward(p, m), speed: PONY.fly }, { by: 'pet', from: p });
    return false;
  },
};

/** 지나는 길의 어느 쪽에 있나(왼쪽이면 음수) */
const side = (m: Point, p: Point, dir: number) => Math.sin(toward(p, m) - dir);

/** 지나가며 닿은 것을 한 번씩 날린다 */
function ram(
  h: Horde,
  p: HordePet,
  run: Run,
  r: number,
  dir: (m: Mob) => number,
  speed: number,
): void {
  const ids = near(h, p, r)
    .filter((m) => open(m) && !run.ids.has(m.id))
    .map((m) => m.id);
  for (const id of ids) run.ids.add(id);
  if (ids.length > 0) smite(h, ids, 2, { dir, speed }, { by: 'pet', from: p });
}

/** 다시 차는 때(ms) */
export const COOL: Record<PetId, number> = {
  pup: 5000,
  goat: 4000,
  hog: 5000,
  spider: 6000,
  imugi: 7000,
  tiger: 6000,
  pony: 4000,
};
export const isReady = (h: Horde, p: HordePet) => !p.run && h.t >= p.ready;

/** 졸개가 많은 쪽. 없으면 내가 보는 쪽 */
function thick(h: Horde, from: Point, r: number, base: number): number {
  let [best, most] = [base, 0];
  for (let i = 0; i < 8; i++) {
    const a = base + (i * Math.PI) / 4;
    const n = h.mobs.filter(
      (m) => open(m) && gap(m, from) < r && apart(toward(from, m), a) < 1,
    ).length;
    if (n > most) [best, most] = [a, n];
  }
  return best;
}

/** 재주를 부른다. 아직 안 찼으면 거짓 */
export function call(h: Horde, i: number): boolean {
  const p = h.pets[i];
  if (!p || !isReady(h, p) || h.over) return false;
  const { me } = h;
  let { dir } = me;
  let at: Point = { x: me.x, y: me.y };
  if (p.id === 'pony') dir = thick(h, me, 110, me.dir + Math.PI);
  if (p.id === 'hog' || p.id === 'imugi') {
    dir = Math.cos(me.dir) < 0 ? Math.PI : 0;
    // 숯돼지는 졸개가 가장 많은 줄을 고른다
    let most = -1;
    for (let y = 60; p.id === 'hog' && y <= 460; y += 20) {
      const n = h.mobs.filter((m) => open(m) && Math.abs(m.y - y) < HOG.wide / 2 + 8).length;
      if (n > most) [most, at] = [n, { x: 0, y }];
    }
  }
  p.run = { at: h.t, dir, x: at.x, y: at.y, n: 0, ids: new Set() };
  h.events.push({ type: 'trick', id: p.id, what: 'go', x: p.x, y: p.y, dir });
  return true;
}

/** 실로 묶인 공이 구른다. 닿는 모두를 치고, 멎으면 풀린다 */
function stepClump(h: Horde, dt: number): void {
  const c = h.clump;
  if (!c) return;
  const rolling = c.rolling > h.t;
  if (rolling) {
    const left = (c.rolling - h.t) / 1000;
    c.x += (c.vx * left * dt) / 1000;
    c.y += (c.vy * left * dt) / 1000;
    const [x, y] = [clampX(c.x, SPIDER.r), clampY(c.y, SPIDER.r)];
    if (x !== c.x || y !== c.y) {
      h.events.push({ type: 'wall', x, y, dir: Math.atan2(c.vy, c.vx) });
      if (x !== c.x) c.vx *= -0.8;
      if (y !== c.y) c.vy *= -0.8;
      [c.x, c.y] = [x, y];
    }
    const hit = near(h, c, SPIDER.r + 4).filter((m) => open(m) && !c.hit.has(m.id));
    for (const m of hit) c.hit.add(m.id);
    if (hit.length > 0)
      smite(
        h,
        hit.map((m) => m.id),
        2,
        { dir: (m) => toward(c, m), speed: 520 },
        { by: 'ball', from: c },
      );
  }
  const inside = h.mobs.filter((m) => c.ids.includes(m.id) && m.mode === 'tied');
  for (const [i, m] of inside.entries()) {
    const a = (i / inside.length) * Math.PI * 2 + (rolling ? h.t / 60 : 0);
    m.x = c.x + Math.cos(a) * 18;
    m.y = c.y + Math.sin(a) * 18;
  }
  const spent = c.rolling > 0 && !rolling;
  if (!spent && h.t < c.until) return;
  h.clump = null;
  for (const m of inside) m.mode = 'ring';
  // 굴렀으면 묶인 것들도 함께 터져 나간다
  if (spent)
    smite(
      h,
      inside.map((m) => m.id),
      2,
      { dir: (m) => toward(c, m), speed: 480 },
      { by: 'pet', from: c },
    );
}

/** 부르지 않은 펫은 내 뒤를 따라다닌다. 큰 펫이 나를 가리지 않게 옆과 뒤로 벌린다 */
const SPOT = [2.6, -2.6, 1.8, -1.8, Math.PI] as const;
export function stepPets(h: Horde, tricks: readonly number[], dt: number): void {
  for (const i of tricks) call(h, i);
  for (const [i, p] of h.pets.entries()) {
    p.moving = false;
    if (!p.run) {
      const a = h.me.dir + SPOT[i % SPOT.length]!;
      const far = h.pets.length < 3 ? 44 : 74 * (h.me.body === 'big' ? 1.2 : 1);
      const to = {
        x: clampX(h.me.x + Math.cos(a) * far, 14),
        y: clampY(h.me.y + Math.sin(a) * far, 14),
      };
      const d = gap(p, to);
      if (d > 14) move(p, to, Math.min(420, 90 + d * 3), dt);
      continue;
    }
    const { run } = p;
    if (!TRICK[p.id](h, p, run, dt)) continue;
    p.run = null;
    p.ready = h.t + COOL[p.id];
    h.events.push({ type: 'trick', id: p.id, what: 'end', x: p.x, y: p.y, dir: run.dir });
  }
  stepClump(h, dt);
}
