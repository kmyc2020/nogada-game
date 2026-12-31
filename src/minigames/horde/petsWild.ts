/** 굴에서 만나는 나머지 펫 아홉의 청소법(M9-101, jobs/abyss.md §2.4). 첫 판의 일곱은 pets.ts */
import {
  addFire,
  clampX,
  clampY,
  gap,
  KINDS,
  near,
  ROOM,
  smite,
  standing,
  toward,
  type Horde,
  type Mob,
  type PetId,
  type Zone,
} from './horde';
import { broad, bunch, hold, lay, more, move, open, thick, told, type Trick } from './petKit';

export const PIT = { r: 62, n: 8, dig: 350, ms: 4000 } as const;
const BEE = { n: 8, every: 90, ms: 3000, speed: 260 } as const;
export const CAGE = { r: 130, ms: 5000, burn: 500 } as const;
const DARK = { r: 230, wait: 300, ms: 4000 } as const;
/** 땅속으로 `under`, 솟아 있기 `up` */
export const HOLE = { r: 66, n: 3, under: 330, up: 230, speed: 1300, fly: 430 } as const;
const RAIN = { ms: 1600, r: 34, burn: 2500, every: 90 } as const;
const MOON = { wait: 450, ms: 3000 } as const;
export const WHALE = { wait: 250, up: 1500 } as const;
const BOLT = { every: 60, n: 20 } as const;
export const BREATH = { wait: 450, ms: 700, wide: 96, long: 620, sweep: 0.9, every: 175 } as const;

const small = (m: Mob) => m.kind !== 'boss' && open(m);
const upright = (m: Mob) => m.kind !== 'boss' && standing(m) && m.mode !== 'tied';

export const WILD: Record<
  Exclude<PetId, 'pup' | 'goat' | 'hog' | 'spider' | 'imugi' | 'tiger' | 'pony'>,
  Trick
