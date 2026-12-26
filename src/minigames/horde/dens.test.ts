/** 굴의 저마다 다른 방 여덟(M9-101 나): 방마다 할 일을 하는 봇이 1분 반 안에 끝낸다 */
import { describe, expect, it } from 'vitest';
import type { DenId } from '../../core/abyssDens';
import { createRng } from '../../core/rng';
import { BRIDGE, startDen, TILE } from './dens';
import {
  addMob,
  EXIT,
  emptyHorde,
  gap,
  near,
  standing,
  toward,
  type Horde,
  type HordeEvent,
  type Mob,
} from './horde';
import { IDLE, type HordeInput } from './me';
import { isClear, stepHorde } from './play';

const DT = 1000 / 60;
const go = (a: number): Partial<HordeInput> => ({ x: Math.cos(a), y: Math.sin(a) });
/** 가장 가까운 것에게 가서 친다 */
function chase(h: Horde, list: readonly { x: number; y: number }[], reach = 46) {
  const [m] = [...list].sort((a, b) => gap(a, h.me) - gap(b, h.me));
  if (!m) return {};
  const a = toward(h.me, m);
  const beat = Math.floor(h.t / DT);
  const move = gap(m, h.me) > reach - 14 && go(a);
  // 등딱지에게는 꾹 눌렀다 놓는다
  if ('kind' in m && m.kind === 'shell')
    return { ...move, aim: a, attack: beat % 60 === 0, held: beat % 60 < 55 };
  return { ...move, aim: a, attack: gap(m, h.me) < reach && beat % 9 === 0 };
}
/** 가는 길을 막는 것은 치면서 간다 */
function pass(h: Horde, to: { x: number; y: number }) {
  const a = toward(h.me, to);
  const block = near(h, h.me, 44).find(standing);
  return {
    ...go(a),
    aim: block ? toward(h.me, block) : a,
    attack: !!block && Math.floor(h.t / DT) % 9 === 0,
  };
}
const foes = (h: Horde, ok: (m: Mob) => boolean = () => true) =>
  h.mobs.filter((m) => m.mode !== 'flat' && m.mode !== 'down' && m.mode !== 'fly' && ok(m));

const WAY = [
  { x: 480, y: 440 },
  { x: 480, y: 275 },
  { x: 80, y: 275 },
  { x: 80, y: 110 },
  { x: 280, y: 110 },
];
/** 방마다 할 일을 아는 봇 */
const BOTS: Record<DenId, () => (h: Horde) => Partial<HordeInput>> = {
  shrooms: () => (h) => {
    const pops = foes(h, (m) => m.kind === 'pop' && m.fuse === 0);
    if (near(h, h.me, 90).some((m) => m.fuse > 0)) return go(toward(h.me, { x: 280, y: 290 }));
    return pops.length ? chase(h, pops) : {};
  },
  tops: () => (h) =>
    chase(
      h,
      foes(h, (m) => m.mode !== 'spin'),
    ),
  gold: () => (h) => {
    const gold = foes(h, (m) => m.kind === 'gold');
    return h.t < 35000 && gold.length > 0 ? chase(h, gold) : pass(h, EXIT);
  },
  pour: () => (h) => {
    const rock = h.den!.rocks.find((r) => r.plug === null);
    if (!rock) return chase(h, foes(h));
    const mouth = h
      .den!.mouths.filter((m) => m.open)
      .sort((a, b) => gap(a, rock) - gap(b, rock))[0]!;
    // 바위 뒤로 돌아가 구멍 쪽으로 친다
    const a = toward(mouth, rock);
    const back = { x: rock.x + Math.cos(a) * 46, y: rock.y + Math.sin(a) * 46 };
    if (gap(back, h.me) < 16)
      return { aim: toward(rock, mouth), attack: Math.floor(h.t / DT) % 9 === 0 };
    const side = Math.cos(toward(h.me, back) - toward(h.me, rock)) > 0.8 && gap(h.me, rock) < 90;
    const to = side ? toward(h.me, rock) + 1.5 : toward(h.me, back);
    return { ...pass(h, back), ...go(to) };
  },
  bridge: () => {
    let i = 0;
    return (h) => {
      if (gap(h.me, WAY[i]!) < 24 && i < WAY.length - 1) i++;
      return pass(h, WAY[i]!);
    };
  },
  drums: () => (h) => {
    const drums = foes(h, (m) => m.kind === 'drum');
    return drums.length ? chase(h, drums) : chase(h, foes(h));
  },
  crumble: () => (h) =>
    chase(
      h,
      foes(h, (m) => m.fuse === 0),
    ),
  dark: () => (h) => {
    const next = h.den!.torches.find((t) => !t.lit)!;
    if (h.den!.flame < h.t + 500) {
      const lit = h.den!.torches.filter((t) => t.lit);
      return pass(h, lit.sort((a, b) => gap(a, h.me) - gap(b, h.me))[0]!);
    }
    const at = pass(h, next);
    return gap(next, h.me) < 24 ? { ...at, x: 0, y: 0 } : at;
  },
};

