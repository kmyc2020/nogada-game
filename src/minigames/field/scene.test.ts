import { describe, expect, it } from 'vitest';
import { ARENA } from '../../core/duel';
import { getGameData } from '../../data';
import { canStand, groundAt } from '../../world/walk';
import type { InputFrame, PadKey, PadPointer } from '../engine/types';
import type { Action } from '../../core/actions';
import { maxHpOf } from '../../core/field';
import { fieldTripFor } from '../../core/fieldPlan';
import { addToInventory } from '../../core/inventory';
import { reduce } from '../../core/reducer';
import { addPet } from '../../core/pets';
import { createInitialState, type GameState } from '../../core/state';
import { xpForLevel } from '../../core/growth';
import { minutesLeftOf } from '../../core/time';
import type { BigLoad } from '../../core/wild';
import { lordPlan } from '../../core/wildPlan';
import { createFieldScene, type FieldPlan } from './index';
import { fieldWalk, placeArena } from './map';

const data = getGameData();
const map = data.fieldById['field.bamboo']!;
const STEP = 1000 / 60;

interface Look {
  phase: 'walk' | 'fight' | 'gate';
  me: { x: number; y: number };
  left: boolean;
  nodes: { x: number; y: number; taken: boolean }[];
  hp: number;
  beaten: number;
  foes: { id: string; x: number; y: number; mode: string; hp: number }[];
  felled: { x: number; y: number; landed: boolean }[];
  origin: { x: number; y: number } | null;
  big: number[];
  lair: { rank: number; use: string | null; lord: { mode: string } | null } | null;
  path(x: number, y: number): { x: number; y: number }[] | null;
  cam: { x: number; y: number };
  duel: {
    me: { hp: number };
    foe: { x: number; y: number; hp: number; maxHp: number; phase: string };
  } | null;
}

/** 무기와 주먹밥을 챙겨 대숲에 나선 사람 */
function hiker(seed = 'field-scene', ready?: (s: GameState) => void): GameState {
  const s = structuredClone(createInitialState(data, { seed, now: 0 }));
  s.player.gradeId = 'grade.g2';
  s.tools.owned.push('tool.weapon.sword1');
  s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
  addToInventory(s.inventory, 'supply.riceball', 4);
  ready?.(s);
  const foods = Array.from({ length: 4 }, () => 'supply.riceball');
  return reduce(s, { type: 'field/enter', to: map.id, foods, bombs: 0 }, data).state;
}

