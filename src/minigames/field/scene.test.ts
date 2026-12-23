import { describe, expect, it } from 'vitest';
import { ARENA } from '../../core/duel';
import { getGameData } from '../../data';
import rawMap from '../../data/tryField.json';
import { canStand, groundAt } from '../../world/walk';
import type { InputFrame, PadKey, PadPointer } from '../engine/types';
import { createFieldScene, type FieldPlan, type FieldResult } from './index';
import { fieldWalk, placeArena, type FieldMap } from './map';

const data = getGameData();
const map = rawMap as unknown as FieldMap;
const STEP = 1000 / 60;

interface Look {
  phase: 'walk' | 'fight';
  me: { x: number; y: number };
  hp: number;
  beaten: number;
  foes: { id: string; x: number; y: number; mode: string }[];
  origin: { x: number; y: number } | null;
  cam: { x: number; y: number };
  duel: {
    me: { hp: number };
    foe: { x: number; y: number; hp: number; maxHp: number; phase: string };
  } | null;
}

function harness(over: Partial<FieldPlan> = {}) {
  let result: FieldResult | null = null;
  const plan: FieldPlan = {
    map,
    combat: data.combat,
    seed: 'field-test',
    weaponId: 'style.sword',
    maxHp: 90,
    attackMul: 1.35,
    foods: [{ emoji: '🍙', heal: 20 }],
    items: data.itemById,
    ...over,
  };
  const scene = createFieldScene(plan, { finish: (r) => (result = r), labels: {} });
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
  step();
  return { step, look, tap, result: () => result };
}
type H = ReturnType<typeof harness>;

/** 적 쪽으로 다가가며 공격을 두드린다 */
function brawl(h: H, onStep?: () => void) {
  for (let i = 0; i < 60 * 120 && h.look().phase === 'fight' && !h.result(); i++) {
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

describe('필드: 대숲', () => {
  it('싸움터는 둘을 모두 품고 비탈과 물을 피한다', () => {
    for (const f of map.foes)
      for (const [dx, dy] of [
        [40, 0],
        [-40, 0],
        [0, 40],
        [0, -40],
      ] as const) {
        const foe = { x: f.at[0], y: f.at[1] };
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
        expect(bad).toBeLessThan(18);
      }
  });

  it('땅을 눌러 숲 끝까지 걸어갈 수 있다(부딪힌 적은 싸워 이기며)', () => {
    const h = harness({ maxHp: 5000 });
    for (let i = 0; i < 60 * 240 && !h.result(); i++) {
      if (h.look().phase === 'fight') brawl(h);
      else if (i % 60 === 0) h.tap(638, 20);
      else h.step();
    }
    expect(h.result()?.outcome).toBe('through');
  });

  it('여섯 마리를 모두 찾아가 이길 수 있고, 싸우는 동안에도 뒤에도 비탈과 물에 빠지지 않는다', () => {
    const h = harness({ maxHp: 20_000 });
    const bare = fieldWalk(map, 5, true);
    const full = fieldWalk(map, 5);
    for (let n = 0; n < map.foes.length; n++) {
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
    expect(h.look().beaten).toBe(6);
    h.step();
    expect(h.result()).toBeNull();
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

  it('쓰러지면 끝난다', () => {
    const h = harness({ maxHp: 8 });
    for (let i = 0; i < 60 * 120 && !h.result(); i++) {
      const f = h.look().foes[0]!;
      if (h.look().phase === 'walk' && i % 30 === 0) h.tap(f.x, f.y);
      else h.step();
    }
    expect(h.result()?.outcome).toBe('lost');
  });
});