> = {
  /** 가장 많이 모인 곳에 구덩이를 판다 */
  badger(h, p, run, dt) {
    const age = h.t - run.at;
    if (run.n === 0) {
      const at = bunch(h, PIT.r);
      [run.x, run.y] = [clampX(at.x, 40), clampY(at.y, 40)];
      run.n = 1;
    }
    const r = broad(p, PIT.r);
    move(p, { x: run.x, y: run.y }, 900, dt);
    if (run.n === 1 && age >= PIT.dig) {
      run.n = 2;
      told(h, p, 'hit');
      const ids = new Set<number>();
      lay(h, { kind: 'pit', x: run.x, y: run.y, r, dir: 0, until: h.t + PIT.ms, ids, k: p.k });
      const boss = near(h, run, r).filter((m) => m.kind === 'boss');
      smite(
        h,
        boss.map((m) => m.id),
        3,
        null,
        { by: 'pet', from: run, k: p.k },
      );
    }
    return age > PIT.dig + 250;
  },
  /** 가까운 여덟을 하나씩 쏜다. 쏘인 놈은 뛰어다니며 부딪힌다 */
  bee(h, p, run) {
    if (h.t - run.at < (run.n + 1) * BEE.every) return false;
    run.n++;
    const mark = h.mobs
      .filter((m) => (upright(m) || m.kind === 'boss') && m.mode !== 'amok' && !run.ids.has(m.id))
      .sort((a, b) => gap(a, h.me) - gap(b, h.me))[0];
    if (!mark) return true;
    run.ids.add(mark.id);
    [p.x, p.y] = [mark.x, clampY(mark.y - 12, 14)];
    smite(h, [mark.id], 1, null, { by: 'pet', from: p, k: p.k });
    told(h, p, 'hit');
    if (mark.kind !== 'boss' && mark.mode !== 'down') {
      const a = toward(h.me, mark) + ((mark.id * 0.7) % 1.6) - 0.8;
      hold(h, mark, 'held', BEE.ms);
      mark.mode = 'amok';
      [mark.kx, mark.ky] = [Math.cos(a) * BEE.speed, Math.sin(a) * BEE.speed];
    }
    return run.n >= more(p, BEE.n);
  },
  /** 불 고리로 우리를 친다. 안의 것은 못 나오고 밖의 것은 못 들어온다 */
  fox(h, p, run, dt) {
    const age = h.t - run.at;
    const r = broad(p, CAGE.r);
    if (run.n === 0) {
      run.n = 1;
      const at = bunch(h, r);
      [run.x, run.y] = [clampX(at.x, 60), clampY(at.y, 60)];
      const ids = new Set(
        h.mobs.filter((m) => m.kind !== 'boss' && gap(m, run) < r).map((m) => m.id),
      );
      lay(h, { kind: 'cage', x: run.x, y: run.y, r, dir: 0, until: h.t + CAGE.ms, ids, k: p.k });
      told(h, p, 'hit');
    }
    // 고리를 그리며 한 바퀴 뛴다
    const a = run.dir + (age / 500) * Math.PI * 2;
    move(
      p,
      { x: clampX(run.x + Math.cos(a) * r, 14), y: clampY(run.y + Math.sin(a) * r, 14) },
      2200,
      dt,
    );
    return age > 500;
  },
  /** 땅을 파고들어 가장 많이 모인 발밑에서 솟는다. 세 번 드나들며 위의 것을 사방으로 날린다 */
  weasel(h, p, run, dt) {
    const age = h.t - run.at - run.n * (HOLE.under + HOLE.up);
    const r = broad(p, HOLE.r);
    if (run.dir === 0) {
      // 졸개가 없으면 보스 발밑으로
      const rest = h.mobs.filter((m) => m.kind !== 'boss' && open(m));
      const at = rest.length > 0 ? bunch(h, r) : (h.mobs.find((m) => m.kind === 'boss') ?? h.me);
      [run.x, run.y, run.dir] = [clampX(at.x, 30), clampY(at.y, 30), 1];
    }
    if (run.dir === 1) {
      move(p, run, HOLE.speed, dt);
      if (age < HOLE.under) return false;
      [p.x, p.y, run.dir] = [run.x, run.y, 2];
      told(h, p, 'hit');
      const ids = near(h, p, r)
        .filter(open)
        .map((m) => m.id);
      const spot = { x: p.x, y: p.y };
      const dir = (m: Mob) => (gap(m, spot) < 4 ? m.id * 2.4 : toward(spot, m));
      smite(h, ids, 2, { dir, speed: HOLE.fly }, { by: 'pet', from: spot, k: p.k });
    }
    if (age < HOLE.under + HOLE.up) return false;
    run.n++;
    run.dir = 0;
    return run.n >= HOLE.n + p.form;
  },
  /** 깃털로 어둠을 드리운다. 나를 못 보고 저희끼리 때린다 */
  crow(h, p, run, dt) {
    const age = h.t - run.at;
    move(p, { x: h.me.x, y: clampY(h.me.y - 60, 14) }, 500, dt);
    if (run.n === 0 && age >= DARK.wait) {
      run.n = 1;
      told(h, p, 'hit');
      const r = broad(p, DARK.r);
      const at = { x: h.me.x, y: h.me.y };
      lay(h, {
        kind: 'dark',
        ...at,
        r,
        dir: 0,
        until: h.t + DARK.ms,
        ids: new Set(),
        k: p.k,
      });
      for (const m of near(h, at, r)) if (upright(m)) hold(h, m, 'dark', DARK.ms);
      const boss = near(h, at, r).filter((m) => m.kind === 'boss');
      smite(
        h,
        boss.map((m) => m.id),
        4,
        null,
        { by: 'pet', from: at, k: p.k },
      );
    }
    return age > DARK.wait + 300;
  },
  /** 방을 한 바퀴 돌며 불비를 뿌린다 */
  phoenix(h, p, run) {
    const age = h.t - run.at;
    const q = Math.min(1, age / RAIN.ms);
    const a = run.dir + q * Math.PI * 2;
    // 바깥으로 한 바퀴, 가운데로 조금 말려 든다
    const wide = 1 - q * 0.35;
    const [x, y] = [ROOM.w / 2 + Math.cos(a) * 190 * wide, ROOM.h / 2 + Math.sin(a) * 170 * wide];
    p.face = x < p.x ? -1 : 1;
    [p.x, p.y, p.moving] = [x, y, true];
    const r = broad(p, RAIN.r);
    if (age >= run.n * RAIN.every) {
      run.n++;
      addFire(h, p, r, RAIN.burn);
      told(h, p, 'hit');
    }
    const ids = near(h, p, r + 14)
      .filter((m) => open(m) && !run.ids.has(m.id))
      .map((m) => m.id);
    for (const id of ids) run.ids.add(id);
    smite(h, ids, 3, { dir: (m) => toward(p, m), speed: 500 }, { by: 'pet', from: p, k: p.k });
    return q >= 1;
  },
  /** 달빛이 방 안 모두의 그림자를 못 박는다 */
  rabbit(h, p, run, dt) {
    const age = h.t - run.at;
    move(p, { x: ROOM.w / 2, y: 130 }, 700, dt);
    if (run.n === 0 && age >= MOON.wait) {
      run.n = 1;
      told(h, p, 'hit');
      const ms = MOON.ms + p.form * 250;
      lay(h, {
        kind: 'moon',
        x: ROOM.w / 2,
        y: ROOM.h / 2,
        r: 400,
        dir: 0,
        until: h.t + ms,
        ids: new Set(),
        k: p.k,
      });
      for (const m of h.mobs) if (upright(m)) hold(h, m, 'held', ms);
      const boss = h.mobs.filter((m) => m.kind === 'boss');
      smite(
        h,
        boss.map((m) => m.id),
        6,
        null,
        { by: 'pet', from: p, k: p.k },
      );
    }
    return age > MOON.wait + 400;
  },
  /** 모두 떠올랐다가 한꺼번에 떨어진다 */
  whale(h, p, run, dt) {
    const age = h.t - run.at;
    move(p, { x: ROOM.w / 2, y: ROOM.h / 2 }, 700, dt);
    if (run.n === 0 && age >= WHALE.wait) {
      run.n = 1;
      told(h, p, 'hit');
      lay(h, {
        kind: 'sky',
        x: ROOM.w / 2,
        y: ROOM.h / 2,
        r: 400,
        dir: 0,
        until: h.t + WHALE.up,
        ids: new Set(),
        k: p.k,
      });
      for (const m of h.mobs) {
        if (!upright(m)) continue;
        hold(h, m, 'held', WHALE.up + 200);
        m.aloft = h.t + WHALE.up;
        run.ids.add(m.id);
      }
    }
    if (age < WHALE.wait + WHALE.up) return false;
    const all = h.mobs
      .filter((m) => (m.kind === 'boss' && open(m)) || (run.ids.has(m.id) && open(m)))
      .map((m) => m.id);
    smite(h, all, 4, { dir: (m) => toward(p, m), speed: 520 }, { by: 'pet', from: p, k: p.k });
    told(h, p, 'end');
    return true;
  },
  /** 번개가 다음 놈, 그다음 놈에게 뛴다 */
  steed(h, p, run) {
    if (h.t - run.at < 200 + run.n * BOLT.every) return false;
    const from = run.n === 0 ? { x: p.x, y: p.y - 20 } : { x: run.x, y: run.y };
    const next = h.mobs
      .filter((m) => open(m) && m.mode !== 'down' && !run.ids.has(m.id))
      .sort((a, b) => gap(a, from) - gap(b, from))[0];
    run.n++;
    if (!next) return true;
    run.ids.add(next.id);
    [run.x, run.y] = [next.x, next.y];
    h.events.push({ type: 'bolt', from, to: { x: next.x, y: next.y } });
    smite(
      h,
      [next.id],
      next.kind === 'boss' ? 5 : 3,
      { dir: (m) => toward(from, m), speed: 420 },
      { by: 'pet', from, k: p.k },
    );
    return run.n >= more(p, BOLT.n);
  },
  /** 숨을 들이켜고, 숨결이 가장 많은 쪽을 훑는다 */
  dragon(h, p, run) {
    const age = h.t - run.at;
    if (run.n === 0) {
      run.n = 1;
      [p.x, p.y] = [clampX(h.me.x, 30), clampY(h.me.y - 26, 30)];
      run.dir = thick(h, p, 420, h.me.dir);
      p.face = Math.cos(run.dir) < 0 ? -1 : 1;
      // 맞기 전에 숨부터 들이켠다: 줄기가 어디로 갈지 보인다
      lay(h, {
        kind: 'breath',
        x: p.x,
        y: p.y,
        r: broad(p, BREATH.wide),
        dir: run.dir,
        until: h.t + BREATH.wait + BREATH.ms,
        ids: new Set(),
        k: p.k,
      });
    }
    const q = (age - BREATH.wait) / BREATH.ms;
    const zone = h.zones.find((z) => z.kind === 'breath');
    const dir = run.dir + (Math.max(0, Math.min(1, q)) - 0.5) * BREATH.sweep;
    if (zone) zone.dir = dir;
    if (q < 0) return false;
    if (q >= 1) return true;
    if (age - BREATH.wait < (run.n - 1) * BREATH.every) return false;
    run.n++;
    told(h, p, 'hit', dir);
    const wide = broad(p, BREATH.wide) / 2;
    const ids = h.mobs
      .filter((m) => {
        const [dx, dy] = [m.x - p.x, m.y - p.y];
        const along = dx * Math.cos(dir) + dy * Math.sin(dir);
        const off = Math.abs(dy * Math.cos(dir) - dx * Math.sin(dir));
        return open(m) && along > -10 && along < BREATH.long && off < wide + KINDS[m.kind].r;
      })
      .map((m) => m.id);
    smite(h, ids, 4, { dir: () => dir, speed: 640 }, { by: 'pet', from: p, k: p.k });
    return false;
  },
};