/** 진짜 규칙에 이어진 장면. hp를 주면 그만큼 튼튼하게 해서 규칙 대신 모두 받아 준다 */
function harness(
  over: {
    state?: GameState;
    hp?: number;
    start?: [number, number];
    peek?: FieldPlan['peek'];
    dig?: Pick<FieldPlan, 'dig' | 'digs'>;
    /** 첫 장면에서 이미 누르고 있는 글쇠 */
    first?: PadKey[];
    road?: Pick<FieldPlan, 'road' | 'meetRoad'>;
    /** 숲의 주인이 사는 숲(M9-98) */
    lord?: boolean;
    pack?: BigLoad;
    /** 나무 넘기기를 배웠다(M9-82). 적은 이 자리에만 둔다 */
    fell?: [number, number][];
    /** 넘어뜨릴 적을 모두 센 적으로 */
    tough?: true;
  } = {},
) {
  let state = over.state ?? hiker();
  const sent: Action[] = [];
  const rejected: string[] = [];
  const trip = fieldTripFor(state, data)!;
  if (over.hp) {
    trip.hp = over.hp;
    trip.fighter = { ...trip.fighter, maxHp: over.hp };
  }
  if (over.fell) trip.foes = over.fell.map((at, i) => ({ ...trip.foes[i]!, at }));
  if (over.tough) for (const foe of trip.foes) foe.crew = true;
  const plan: FieldPlan = {
    trip,
    ...(over.fell && { fell: true }),
    params: data.fields.params,
    combat: data.combat,
    start: over.start ?? map.spawn,
    ...(over.peek && { peek: over.peek }),
    season: 'season.summer',
    minutesLeft: minutesLeftOf(state, data),
    foods: trip.belt.map((itemId) => ({ itemId, emoji: '🍙', heal: 20 })),
    items: data.itemById,
    glows: {},
    keys: {},
    work: null,
    meet: null,
    signs: map.exits.map((e) => e.to),
    bag: {},
    name: map.name,
    hint: true,
    fade: true,
    road: null,
    lord: over.lord ? lordPlan(state, data, map) : null,
    ...(over.pack && { pack: over.pack }),
    ...over.road,
    ...over.dig,
  };
  const scene = createFieldScene(plan, {
    finish: () => {},
    labels: {},
    report(action) {
      sent.push(action);
      if (over.hp) return { ok: true };
      const r = reduce(state, action, data);
      const no = r.events.find((e) => e.type === 'action/rejected');
      if (no?.type === 'action/rejected') rejected.push(`${action.type}: ${no.reason}`);
      state = r.state;
      return { ok: !no, minutesLeft: minutesLeftOf(state, data) };
    },
  });
  let t = 0;
  let held = new Set<PadKey>();
  let pointers: PadPointer[] = [];
  /** keys: 누르고 있는 글쇠, finger: 닿아 있는 손가락 */
  const step = (keys: PadKey[] = [], finger: { x: number; y: number } | null = null) => {
    t += STEP;
    const next = new Set(keys);
    const now = finger ? [{ id: 1, ...finger, startX: finger.x, startY: finger.y }] : [];
    const frame: InputFrame = {
      events: [],
      isDown: false,
      heldMs: 0,
      x: 180,
      y: 320,
      dragDx: 0,
      moveDx: 0,
      axis: 0,
      pad: {
        pointers: now,
        pressed: pointers.length === 0 ? now : [],
        keys: next,
        keyPressed: keys.filter((k) => !held.has(k)),
      },
    };
    held = next;
    pointers = now;
    scene.update(STEP, frame, t);
  };
  const look = () => scene.inspect!() as unknown as Look;
  /** 필드의 한 곳을 톡 누른다 */
  const tap = (x: number, y: number) => {
    const { cam } = look();
    step([], { x: x - cam.x, y: y - cam.y });
    step();
  };
  // 카메라가 자리를 잡은 뒤부터 누른다
  step(over.first);
  return { step, look, tap, sent, rejected, state: () => state, left: () => look().left };
}
type H = ReturnType<typeof harness>;

/** 적 쪽으로 다가가며 공격을 두드린다 */
function brawl(h: H, onStep?: () => void) {
  for (let i = 0; i < 60 * 120 && h.look().phase === 'fight' && !h.left(); i++) {
    const { me, duel, origin } = h.look();
    const dx = duel!.foe.x + origin!.x - me.x;
    const dy = duel!.foe.y + origin!.y - me.y;
    const keys: PadKey[] = [];
    if (dx > 24) keys.push('right');
    if (dx < -24) keys.push('left');
    if (dy > 24) keys.push('down');
    if (dy < -24) keys.push('up');
    if (i % 12 < 3) keys.push('attack');
    h.step(keys);
    onStep?.();
  }
}

