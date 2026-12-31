/**
 * 밤의 대숲(M9-87, jobs/self.md §2.2). 처음에는 여섯을 하나씩 베다가 칼에서 무언가 새고(299),
 * 나중에는 같은 데서 아흔을 대나무째 벤다(300). 그림은 모른다. 숫자는 손으로 정한 목표.
 */
import { stepHalo, stepMoon, throwHalo, throwMoon, type Halo, type Moon } from '../../core/moon';
import type { Rng } from '../../core/rng';

export interface Point {
  x: number;
  y: number;
}
export const GROVE = {
  w: 680,
  h: 620,
  bamboos: 40,
  trunk: 8,
  me: { r: 13, walk: 140, run: 1.6, slow: 0.5 },
  dash: { speed: 430, ms: 190, rest: 600 },
  light: { reach: 36, arc: 130, at: 70, ms: 300 },
  heavy: { reach: 46, arc: 360, at: 90, ms: 420, charge: 550 },
  foe: { hp: 4, r: 12, speed: 80, reach: 26, windup: 500, rest: 900 },
  /** 칼, 초승달 한 번 지나감, 둥근 달 */
  hurt: { blade: 6, moon: 2.25, halo: 12 },
  leak: { swing: 9, off: (35 * Math.PI) / 180, gaze: 800, self: 2200 },
  first: [2, 2, 2],
  last: [6, 10, 16, 24, 34],
  next: 1500,
  birds: 20,
  quiet: 1000,
  fall: 45,
  end: 2600,
} as const;
const BOX = { left: 14, top: 40, right: GROVE.w - 14, bottom: GROVE.h - 16 };

export interface Bamboo extends Point {
  id: number;
  /** 잘린 때와 눕는 쪽 */
  cut: number | null;
  dir: number;
}
export interface Mob extends Point {
  id: number;
  hp: number;
  dir: number;
  /** 몸을 젖힌 때 */
  windAt: number | null;
  restUntil: number;
  born: number;
  /** 맞고 날아가는 때와 쪽 */
  deadAt: number | null;
  fly: number;
}
export interface GroveInput {
  x: number;
  y: number;
  run: boolean;
  dash: boolean;
  attack: boolean;
  held: boolean;
  aim?: number;
}
export type GroveEvent =
  | { type: 'swing'; heavy: boolean }
  | { type: 'leak' }
  | { type: 'gazed' }
  | { type: 'cut'; x: number; y: number; n: number }
  | { type: 'hit'; x: number; y: number; both: boolean; dead: boolean }
  | { type: 'many'; n: number }
  | { type: 'back' }
  | { type: 'ouch' }
  | { type: 'dash' }
  | { type: 'wave'; n: number }
  | { type: 'birds' }
  | { type: 'quiet' }
  | { type: 'fallAll' };

interface Shot {
  m: Moon;
  /** 이번 휘두르기 */
  no: number;
  /** 새어 나간 것이 벨 대나무 */
  leak: number | null;
}
export type Grove = ReturnType<typeof createGrove>;