/** 다시 차는 때. 굴에서는 내 펫의 시간(`mateDef`)이 온다 */
export const WILD_COOL = {
  badger: 6600,
  bee: 6000,
  fox: 5400,
  crow: 7200,
  weasel: 5400,
  phoenix: 4800,
  rabbit: 4800,
  whale: 6000,
  steed: 4200,
  dragon: 14400,
} as const;

/** 구덩이와 불 고리가 하는 일. 나머지 자리는 그림뿐이다 */
export function stepZones(h: Horde): void {
  if (h.zones.length === 0) return;
  for (const z of h.zones) {
    if (z.kind === 'pit') pit(h, z);
    else if (z.kind === 'cage') cage(h, z);
  }
  h.zones = h.zones.filter((z) => h.t < z.until);
}
function pit(h: Horde, z: Zone): void {
  const done = h.t >= z.until;
  for (const m of h.mobs) {
    if (!z.ids.has(m.id)) {
      if (z.ids.size >= PIT.n || done || !upright(m) || gap(m, z) > z.r) continue;
      z.ids.add(m.id);
      hold(h, m, 'held', z.until - h.t);
      smite(h, [m.id], 1, null, { by: 'pet', from: z, k: z.k });
    }
    if (m.mode !== 'held') continue;
    // 가장자리로 미끄러져 내려가 가운데에서 버둥거린다
    const d = gap(m, z);
    const seat = z.r * 0.55;
    if (d > seat) {
      m.x += ((z.x - m.x) / d) * 3;
      m.y += ((z.y - m.y) / d) * 3;
    }
    m.moving = true;
    if (!done) continue;
    m.mode = 'stun';
    m.until = h.t + 700;
  }
}
function cage(h: Horde, z: Zone): void {
  for (const m of near(h, z, z.r + 16)) {
    if (!small(m) || m.mode === 'down') continue;
    const inside = z.ids.has(m.id);
    const d = gap(m, z);
    const edge = inside ? z.r - KINDS[m.kind].r : z.r + KINDS[m.kind].r;
    if (inside ? d < edge : d > edge || d < z.r - 24) continue;
    const a = toward(z, m);
    [m.x, m.y] = [
      clampX(z.x + Math.cos(a) * edge, KINDS[m.kind].r),
      clampY(z.y + Math.sin(a) * edge, KINDS[m.kind].r),
    ];
    if (h.t < m.trod) continue;
    m.trod = h.t + CAGE.burn;
    const dir = inside ? a + Math.PI : a;
    smite(h, [m.id], 1, { dir: () => dir, speed: 330 }, { by: 'pet', from: m, k: z.k });
  }
}
/** 둘레가 보이는 자리인가(그릴 때 바닥에 깐다) */
export const isGround = (z: Zone) => z.kind !== 'breath' && z.kind !== 'sky';