describe('나무 넘기기(M9-82)', () => {
  const chop = (h: H) => {
    h.step(['attack']);
    for (let i = 0; i < 90; i++) h.step();
  };
  it('나무 앞에서 공격하면 줄에 있던 적이 깔린다. 옆에 있던 적은 그대로다', () => {
    const h = harness({
      start: [604, 1440],
      fell: [
        [720, 1390],
        [720, 1290],
      ],
    });
    h.step(['right']);
    chop(h);
    const { felled } = h.look();
    expect(felled).toEqual([{ x: 640, y: 1436, landed: true }]);
    expect(h.look().foes.map((f) => f.mode === 'gone')).toEqual([true, false]);
    expect(h.rejected).toEqual([]);
    expect(h.look().beaten).toBe(1);
  });
  it('센 적이 둘 깔리면 둘 다 반만 남는다', () => {
    const h = harness({
      hp: 9999,
      start: [604, 1440],
      fell: [
        [716, 1390],
        [722, 1394],
      ],
      tough: true,
    });
    const full = h.look().foes.map((f) => f.hp);
    h.step(['right']);
    chop(h);
    expect(h.look().duel).not.toBeNull();
    expect(h.look().foes.map((f) => f.hp)).toEqual(full.map((n) => Math.ceil(n / 2)));
  });
  it('물 위로 넘기면 다리가 된다', () => {
    const h = harness({ start: [240, 1106], fell: [] });
    expect(h.look().path(240, 996)!.length).toBeGreaterThan(0);
    const around = h.look().path(240, 996)!;
    h.step(['up']);
    chop(h);
    const over = h.look().path(240, 996)!;
    const long = (p: { x: number; y: number }[]) =>
      p.reduce((n, q, i) => n + (i ? Math.hypot(q.x - p[i - 1]!.x, q.y - p[i - 1]!.y) : 0), 0);
    expect(long(over)).toBeLessThan(long(around) / 3);
  });
  it('안 배웠으면 아무 일도 없다', () => {
    const h = harness({ start: [604, 1440] });
    h.step(['up']);
    chop(h);
    expect(h.look().felled).toEqual([]);
  });
});