function open(id: DenId, floor: number, seed: string) {
  const h = emptyHorde();
  h.cap = 36;
  h.auto = true;
  h.seats = floor > 20 ? { near: 4, far: 2 } : { near: 3, far: 1 };
  const rng = createRng(seed);
  const den = startDen(h, id, floor, 24 + floor, rng);
  return { h, den, rng };
}
type Hand = (h: Horde) => Partial<HordeInput>;
function play({ h, rng }: ReturnType<typeof open>, bot: Hand, ms: number) {
  const seen: HordeEvent[] = [];
  const end = h.t + ms;
  while (h.t < end && !isClear(h)) {
    stepHorde(h, { ...IDLE, ...bot(h) }, rng, DT);
    seen.push(...h.events);
    h.events.length = 0;
  }
  return seen;
}

describe('방 여덟', () => {
  it.each((Object.keys(BOTS) as DenId[]).flatMap((id) => [4, 18, 58].map((f) => [id, f] as const)))(
    '%s %d층: 할 일을 하면 1분 반 안에 살아서 끝난다',
    (id, floor) => {
      const room = open(id, floor, `${id}${floor}`);
      play(room, BOTS[id](), 90_000);
      expect(room.den.done).toBe(true);
      expect(room.h.me.hp).toBeGreaterThan(0);
    },
  );
  it.each(['pour', 'dark', 'drums'] as const)('%s: 싸우기만 해서는 안 끝난다', (id) => {
    const room = open(id, 8, id);
    const { me } = room.h;
    play(
      room,
      (h) => {
        me.hp = 100;
        return chase(
          h,
          foes(h, (m) => !m.rooted),
        );
      },
      40_000,
    );
    expect(room.den.done).toBe(false);
  });
  it('외나무다리: 밀린 졸개는 떨어지고 나는 안 떨어진다', () => {
    const room = open('bridge', 14, 'b');
    const seen = play(room, BOTS.bridge(), 90_000);
    expect(seen.some((e) => e.type === 'den' && e.what === 'fall')).toBe(true);
    const again = open('bridge', 14, 'b');
    again.h.mobs = [];
    again.h.queue = [];
    play(again, () => ({ y: -1 }), 3000);
    expect(again.h.me.y).toBeGreaterThan(440 - BRIDGE.half);
  });
  it('무너지는 방: 다 비운 뒤에는 가장자리로 걸어도 떨어지지 않고, 흔들리던 판도 멎는다', () => {
    const rng = createRng('den/after');
    const h = emptyHorde();
    const den = startDen(h, 'crumble', 13, 20, rng);
    h.tame = true;
    [h.mobs, h.queue, h.waves] = [[], [], []];
    den.tiles[8]!.gone = true;
    den.tiles[5]!.fallAt = 900;
    [h.me.x, h.me.y] = [90, 250];
    stepHorde(h, { ...IDLE }, rng, DT);
    expect(isClear(h)).toBe(true);
    h.done = true;
    for (let i = 0; i < 120; i++) stepHorde(h, { ...IDLE, x: 0, y: 1 }, rng, DT);
    expect(den.fell).toBe(false);
    expect(den.tiles[5]).toMatchObject({ fallAt: 0, gone: false });
  });
  it('무너지는 방: 꺼져도 남은 바닥은 이어져 있고, 가장자리로 밀면 떨어진다', () => {
    const room = open('crumble', 58, 'c');
    const { h, den } = room;
    h.tame = true;
    h.queue = [];
    h.waves = [];
    for (let i = 0; i < 16; i++) {
      den.tiles[i]!.cracks = 99;
      addMob(h, 'wrig', { x: 280, y: 60 }, room.rng);
      Object.assign(h.me, { x: 280, y: 80 });
      play(room, () => ({}), 1600);
    }
    const gone = den.tiles.map((t) => t.gone);
    expect(gone.filter(Boolean).length).toBe(TILE.most);
    expect(gone[1] || gone[2]).toBe(false);
    expect(den.fell).toBe(false);
    // 꺼진 판의 바로 옆에 서서 그쪽으로 민다
    const mid = (t: { x: number; y: number }) => ({ x: t.x + TILE.w / 2, y: t.y + TILE.h / 2 });
    const [from, to] = den.tiles.flatMap((t) => {
      const next = den.tiles.find((o) => o.gone && gap(o, t) <= TILE.w);
      return t.gone || !next ? [] : [[mid(t), mid(next)] as const];
    })[0]!;
    Object.assign(h.me, { ...from, hp: 100 });
    // 아직 나올 것이 남아 방이 끝나지 않게
    Object.assign(h, { cap: 0, queue: ['wrig'] });
    den.done = false;
    const seen = play(room, () => go(toward(from, to)), 4000);
    expect(den.fell).toBe(true);
    expect(seen.some((e) => e.type === 'dead')).toBe(false);
  });
});