const spin = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createGrove(rng: Rng, last: boolean) {
  const { me: ME, foe: FOE } = GROVE;
  let t = 0;
  let events: GroveEvent[] = [];
  const me = {
    x: GROVE.w / 2,
    y: GROVE.h / 2 + 40,
    dir: -Math.PI / 2,
    moving: false,
    swing: null as { heavy: boolean; at: number; dir: number; done: boolean } | null,
    chargeAt: null as number | null,
    dash: null as { until: number; dx: number; dy: number } | null,
    dashAt: 0,
    safeUntil: -1e9,
    hurtAt: -1e9,
  };
  const bamboos: Bamboo[] = [];
  for (let tries = 0; bamboos.length < GROVE.bamboos && tries < 4000; tries++) {
    const at = {
      x: BOX.left + 20 + rng.next() * (BOX.right - BOX.left - 40),
      y: BOX.top + 50 + rng.next() * (BOX.bottom - BOX.top - 60),
    };
    if (Math.hypot(at.x - me.x, at.y - me.y) < 70) continue;
    if (bamboos.some((b) => Math.hypot(b.x - at.x, b.y - at.y) < 58)) continue;
    bamboos.push({ ...at, id: bamboos.length, cut: null, dir: 0 });
  }
  let mobs: Mob[] = [];
  let shots: Shot[] = [];
  let halos: { h: Halo; no: number }[] = [];
  let waves: number[] = [...(last ? GROVE.last : GROVE.first)];
  let nextAt = 600;
  let count = 0;
  let swings = 0;
  let cuts = 0;
  let kills = 0;
  let leakAt: number | null = null;
  let clearAt: number | null = null;
  let fallAt: number | null = null;
  let felled = 0;
  let most = 0;
  /** 휘두르기 하나가 벤 수 */
  const tally = new Map<number, number>();
  const alive = () => mobs.filter((m) => m.deadAt === null);

  function spawn(n: number) {
    for (let i = 0; i < n; i++) {
      let at = { x: me.x, y: me.y };
      for (let k = 0; k < 30; k++) {
        const a = rng.next() * Math.PI * 2;
        const far = 190 + rng.next() * (last ? 90 : 30);
        at = { x: me.x + Math.cos(a) * far, y: me.y + Math.sin(a) * far * 0.95 };
        const inside =
          at.x > BOX.left + 12 && at.x < BOX.right - 12 && at.y > BOX.top && at.y < BOX.bottom - 12;
        if (inside && !bamboos.some((b) => b.cut === null && near(b, at, 26))) break;
        at = {
          x: Math.min(BOX.right - 14, Math.max(BOX.left + 14, at.x)),
          y: Math.min(BOX.bottom - 14, Math.max(BOX.top + 14, at.y)),
        };
      }
      mobs.push({
        ...at,
        id: count++,
        hp: FOE.hp,
        dir: Math.atan2(me.y - at.y, me.x - at.x),
        windAt: null,
        restUntil: 0,
        born: t + i * (last ? 25 : 200),
        deadAt: null,
        fly: 0,
      });
    }
    events.push({ type: 'wave', n });
  }
  const near = (a: Point, b: Point, r: number) => Math.hypot(a.x - b.x, a.y - b.y) < r;

  function hurt(m: Mob, damage: number, from: Point, no: number, both: boolean) {
    if (m.deadAt !== null) return;
    m.hp -= damage;
    m.windAt = null;
    m.restUntil = Math.max(m.restUntil, t + 260);
    const dead = m.hp <= 0;
    if (dead) {
      m.deadAt = t;
      m.fly = Math.atan2(m.y - from.y, m.x - from.x);
      kills++;
      const n = (tally.get(no) ?? 0) + 1;
      tally.set(no, n);
      most = Math.max(most, n);
      if (n === 5 || n === 10) events.push({ type: 'many', n });
    }
    events.push({ type: 'hit', x: m.x, y: m.y, both, dead });
  }
  function cut(b: Bamboo, dir: number) {
    if (b.cut !== null) return;
    b.cut = t;
    b.dir = dir;
    cuts++;
    events.push({ type: 'cut', x: b.x, y: b.y, n: cuts });
    if (last && cuts === GROVE.birds) events.push({ type: 'birds' });
  }

  /** 겨눈 데서 비켜난 쪽의 대나무 하나를 벤다 */
  function leak(dir: number) {
    leakAt = t;
    const left = bamboos.filter((b) => b.cut === null);
    const score = (b: Bamboo) => {
      const far = Math.hypot(b.x - me.x, b.y - me.y);
      const off = Math.abs(spin(Math.atan2(b.y - me.y, b.x - me.x) - dir));
      return Math.abs(off - GROVE.leak.off) * 120 + Math.abs(far - 120);
    };
    const to = left.reduce((a, b) => (score(b) < score(a) ? b : a));
    const a = Math.atan2(to.y - me.y, to.x - me.x);
    const m = throwMoon(me, a, null, Math.hypot(to.x - me.x, to.y - me.y) + 30);
    shots.push({ m, no: swings, leak: to.id });
    me.dir = a;
    for (const f of alive()) {
      f.windAt = null;
      f.dir = Math.atan2(to.y - f.y, to.x - f.x);
    }
    events.push({ type: 'leak' });
  }
  const gazing = () => leakAt !== null && t < leakAt + GROVE.leak.gaze;

  function strike() {
    const s = me.swing!;
    const how = s.heavy ? GROVE.heavy : GROVE.light;
    for (const m of alive()) {
      const far = Math.hypot(m.x - me.x, m.y - me.y);
      if (t < m.born || far > ME.r + how.reach + FOE.r) continue;
      const off = Math.abs(spin(Math.atan2(m.y - me.y, m.x - me.x) - s.dir));
      if (how.arc < 360 && off > (how.arc * Math.PI) / 360 + FOE.r / Math.max(12, far)) continue;
      hurt(m, GROVE.hurt.blade, me, swings, last);
    }
    if (last) {
      if (s.heavy) halos.push({ h: throwHalo(me), no: swings });
      else shots.push({ m: throwMoon(me, s.dir, 'me'), no: swings, leak: null });
    } else if (leakAt === null && swings >= GROVE.leak.swing) leak(s.dir);
  }
  function swing(heavy: boolean, aim: number | undefined) {
    let dir = aim ?? me.dir;
    if (aim === undefined) {
      // 가까운 적을 알아서 겨눈다
      const close = alive()
        .filter((m) => t >= m.born && near(m, me, 130))
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (close) dir = Math.atan2(close.y - me.y, close.x - me.x);
    }
    me.dir = dir;
    me.swing = { heavy, at: t, dir, done: false };
    swings++;
    events.push({ type: 'swing', heavy });
  }

  function stepMe(input: GroveInput, dt: number) {
    if (me.swing && !me.swing.done && t >= me.swing.at + (me.swing.heavy ? 90 : 70)) {
      me.swing.done = true;
      strike();
    }
    if (me.swing && t >= me.swing.at + (me.swing.heavy ? GROVE.heavy.ms : GROVE.light.ms))
      me.swing = null;
    if (gazing()) {
      me.moving = false;
      me.chargeAt = null;
      return;
    }
    if (input.dash && t >= me.dashAt && !me.dash) {
      const go = Math.hypot(input.x, input.y) > 0.2 ? Math.atan2(input.y, input.x) : me.dir;
      me.dash = { until: t + GROVE.dash.ms, dx: Math.cos(go), dy: Math.sin(go) };
      me.dashAt = t + GROVE.dash.rest;
      me.safeUntil = Math.max(me.safeUntil, t + 280);
      me.chargeAt = null;
      events.push({ type: 'dash' });
    }
    if (input.attack && !me.swing) {
      swing(false, input.aim);
      me.chargeAt = input.held ? t : null;
    } else if (input.held && me.chargeAt === null && !me.swing) me.chargeAt = t;
    else if (!input.held && me.chargeAt !== null) {
      if (t - me.chargeAt >= GROVE.heavy.charge && !me.swing) swing(true, input.aim);
      me.chargeAt = null;
    }
    const far = Math.hypot(input.x, input.y);
    me.moving = far > 0.1;
    let [vx, vy] = [0, 0];
    if (me.dash) {
      [vx, vy] = [me.dash.dx * GROVE.dash.speed, me.dash.dy * GROVE.dash.speed];
      if (t >= me.dash.until) me.dash = null;
    } else if (me.moving) {
      const slow = me.swing || me.chargeAt !== null ? ME.slow : input.run ? ME.run : 1;
      const k = (ME.walk * slow) / Math.max(1, far);
      [vx, vy] = [input.x * k, input.y * k];
      if (!me.swing) me.dir = Math.atan2(input.y, input.x);
    }
    if (input.aim !== undefined && !me.swing) me.dir = input.aim;
    me.x += (vx * dt) / 1000;
    me.y += (vy * dt) / 1000;
    keep(me, ME.r);
  }
  /** 대나무와 벽에 막힌다 */
  function keep(p: Point, r: number) {
    for (const b of bamboos) {
      if (b.cut !== null) continue;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      const gap = r * 0.7 + GROVE.trunk;
      if (d >= gap || d === 0) continue;
      p.x = b.x + ((p.x - b.x) / d) * gap;
      p.y = b.y + ((p.y - b.y) / d) * gap;
    }
    p.x = Math.min(BOX.right - r, Math.max(BOX.left + r, p.x));
    p.y = Math.min(BOX.bottom - r, Math.max(BOX.top + r, p.y));
  }

  function stepMobs(dt: number) {
    const list = alive();
    for (const m of list) {
      if (t < m.born || gazing()) continue;
      const [dx, dy] = [me.x - m.x, me.y - m.y];
      const d = Math.hypot(dx, dy) || 1;
      if (m.windAt !== null) {
        if (t < m.windAt + FOE.windup) continue;
        m.windAt = null;
        m.restUntil = t + FOE.rest;
        if (d < FOE.reach + 14 && t >= me.safeUntil && !me.dash) {
          me.safeUntil = t + 900;
          me.hurtAt = t;
          events.push({ type: 'ouch' });
        }
        continue;
      }
      if (t < m.restUntil) continue;
      m.dir = Math.atan2(dy, dx);
      if (d < FOE.reach) {
        m.windAt = t;
        continue;
      }
      m.x += ((dx / d) * FOE.speed * dt) / 1000;
      m.y += ((dy / d) * FOE.speed * dt) / 1000;
      for (const o of list) {
        if (o === m) continue;
        const gap = Math.hypot(m.x - o.x, m.y - o.y);
        if (gap >= FOE.r * 1.7 || gap === 0) continue;
        m.x += ((m.x - o.x) / gap) * 0.9;
        m.y += ((m.y - o.y) / gap) * 0.9;
      }
      // 대나무를 돌아간다
      const was = { x: m.x, y: m.y };
      keep(m, FOE.r);
      if (Math.hypot(m.x - was.x, m.y - was.y) > 0.3) {
        const side = m.id % 2 ? 1 : -1;
        m.x += ((-dy / d) * side * FOE.speed * dt) / 1000;
        m.y += ((dx / d) * side * FOE.speed * dt) / 1000;
      }
    }
    mobs = mobs.filter((m) => m.deadAt === null || t - m.deadAt < 700);
  }

  function stepShots(dt: number) {
    const bodies = alive()
      .filter((m) => t >= m.born)
      .map((m) => ({ id: m.id, x: m.x, y: m.y, r: FOE.r }));
    const hitAll = (ids: number[], damage: number, from: Point, no: number) => {
      for (const id of ids)
        hurt(
          mobs.find((m) => m.id === id)!,
          damage,
          from,
          no,
          false,
        );
    };
    shots = shots.filter((s) => {
      const was = { x: s.m.x, y: s.m.y };
      const out = stepMoon(
        s.m,
        { home: s.leak === null ? me : null, bodies: s.leak === null ? bodies : [], box: BOX },
        dt,
      );
      for (const b of bamboos)
        if (b.cut === null && near(b, s.m, GROVE.trunk + 20) && (s.leak ?? b.id) === b.id)
          cut(b, Math.atan2(s.m.y - was.y, s.m.x - was.x));
      hitAll(out.hits, GROVE.hurt.moon, was, s.no);
      if (out.done && s.leak === null) events.push({ type: 'back' });
      return !out.done;
    });
    halos = halos.filter(({ h, no }) => {
      const out = stepHalo(h, bodies, dt);
      const r = h.from + (h.to - h.from) * Math.min(1, h.t / h.ms);
      for (const b of bamboos)
        if (b.cut === null && near(b, h, r)) cut(b, Math.atan2(b.y - h.y, b.x - h.x));
      hitAll(out.hits, GROVE.hurt.halo, h, no);
      return !out.done;
    });
  }

  function stepStory() {
    const left = alive().length;
    if (waves.length > 0) {
      if (left <= (last ? 2 : 0) && nextAt === Infinity) nextAt = t + (last ? GROVE.next : 500);
      if (t >= nextAt) {
        spawn(waves[0]!);
        waves = waves.slice(1);
        nextAt = Infinity;
      }
      return;
    }
    if (left > 0) return;
    if (clearAt === null) {
      clearAt = t;
      if (last) events.push({ type: 'quiet' });
    }
    if (!last) {
      // 다 벴는데 아직 안 샜으면 다음 헛휘두르기에. 그래도 안 휘두르면 손이 제멋대로 나간다
      if (leakAt === null) {
        swings = Math.max(swings, GROVE.leak.swing - 1);
        if (t - clearAt > GROVE.leak.self && !me.swing) swing(false, undefined);
      }
      return;
    }
    if (t < clearAt + GROVE.quiet) return;
    if (fallAt === null) {
      fallAt = t;
      events.push({ type: 'fallAll' });
    }
    // 가까운 것부터 차례로 눕는다
    while (felled < (t - fallAt) / GROVE.fall) {
      felled++;
      const b = bamboos
        .filter((o) => o.cut === null)
        .sort((p, q) => Math.hypot(p.x - me.x, p.y - me.y) - Math.hypot(q.x - me.x, q.y - me.y))[0];
      if (b) cut(b, Math.atan2(b.y - me.y, b.x - me.x));
    }
  }

  return {
    me,
    bamboos,
    get mobs() {
      return mobs;
    },
    get shots() {
      return shots;
    },
    get halos() {
      return halos;
    },
    get t() {
      return t;
    },
    get leakAt() {
      return leakAt;
    },
    get fallAt() {
      return fallAt;
    },
    get quiet() {
      return last && clearAt !== null && fallAt === null;
    },
    gazing,
    get done() {
      if (last) return fallAt !== null && t > fallAt + GROVE.end;
      return clearAt !== null && leakAt !== null && t > Math.max(clearAt, leakAt) + 1700;
    },
    score: () => ({ kills, cuts, swings, most }),
    step(input: GroveInput, dt: number): GroveEvent[] {
      events = [];
      t += dt;
      const was = leakAt !== null && gazing();
      stepMe(input, dt);
      stepMobs(dt);
      stepShots(dt);
      stepStory();
      if (!was && leakAt !== null && t - dt < leakAt + GROVE.leak.gaze && !gazing())
        events.push({ type: 'gazed' });
      return events;
    },
  };
}