describe('필드: 대숲', () => {
  it('싸움터는 둘을 모두 품고 비탈과 물을 피한다', () => {
    const [doorX, doorY] = map.doors[0]!.at;
    const around = [
      [40, 0],
      [-40, 0],
      [0, 40],
      [0, -40],
    ] as const;
    const pairs = [
      ...map.foes.spots.flatMap((at) => around.map((by) => [at, by] as const)),
      // 우두머리는 문 앞으로 나오고 나는 그 아래에 있다
      [
        [doorX, doorY + 56],
        [0, 60],
      ] as const,
    ];
    for (const [at, [dx, dy]] of pairs) {
      const foe = { x: at[0], y: at[1] };
      const me = { x: foe.x + dx, y: foe.y + dy };
      const o = placeArena(map, me, foe);
      for (const p of [me, foe]) {
        expect(p.x - o.x).toBeGreaterThan(ARENA.left + 30);
        expect(p.x - o.x).toBeLessThan(ARENA.right - 30);
        expect(p.y - o.y).toBeGreaterThan(ARENA.top + 30);
        expect(p.y - o.y).toBeLessThan(ARENA.bottom - 30);
      }
      let bad = 0;
      for (let x = ARENA.left; x <= ARENA.right; x += 20)
        for (let y = ARENA.top; y <= ARENA.bottom; y += 20)
          if (['hill', 'sea'].includes(groundAt(map, x + o.x, y + o.y))) bad += 1;
      expect(bad, `${at}`).toBeLessThan(18);
    }
  });

  it('땅을 눌러 숲 끝까지 걸어갈 수 있다(부딪힌 적은 싸워 이기며)', () => {
    const h = harness({ hp: 5000 });
    for (let i = 0; i < 60 * 240 && !h.left(); i++) {
      if (h.look().phase === 'fight') brawl(h);
      else if (i % 60 === 0) h.tap(638, 20);
      else h.step();
    }
    expect(h.sent.at(-1)).toEqual({ type: 'field/go', to: 'field.flatrock' });
  });

  it('나온 적을 모두 찾아가 이길 수 있고, 싸우는 동안에도 뒤에도 비탈과 물에 빠지지 않는다', () => {
    const h = harness({ hp: 20_000 });
    const bare = fieldWalk(map, 5, true);
    const full = fieldWalk(map, 5);
    const all = h.look().foes.length;
    expect(all).toBeGreaterThanOrEqual(map.foes.count[0]);
    for (let n = 0; n < all; n++) {
      for (let i = 0; i < 60 * 60 && h.look().phase === 'walk'; i++) {
        const f = h.look().foes[n]!;
        if (f.mode === 'gone') break;
        if (i % 30 === 0) h.tap(f.x, f.y);
        else h.step();
      }
      if (h.look().foes[n]!.mode === 'gone') continue;
      expect(h.look().phase).toBe('fight');
      brawl(h, () => {
        const { me } = h.look();
        expect(canStand(bare.def, me.x, me.y + 12, 5)).toBe(true);
      });
      expect(h.look().phase).toBe('walk');
      const { me } = h.look();
      expect(canStand(full.def, me.x, me.y + 12, 5)).toBe(true);
    }
    expect(h.look().beaten).toBe(all);
    h.step();
    expect(h.left()).toBe(false);
  });

  it('먼저 때리면 적이 어지러운 채로 싸움이 시작된다', () => {
    const h = harness();
    const f = h.look().foes[0]!;
    h.tap(f.x, f.y);
    for (let i = 0; i < 60 * 20 && h.look().phase === 'walk'; i++) {
      const foe = h.look().foes[0]!;
      if (i % 20 === 0) h.tap(foe.x, foe.y);
      else h.step();
    }
    const { duel } = h.look();
    expect(duel!.foe.phase).toBe('stunned');
    expect(duel!.foe.hp).toBeLessThan(duel!.foe.maxHp);
  });

  it('쫓기다가 멀리 달아나면 적이 돌아간다', () => {
    const h = harness();
    // 길 위로 올라가 알아보게 한 뒤 되돌아 달아난다
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 30 && !seen.has('chase'); i++) {
      if (i % 40 === 0) h.tap(300, 1290);
      else h.step();
      seen.add(h.look().foes[0]!.mode);
    }
    expect(seen.has('chase')).toBe(true);
    for (let i = 0; i < 60 * 12 && !seen.has('back'); i++) {
      if (i % 40 === 0) h.tap(900, 1380);
      else h.step();
      seen.add(h.look().foes[0]!.mode);
    }
    expect(seen.has('back')).toBe(true);
    expect(h.look().phase).toBe('walk');
  });

  it('쓰러지면 진 것으로 알리고 나들이가 끝난다', () => {
    const state = structuredClone(hiker());
    state.fields.out!.hp = 6;
    const h = harness({ state });
    for (let i = 0; i < 60 * 120 && !h.left(); i++) {
      const f = h.look().foes[0]!;
      if (h.look().phase === 'walk' && i % 30 === 0) h.tap(f.x, f.y);
      else h.step();
    }
    expect(h.rejected).toEqual([]);
    expect(h.state().fields.out).toBeNull();
  });

  it('두고 온 보따리에 다가가면 한 번만 집고, 든 것이 배낭에 담긴다(M9-76d)', () => {
    const [x, y] = map.spawn;
    const state = hiker('bundle', (s) => {
      const bag = { 'herb.bellflower': 3 };
      s.fields.bundles = [{ no: 1, field: map.id, at: [x, y - 20], day: 1, bag, haul: [] }];
    });
    const h = harness({ state });
    for (let i = 0; i < 60; i++) h.step();
    expect(h.sent.filter((a) => a.type === 'field/bundle')).toHaveLength(1);
    expect(h.rejected).toEqual([]);
    expect(h.state().fields.bundles).toEqual([]);
    expect(h.state().fields.out!.bag).toEqual({ 'herb.bellflower': 3 });
  });

  it('두드려 얻은 것과 이긴 전리품이 규칙의 배낭과 맞고, 문으로 나가면 창고에 들어간다', () => {
    // 셋을 줍는 동안 붙은 싸움을 다 견딜 만큼 몸을 단련한 사람
    const state = structuredClone(hiker());
    state.self.points.body = 60;
    state.fields.out!.hp = maxHpOf(state, data);
    const h = harness({ state });
    const go = (x: number, y: number, done: () => boolean) => {
      for (let i = 0; i < 60 * 90 && !done() && !h.left(); i++) {
        if (h.look().phase === 'fight') brawl(h);
        else if (i % 40 === 0) h.tap(x, y);
        else h.step();
      }
    };
    for (let n = 0; n < 3; n++) {
      const { x, y } = h.look().nodes[n]!;
      go(x, y, () => h.look().nodes[n]!.taken);
    }
    expect(h.look().nodes.filter((n) => n.taken).length).toBeGreaterThanOrEqual(3);
    const bag = { ...h.state().fields.out!.bag };
    expect(Object.keys(bag).length).toBeGreaterThan(0);
    go(480, 1510, () => false);
    expect(h.rejected).toEqual([]);
    const s = h.state();
    expect(s.fields.out).toBeNull();
    for (const [id, qty] of Object.entries(bag))
      expect(
        s.inventory.reduce((n, l) => n + (l.itemId === id ? l.qty : 0), 0),
      ).toBeGreaterThanOrEqual(qty);
  });

  it('돌문을 두드리면 우두머리가 나와 싸우고, 문의 결과로 알린다', () => {
    const h = harness({ hp: 20_000 });
    const [x, y] = map.doors[0]!.at;
    for (
      let i = 0;
      i < 60 * 180 && Math.hypot(h.look().me.x - x, h.look().me.y - y - 20) > 60;
      i++
    ) {
      if (h.look().phase === 'fight') brawl(h);
      else if (i % 40 === 0) h.tap(x, y + 36);
      else h.step();
    }
    expect(h.sent).toContainEqual({ type: 'field/light', door: 'door.boar' });
    h.step(['item']);
    expect(h.look().phase).toBe('fight');
    brawl(h);
    const last = h.sent.filter((a) => a.type === 'field/door').at(-1);
    expect(last).toMatchObject({ door: 'door.boar', result: { outcome: 'won' } });
  });

  it('둘째 펫도 뒤를 따라온다(M8-08e)', () => {
    const state = structuredClone(hiker());
    state.pets.with = [];
    for (const id of ['pet.goat', 'pet.magpie']) addPet(state, data, id);
    expect(harness({ state }).look()).toMatchObject({ pet: 'pet.goat', buddy: 'pet.magpie' });
  });

  it('못 여는 숨은 곳 옆에서도 다쳤으면 음식을 먹는다', () => {
    const state = structuredClone(hiker());
    state.fields.out!.hp = 10;
    const store = map.secrets[0]!;
    const h = harness({ state, start: [...store.at] });
    h.step(['item']);
    expect(h.sent.map((a) => a.type)).toContain('field/eat');
  });

  it('쪽지를 지녔으면 먹는 단추로 발밑을 파고, 다쳤으면 먹는 것이 먼저다', () => {
    const dug: number[] = [];
    let held = true;
    const plan = {
      digs: () => held,
      dig: (at: { y: number }) => {
        dug.push(at.y);
        return { say: 'dug' as const };
      },
    };
    const h = harness({ dig: plan });
    h.step(['item']);
    expect(dug).toEqual([h.look().me.y + 12]);
    h.step();
    held = false;
    h.step(['item']);
    expect(dug).toHaveLength(1);
    const hurt = structuredClone(hiker());
    hurt.fields.out!.hp = 10;
    held = true;
    const h2 = harness({ state: hurt, dig: plan });
    h2.step(['item']);
    expect(dug).toHaveLength(1);
    expect(h2.sent.map((a) => a.type)).toContain('field/eat');
  });

  it('숨은 곳을 첫눈에 열어도 거절당하는 말을 보내지 않는다', () => {
    const { id } = data.jobs.explore;
    const state = hiker('spot', (s) => {
      s.fame.points[data.fameByJob[id]!.id] = 1_000_000;
    });
    const store = map.secrets.find((s) => s.open.by === 'trick')!;
    const h = harness({ state, start: [...store.at], first: ['item'] });
    for (let i = 0; i < 5; i++) h.step([]);
    expect(h.sent.map((a) => a.type)).toContain('field/secret');
    expect(h.rejected).toEqual([]);
  });

  it('날이 저물어 못 나가면 안쪽으로 물러서고 계속 걸을 수 있다', () => {
    const state = structuredClone(hiker());
    state.clock = { ...state.clock, hour: data.game.calendar.dayEndHour - 1, minute: 45 };
    const h = harness({ state });
    for (let i = 0; i < 60 * 3; i++) h.step(['down']);
    expect(h.rejected[0]).toBe('field/go: not-enough-time');
    expect(h.left()).toBe(false);
    expect(h.look().me.y).toBeLessThan(map.height - 34);
  });
});

