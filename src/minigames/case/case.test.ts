/** 수상한 사건 여섯 편(M9-40f): 자국만으로 답이 하나이고, 말은 꼭 한 자국과만 어긋난다. 판을 끝까지 풀어 본다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { CASES, TRAITS } from '../../ui/caseText';
import type { InputFrame } from '../engine/types';
import { SCENE_H, SCENE_W } from './art';
import { clashOf, createCaseScene, liesOf, NO_NOTES, type CaseResult } from './index';

const data = getGameData();
const { list } = data.cases;

describe('답이 하나로 정해진다', () => {
  it('데이터와 글이 짝이 맞는다', () => {
    expect(Object.keys(CASES).sort()).toEqual(list.map((c) => c.id).sort());
    expect(list).toHaveLength(6);
  });

  it.each(list.map((c) => c.id))('%s', (id) => {
    const book = CASES[id]!;
    const needs = book.clues.flatMap((c) => c.needs ?? []);
    const fits = book.folk.filter((p) => needs.every((n) => p.traits.includes(n)));
    // 자국이 가리키는 됨됨이를 모두 가진 이는 범인뿐
    expect(fits.map((p) => p.id)).toEqual([book.culprit]);
    // 자국 하나만으로는 정해지지 않는다
    expect(needs.length).toBeGreaterThanOrEqual(2);
    for (const n of needs)
      expect(book.folk.filter((p) => p.traits.includes(n)).length, n).toBeGreaterThan(1);
    for (const x of [...needs, ...book.folk.flatMap((p) => p.traits)])
      expect(TRAITS[x], x).toBeTruthy();
    // 틀린 까닭은 저마다 어느 자국이 아니라고 말해 준다
    const [right, ...wrong] = book.whys;
    expect(right!.out).toBeUndefined();
    expect(wrong).toHaveLength(2);
    for (const w of wrong) expect(book.clues.some((c) => c.id === w.out)).toBe(true);
    // 말은 꼭 한 자국과만 어긋난다. 거짓말쟁이가 범인만은 아니다
    const claims = book.folk.flatMap((p) => p.lines.filter((l) => l.claim));
    for (const l of claims) {
      expect(clashOf(book, l.claim!), l.say).toHaveLength(1);
      expect(l.then, l.say).toBeTruthy();
    }
    expect(claims.length).toBeGreaterThanOrEqual(2);
    expect(liesOf(book).some((x) => !x.startsWith(`${book.culprit}/`))).toBe(true);
    // 자국은 그림 안에 있고 서로 겹치지 않는다
    book.clues.forEach((a, i) => {
      expect(a.at[0]).toBeGreaterThan(24);
      expect(a.at[0]).toBeLessThan(SCENE_W - 24);
      expect(a.at[1]).toBeGreaterThan(24);
      expect(a.at[1]).toBeLessThan(SCENE_H - 24);
      for (const b of book.clues.slice(i + 1))
        expect(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]), `${a.id}-${b.id}`).toBeGreaterThan(
          50,
        );
    });
  });
});

type Seen = {
  phase: string;
  found: string[];
  caught: string[];
  misses: number;
  clues: { id: string; x: number; y: number }[];
  buttons: { id: string; x: number; y: number; w: number; h: number; off: boolean }[];
};
const g = new Proxy({} as Record<string, unknown>, {
  get: (o, k: string) => o[k] ?? ((s: unknown) => ({ width: String(s ?? '').length * 12 })),
  set: (o, k: string, v) => ((o[k] = v), true),
}) as unknown as CanvasRenderingContext2D;

function table(id: string, notes = NO_NOTES) {
  let end: CaseResult | null = null;
  const scene = createCaseScene(
    { id, title: id, seed: 's', touch: false, notes },
    { finish: (r) => (end = r), labels: {} },
  );
  let now = 0;
  const step = (x: number, y: number, events: InputFrame['events'] = []) => {
    now += 1000 / 60;
    scene.update(
      1000 / 60,
      { events, x, y, isDown: false, heldMs: 0, dragDx: 0, moveDx: 0, axis: 0 },
      now,
    );
  };
  const look = () => scene.inspect!() as Seen;
  const tap = (x: number, y: number) => step(x, y, [{ type: 'tap', t: now, x, y }]);
  const press = (key: string) => {
    const b = look().buttons.find((x) => x.id === key);
    if (!b || b.off) throw new Error(`누를 수 없음: ${key}`);
    tap(b.x + b.w / 2, b.y + b.h / 2);
    scene.render(g, { width: 360, height: 640 });
  };
  const search = () => {
    for (const c of look().clues) for (let i = 0; i < 40; i++) step(c.x, c.y);
  };
  const talk = () => {
    const book = CASES[id]!;
    for (const p of book.folk) {
      press(`who-${p.id}`);
      p.lines.forEach((l, i) => {
        if (!l.claim) return;
        press(`line-${i}`);
        press(`clue-${clashOf(book, l.claim)[0]!.id}`);
        press('go');
        press(`clue-${clashOf(book, l.claim)[0]!.id}`);
      });
    }
  };
  return {
    step,
    look,
    press,
    search,
    talk,
    tap,
    end: () => end,
    scene,
    wait: () => {
      for (let i = 0; i < 60; i++) step(0, 0);
    },
  };
}

describe('판', () => {
  it.each(list.map((c) => c.id))('%s: 읽어서 풀면 별 셋', (id) => {
    const t = table(id);
    expect(() => t.press('tab-talk')).toThrow();
    t.search();
    expect(t.look().found).toHaveLength(CASES[id]!.clues.length);
    t.press('go');
    t.talk();
    expect(t.look()).toMatchObject({ misses: 0, caught: liesOf(CASES[id]!) });
    t.press('tab-blame');
    t.press(`who-${CASES[id]!.culprit}`);
    t.press('why-0');
    t.press('go');
    expect(t.look().phase).toBe('over');
    t.wait();
    t.tap(180, 300);
    expect(t.end()).toMatchObject({ solved: true, stars: 3 });
  });

  it('스쳐 지나가기만 하면 자국을 못 찾는다', () => {
    const t = table('case.bell');
    for (const c of t.look().clues) for (let i = 0; i < 6; i++) t.step(c.x, c.y);
    expect(t.look().found).toHaveLength(0);
  });

  it('틀려도 그대로 이어지고 별만 준다. 나갔다 오면 찾은 것이 남아 있다', () => {
    const t = table('case.bell');
    t.search();
    t.press('go');
    // 모루의 말과 상관없는 자국
    t.press('line-0');
    t.press('clue-rope');
    t.press('go');
    expect(t.look()).toMatchObject({ misses: 1, caught: [], phase: 'talk' });
    const left = t.scene.currentResult();
    expect(left).toMatchObject({ solved: false });
    const back = table('case.bell', left.notes);
    expect(back.look()).toMatchObject({ phase: 'talk', misses: 1 });
    back.talk();
    back.press('tab-blame');
    back.press('who-noeul');
    back.press('why-0');
    back.press('go');
    expect(back.look()).toMatchObject({ misses: 2, phase: 'blame' });
    back.press('who-moru');
    back.press('go');
    back.wait();
    back.tap(180, 300);
    expect(back.end()).toMatchObject({ solved: true, stars: 2 });
  });
});
