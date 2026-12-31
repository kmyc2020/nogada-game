/** 얼음 위의 싸움의 방 셋(jobs/ice.md §2): 익히기·뒤집기·갈고리 곰 */
import type { Rng } from '../../core/rng';
import { startBear } from './bear';
import { toughen } from './cave';
import { emptyHorde, gap, toward, type Horde, type HordePet, type Kind } from './horde';
import { climb, emptyFloe, movePlate, plateOf, shakeOff } from './ice';
import { COOL } from './pets';

export type IceRoom = 0 | 1 | 2;
const many = (kind: Kind, n: number): Kind[] => Array.from({ length: n }, () => kind);

export const CLASH = {
  first: 6000,
  every: 8500,
  warn: 1200,
  go: 450,
  back: 2400,
  rim: 52,
} as const;
const EVERY = 170;

export function startIce(room: IceRoom, rng: Rng, cap: number, falls = 0): Horde {
  const h = emptyHorde();
  h.room = room;
  h.cap = cap;
  const f = emptyFloe();
  h.floe = f;
  // 두 번 쓰러지면 말없이 덤비는 수를 줄인다
  h.seats = falls >= 2 ? { near: 1, far: 1 } : { near: 2, far: 1 };
  h.hurt = falls >= 2 ? 0.7 : 1;
  h.auto = true;
  h.autoAt = 4000;
  const pet = (id: HordePet['id'], i: number): HordePet => ({
    id,
    x: h.me.x - 24 + i * 48,
    y: h.me.y + 34,
    face: 1,
    moving: false,
    ready: 3500 + i * 2500,
    k: 1,
    cool: COOL[id],
    form: 0,
    run: null,
  });
  if (room === 0) {
    // 엎는 맛을 먼저 본 뒤에 강아지가 돕는다
    f.plates = [plateOf(280, 260, 150)];
    h.pets = [{ ...pet('pup', 0), ready: 15000 }];
    h.queue = many('wrig', 12);
    h.waves = [
      { when: 5, kinds: [...many('thud', 2), ...many('wrig', 10)] },
      // 판이 가득 찬다: 한 번에 엎을 자리
      { when: 4, kinds: [...many('thud', 4), ...many('wrig', 12)] },
    ];
  } else if (room === 1) {
    f.plates = [plateOf(150, 350, 104), plateOf(410, 350, 104), plateOf(280, 140, 104)];
    Object.assign(h.me, { x: 150, y: 350 });
    h.pets = [pet('pup', 0), pet('badger', 1)];
    h.queue = [...many('wrig', 10), ...many('belly', 2)];
    h.waves = [
      { when: 5, kinds: [...many('thud', 2), ...many('wrig', 9), ...many('belly', 2)] },
      { when: 5, kinds: [...many('thud', 3), ...many('wrig', 8), ...many('belly', 2)] },
    ];
    f.clashAt = CLASH.first;
  } else {
    f.plates = [plateOf(280, 262, 210)];
    f.holes = [{ x: 280, y: 132, r: 44, from: -1e9, until: Infinity }];
    f.thin = [
      { x: 160, y: 215 },
      { x: 400, y: 215 },
      { x: 190, y: 375 },
      { x: 370, y: 375 },
    ];
    Object.assign(h.me, { x: 280, y: 370 });
    h.pets = [pet('pup', 0), pet('badger', 1)];
    startBear(h, rng);
    h.queue = many('wrig', 8);
    h.waves = Array.from({ length: 30 }, () => ({ when: 2, kinds: many('wrig', 8) }));
  }
  for (const p of h.pets) [p.x, p.y] = [h.me.x + (p.id === 'pup' ? -26 : 26), h.me.y + 34];
  return h;
}

/** 물에서 기어오른다. 판이 여럿이면 내가 없는 판부터 */
export function surface(h: Horde, rng: Rng): void {
  const f = h.floe!;
  const others = f.plates.map((_, i) => i).filter((i) => gap(f.plates[i]!, h.me) > f.plates[i]!.r);
  const on = others.length > 0 ? rng.pick(others)! : 0;
  // 내 코앞에서는 안 나온다
  const a = toward(f.plates[on]!, h.me) + Math.PI + rng.range(-2.2, 2.2);
  const m = climb(h, h.queue.shift()!, on, a, rng);
  if (f.cave) toughen(m);
  h.spawnAt = h.t + EVERY;
}

/** 판이 살랑거리고, 때가 되면 둘이 부딪힌다 */
export function stepPlates(h: Horde): void {
  const f = h.floe!;
  if (f.plates.length < 2) return;
  if (!f.clash && h.t >= f.clashAt && !h.done && !h.over) {
    const [a, b] = ([
      [0, 1],
      [1, 2],
      [2, 0],
    ][f.clashes % 3] ?? [0, 1]) as [number, number];
    const [p, q] = [f.plates[a]!, f.plates[b]!];
    const far = (gap(p, q) - p.r - q.r) / 2 + 5;
    const w = toward(p, q);
    const step = { x: Math.cos(w) * far, y: Math.sin(w) * far };
    f.clashes++;
    f.clash = {
      a,
      b,
      at: h.t,
      from: [
        { x: p.x, y: p.y },
        { x: q.x, y: q.y },
      ],
      to: [
        { x: p.x + step.x, y: p.y + step.y },
        { x: q.x - step.x, y: q.y - step.y },
      ],
    };
    h.events.push({ type: 'swell', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  }
  const c = f.clash;
  const busy = new Set(c ? [c.a, c.b] : []);
  f.plates.forEach((p, i) => {
    if (busy.has(i)) return;
    // 떠 있는 티만 난다: 5px 안에서 살랑
    const want = {
      x: p.home.x + Math.sin(h.t / 1500 + i * 2) * 5,
      y: p.home.y + Math.cos(h.t / 1800 + i * 1.3) * 5,
    };
    movePlate(h, i, { x: p.x + (want.x - p.x) * 0.03, y: p.y + (want.y - p.y) * 0.03 });
  });
  if (!c) return;
  const t = h.t - c.at;
  const both = [c.a, c.b] as const;
  if (t < CLASH.warn) return;
  const hit = CLASH.warn + CLASH.go;
  if (t < hit) {
    const q = ((t - CLASH.warn) / CLASH.go) ** 2;
    both.forEach((i, k) => movePlate(h, i, between(c.from[k]!, c.to[k]!, q)));
    return;
  }
  if (f.clashAt <= h.t) {
    f.clashAt = h.t + CLASH.every;
    both.forEach((i, k) => movePlate(h, i, c.to[k]!));
    both.forEach((i) => shakeOff(h, i, CLASH.rim));
    const [p, q] = [f.plates[c.a]!, f.plates[c.b]!];
    h.events.push({ type: 'clash', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, dir: toward(p, q) });
  }
  const q = Math.min(1, (t - hit) / CLASH.back);
  both.forEach((i, k) => movePlate(h, i, between(c.to[k]!, c.from[k]!, q * q * (3 - 2 * q))));
  if (q >= 1) f.clash = null;
}
const between = (a: { x: number; y: number }, b: { x: number; y: number }, q: number) => ({
  x: a.x + (b.x - a.x) * q,
  y: a.y + (b.y - a.y) * q,
});