describe('문틈 엿보기', () => {
  it('두드리면 먼저 묻고, 들어간다고 해야 싸움이 붙는다', async () => {
    const [x, y] = map.doors[0]!.at;
    const answers = [false, true];
    const asked: string[] = [];
    const h = harness({
      hp: 9999,
      start: [x, y + 50],
      peek: (door) => {
        asked.push(door.foeId);
        return Promise.resolve(answers[asked.length - 1]! ? door : null);
      },
    });
    const knock = async () => {
      h.step(['item']);
      await Promise.resolve();
      await Promise.resolve();
      h.step();
      return h.look().phase;
    };
    expect(await knock()).toBe('walk');
    expect(await knock()).toBe('fight');
    expect(asked).toEqual(['foe.boar', 'foe.boar']);
  });
});

describe('길에서 만난 일 (M8-08b ②)', () => {
  const at = map.road!.at;
  const foe = {
    foeId: 'foe.raccoon',
    hp: 0.1,
    damage: 0.1,
    loot: [{ itemId: 'loot.fur', qty: 2 }],
  };
  const none = { fed: 0, blown: 0, minutesLeft: 600, got: [] };
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('가까이 가면 한 번만 묻고, 떼 한가운데서 싸우기로 해도 거리를 두고 싸워 이긴 것을 알린다', async () => {
    let asked = 0;
    const h = harness({
      hp: 9999,
      start: [at[0], at[1]],
      road: {
        road: { id: 'raccoons', at, must: true, foe },
        meetRoad: () => {
          asked += 1;
          return Promise.resolve({ ...none, kind: 'fight' as const });
        },
      },
    });
    await settle();
    h.step();
    const { me, duel, origin } = h.look();
    expect(h.look().phase).toBe('fight');
    expect(
      Math.hypot(duel!.foe.x + origin!.x - me.x, duel!.foe.y + origin!.y - me.y),
    ).toBeGreaterThan(20);
    brawl(h);
    expect(asked).toBe(1);
    expect(h.sent.at(-1)).toMatchObject({
      type: 'field/road',
      choice: 'fight',
      result: { outcome: 'won' },
    });
  });

  it('막는 일을 풀지 않고 길 끝으로 가면 나가는 대신 다시 묻는다', async () => {
    let asked = 0;
    const [ex, ey] = map.exits[1]!.at;
    const h = harness({
      hp: 9999,
      start: [ex, ey + 40],
      road: {
        road: { id: 'bridge', at, must: true, foe: null },
        meetRoad: () => {
          asked += 1;
          return Promise.resolve({ ...none, kind: 'done' as const });
        },
      },
    });
    for (let i = 0; i < 40 && asked === 0; i++) h.step(['up']);
    expect(asked).toBe(1);
    expect(h.sent.some((a) => a.type === 'field/go')).toBe(false);
    await settle();
    for (let i = 0; i < 90 && !h.left(); i++) h.step(['up']);
    expect(h.sent.at(-1)).toEqual({ type: 'field/go', to: map.exits[1]!.to });
  });
});

describe('전설 펫을 본 적 (M9-04)', () => {
  /** 산책하는 적 곁으로 다가가 보인 모습들 */
  const modesWith = (id: string) => {
    const h = harness({
      state: hiker('field-scene', (s) => {
        s.pets.with = [addPet(s, data, id).no];
      }),
    });
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 30 && !seen.has('chase') && !seen.has('cower'); i++) {
      if (i % 40 === 0) h.tap(300, 1290);
      else h.step();
      seen.add(h.look().foes[0]!.mode);
    }
    return { h, seen };
  };

  it('약한 적은 달아나다 떨고 쫓아오지 않는다', () => {
    const { seen } = modesWith('pet.white_cub');
    expect(seen.has('cower')).toBe(true);
    expect(seen.has('chase')).toBe(false);
  });

  it('일반 펫은 무서워하지 않는다', () => {
    const { seen } = modesWith('pet.puppy');
    expect(seen.has('chase')).toBe(true);
    expect(seen.has('flee')).toBe(false);
  });
});

describe('필드: 달리기', () => {
  /** 오른쪽으로 반 초 간 거리 */
  const gone = (h: H, keys: PadKey[]) => {
    const from = h.look().me.x;
    for (let i = 0; i < 30; i++) h.step(keys);
    return Math.abs(h.look().me.x - from);
  };

  it('누르고 있으면 달리고, 짧게 눌렀다 떼면 구른다. 단추는 켜고 끈다', () => {
    const { speed } = data.fields.params;
    const ratio = speed.run / speed.walk;
    const walk = gone(harness({ hp: 999 }), ['left']);
    expect(walk).toBeGreaterThan(40);
    expect(gone(harness({ hp: 999 }), ['left', 'dash']) / walk).toBeCloseTo(ratio, 1);

    const roller = harness({ hp: 999 });
    for (let i = 0; i < 4; i++) roller.step(['dash']);
    const still = roller.look().me;
    for (let i = 0; i < 20; i++) roller.step();
    const { me } = roller.look();
    expect(Math.hypot(me.x - still.x, me.y - still.y)).toBeGreaterThan(40);

    const phone = harness({ hp: 999 });
    phone.step([], { x: 40, y: 462 });
    phone.step();
    expect(gone(phone, ['left']) / walk).toBeCloseTo(ratio, 1);
    phone.step([], { x: 40, y: 462 });
    phone.step();
    expect(gone(harness({ hp: 999 }), ['left'])).toBeCloseTo(walk, 0);
  });
});

describe('숲의 주인(M9-98)', () => {
  /** 어제 이 숲에서 기척을 들은 사람. strong이면 멧돼지가 눕는다 */
  const known = (strong: boolean, hurt = 0) =>
    hiker('lord', (s) => {
      s.clock.day = 8;
      s.fields.wild[map.id] = { seen: 1, hurt, day: 8, rank: 0, roots: [] };
      if (!strong) return;
      s.self.xp = xpForLevel(data, 100);
      s.self.points.might = 99;
      s.tools.owned.push('tool.weapon.sword5');
      s.tools.equipped['slot.weapon'] = 'tool.weapon.sword5';
      const cub = addPet(s, data, 'pet.white_cub', { exp: xpForLevel(data, 50) });
      s.pets.with = [cub.no];
    });

  /** 길을 따라 걷는다 */
  function walkTo(h: H, x: number, y: number, until: () => boolean) {
    for (let i = 0; i < 60 * 40 && !until(); i++) {
      const { me, path } = h.look();
      const way = path(x, y) ?? [];
      const to = way.find((p) => Math.hypot(p.x - me.x, p.y - me.y - 12) > 8) ?? { x, y };
      const keys: PadKey[] = [];
      if (to.x - me.x > 5) keys.push('right');
      if (to.x - me.x < -5) keys.push('left');
      if (to.y - me.y - 12 > 5) keys.push('down');
      if (to.y - me.y - 12 < -5) keys.push('up');
      h.step(keys);
      if (h.look().phase === 'fight') brawl(h);
    }
  }

  it('산삼을 꾹 눌러 뽑아 지고 마을에 닿으면 장터를 지나고, 넘기면 돈이 된다', () => {
    const { roots, price } = map.owner!;
    // 첫 자리의 것은 멧돼지가 어귀까지 물어다 놓는다
    const [x, y] = roots[1]!;
    const h = harness({ state: known(true), lord: true, start: [x, y + 4] });
    expect(h.look().lair!.rank).toBe(5);
    h.step();
    expect(h.look().lair!.use).toBe('pick');
    for (let i = 0; i < 60 * 3 && h.look().big.length === 0; i++) h.step(['item']);
    expect(h.look().big).toEqual([1]);
    const before = h.state().player.money;
    walkTo(h, 480, 1530, () => h.look().phase === 'gate');
    expect(h.look().phase).toBe('gate');
    expect(h.left()).toBe(false);
    for (let i = 0; i < 60 * 4; i++) h.step();
    h.step(['attack']);
    expect(h.left()).toBe(true);
    expect(h.sent.at(-1)).toMatchObject({ type: 'field/go', big: { spots: [1], how: 'sell' } });
    expect(h.state().player.money - before).toBeGreaterThanOrEqual(price);
    expect(h.rejected).toEqual([]);
  });

  it('진 산삼은 장면이 새로 열려도 등에 있고, 늦어서 못 들어가도 어귀에서 고른 것이 남는다', () => {
    const pack: BigLoad = { spots: [1], how: 'sell' };
    // 해가 거의 다 졌다
    const state = structuredClone(known(true));
    const spare = minutesLeftOf(state, data) - 10;
    state.clock.hour += Math.floor(spare / 60);
    state.clock.minute += spare % 60;
    const h = harness({ state, lord: true, pack, start: [480, 1460] });
    h.step();
    expect(h.look().big).toEqual([1]);
    walkTo(h, 480, 1530, () => h.look().phase === 'gate');
    for (let i = 0; i < 60 * 4; i++) h.step();
    h.step(['item']);
    expect(h.rejected).toHaveLength(1);
    expect(h.left()).toBe(false);
    expect(h.look().phase).toBe('walk');
    expect(pack).toEqual({ spots: [1], how: 'brew' });
  });

  it('숲에서 다친 만큼 둥지의 싸움이 덜 찬 채로 시작한다', () => {
    const [x, y] = map.doors.find((d) => d.id === map.owner!.door)!.at;
    const rate = (hurt: number) => {
      const h = harness({ state: known(false, hurt), lord: true, start: [x, y + 60] });
      for (let i = 0; i < 60 * 4 && h.look().phase === 'walk'; i++)
        h.step(i % 20 < 4 ? ['item', 'up'] : ['up']);
      const { foe } = h.look().duel!;
      return foe.hp / foe.maxHp;
    };
    expect(rate(0)).toBe(1);
    expect(rate(0.6)).toBeCloseTo(0.4, 1);
  });

  it('주인이 없는 숲은 예전 그대로다', () => {
    const h = harness({ hp: 999 });
    h.step();
    expect(h.look().lair).toBeNull();
    expect(h.look().big).toEqual([]);
  });
});

/** 먹으면 바뀌는 몸(M9-107): 냇가에서 위로 한 번 구른다 */
describe('바뀐 몸으로 숲을 걷는다', () => {
  const roll = (body: 'puff' | 'toot' | 'dough' | null) => {
    const state = hiker('bodied', (s) => {
      if (body) s.kitchen.body = { day: s.clock.day, id: body };
    });
    const h = harness({ state, start: [330, 1085], hp: 500 });
    for (let i = 0; i < 150; i++) h.step(i === 5 ? ['up', 'dash'] : ['up']);
    return h.look().me.y;
  };
  it('뻥튀기와 방귀는 냇물을 날아 넘고, 여느 몸과 찰떡은 못 넘는다', () => {
    expect(roll('puff')).toBeLessThan(1000);
    expect(roll('toot')).toBeLessThan(1000);
    expect(roll('dough')).toBeGreaterThan(1050);
    expect(roll(null)).toBeGreaterThan(1050);
  });
});
