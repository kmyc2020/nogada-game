/** 우기는 잔치(M9-110, docs/design/jobs/brag.md §8): 손님·말의 차례·바뀌는 것·내리막·허풍의 규칙 */
import { describe, expect, test } from 'vitest';
import { createRng } from '../../core/rng';
import { bragText } from '../../ui/bragText';
import { bend, bent, has, SIZE, type Bend, type BendOn } from './bend';
import { COUNTS, createBoastBot, openBoast, stepBoast } from './boast';
import { applyRun, openChase, rollHay, RUN, stepChase } from './downhill';
import {
  lies,
  pickFive,
  SHOE_SAYS,
  STALL_SAYS,
  startTalk,
  stepTalk,
  type Day,
  type Say,
} from './say';
import { choice, createBot, openStall, REST, stepStall, type Guest } from './stall';

const DT = 1000 / 60;
const say = (id: string) => bragText.labels[`say.${id}`]!;

describe('좌판', () => {
  test('손님은 펼친 좌판 가운데 가까운 데로 간다', () => {
    const s = openStall(6, false);
    const g = { x: 300, y: 280, bound: null, mask: null } as unknown as Guest;
    s.me.stall = { x: 330, y: 280 };
    s.him.stall = { x: 200, y: 280 };
    [s.me.hold, s.him.hold] = [false, false];
    expect(choice(s, g)).toBe('me');
    s.me.hold = true;
    expect(choice(s, g)).toBe('him');
    s.him.hold = true;
    expect(choice(s, g)).toBeNull();
  });
  test('맨 처음 손님은 삿갓을 썼다', () => {
    const s = openStall(2, true);
    const rng = createRng('first');
    while (s.guests.length === 0) stepStall(s, REST, rng, DT);
    expect(s.guests[0]!.first).toBe(true);
  });
  test('느린 손도 첫 장터를 자주 이기고, 언제나 끝이 난다', () => {
    let won = 0;
    for (let i = 0; i < 12; i++) {
      const s = openStall(6, false);
      const rng = createRng('again', i);
      const bot = createBot(500);
      while (!s.end && s.t < 180_000) stepStall(s, bot(s), rng, DT);
      expect(s.end).not.toBeNull();
      if (s.end === 'me') won++;
    }
    expect(won).toBeGreaterThanOrEqual(5);
  });
});

describe('말', () => {
  const list = STALL_SAYS.slice(0, 2);
  const upTo = (n: number) => {
    const k = startTalk<Day>([...list], { won: true }, 100, 100);
    for (let i = 0; i < n; i++) {
      while (k.phase === 'quiet') stepTalk(k, { no: false, yes: false, moving: true }, DT);
      if (i < n - 1) stepTalk(k, { no: true, yes: false, moving: true }, DT);
    }
    return k;
  };
  test('손을 떼면 완전히 멈춰서 기다린다. 걸으면 느리게 흐른다', () => {
    const k = upTo(2);
    const left = k.left;
    for (let i = 0; i < 600; i++)
      expect(stepTalk(k, { no: false, yes: false, moving: false }, DT).slow).toBe(0);
    expect(k.left).toBe(left);
    expect(stepTalk(k, { no: false, yes: false, moving: true }, DT).slow).toBe(0.35);
    expect(k.left).toBeLessThan(left);
  });
  test('맨 처음 말은 답할 때까지 넘어가지 않는다', () => {
    const k = upTo(1);
    for (let i = 0; i < 600; i++) stepTalk(k, { no: false, yes: false, moving: true }, DT);
    expect(k.phase).toBe('up');
  });
  test('네 가지로 끝난다', () => {
    const end = (lie: boolean, no: boolean) => {
      const k = startTalk<null>([{ id: 'x', lie, pass: [], back: [] }], null, 0, 1);
      stepTalk(k, { no: false, yes: false, moving: false }, DT);
      return stepTalk(k, { no, yes: !no, moving: false }, DT).said?.how;
    };
    expect([end(true, true), end(true, false), end(false, true), end(false, false)]).toEqual([
      'denied',
      'landed',
      'caught',
      'vanished',
    ]);
  });
  test('거짓 셋에 참 둘, 같은 쪽이 셋 넘게 잇지 않는다. 처음에는 눈앞이 뒤집히는 말부터', () => {
    const check = <D>(all: readonly Say<D>[], day: D, seen: Set<string>, seed: number) => {
      const five = pickFive(all, day, seen, createRng('five', seed));
      const side = five.map((s) => lies(s, day));
      expect(new Set(five.map((s) => s.id)).size).toBe(5);
      expect(side.filter(Boolean)).toHaveLength(3);
      for (let i = 2; i < 5; i++)
        expect(side[i] === side[i - 1] && side[i] === side[i - 2]).toBe(false);
      expect(five.filter((s) => s.pair === 'first').length).toBeLessThan(2);
      if (seen.size === 0) expect(five[0]!.loud).toBe(true);
    };
    for (let i = 0; i < 60; i++) {
      for (const won of [true, false])
        for (const seen of [new Set<string>(), new Set(['mountain', 'hat'])])
          check(STALL_SAYS, { won }, seen, i);
      check(SHOE_SAYS, null, new Set(), i);
    }
  });
  test('그날 누가 이겼느냐에 따라 참말이 뒤집힌다', () => {
    for (const id of ['youWon', 'coin']) {
      const s = STALL_SAYS.find((o) => o.id === id)!;
      expect(lies(s, { won: true })).toBe(false);
      expect(lies(s, { won: false })).toBe(true);
    }
  });
  test('모든 말이 열네 자 안이다', () => {
    for (const s of [...STALL_SAYS, ...SHOE_SAYS])
      expect(say(s.id).replace(/[ .]/g, '').length, s.id).toBeLessThanOrEqual(14);
  });
  test('적힌 글과 참·거짓이 맞는다', () => {
    for (const s of SHOE_SAYS) expect(say(s.id).endsWith('다.'), s.id).toBe(s.lie);
  });
});

describe('바뀌는 것', () => {
  const all: Bend[] = [...STALL_SAYS, ...SHOE_SAYS].flatMap((s) => [...s.pass, ...s.back]);
  const ons: BendOn[] = ['me', 'them', 'myStall', 'theirStall', 'cart'];
  test('다 겹쳐도 크기는 반에서 1.8배 안이고, 때가 지나면 모두 제자리다', () => {
    const live = [...all, ...all].map((b) => bend(b, 0));
    for (const on of ons) {
      const now = bent(live, on, 100);
      expect(now.size).toBeGreaterThanOrEqual(SIZE.min);
      expect(now.size).toBeLessThanOrEqual(SIZE.max);
      expect(bent(live, on, 9001)).toEqual({
        size: 1,
        pace: 1,
        still: false,
        slip: false,
        fly: false,
      });
      for (const b of all) expect(has(live, on, b.kind, 9001)).toBe(false);
    }
  });
});

describe('내리막', () => {
  /** right: 말을 맞히는 만큼 */
  const run = (seed: number, right: number) => {
    const rng = createRng('run', seed);
    const c = openChase();
    const k = startTalk(pickFive(SHOE_SAYS, null, new Set(), rng), null, 5500, 3000);
    while (!c.end) {
      const lie = k.phase === 'up' && lies(k.list[k.i]!, null);
      const no = k.phase === 'up' && lie === rng.chance(right);
      const { slow, said } = stepTalk(k, { no, yes: k.phase === 'up' && !no, moving: true }, DT);
      if (said?.how === 'denied') applyRun(c, said.say.back);
      if (said?.how === 'landed') applyRun(c, said.say.pass);
      if (said?.how === 'denied' || said?.how === 'vanished') rollHay(c);
      if (!slow) continue;
      const near = c.items.find(
        (p) => p.at > c.me.at - 10 && p.at < c.me.at + 130 && Math.abs(p.x - c.me.x) < 34,
      );
      const x = near ? (near.x > c.me.x ? -1 : 1) : Math.sign(c.her.x - c.me.x) * 0.3;
      stepChase(c, { x, y: -1, use: false }, rng, DT * slow);
    }
    return c;
  };
  test('다섯 번 잡으면 끝난다. 말을 맞히면 더 빨리 잡는다', () => {
    const [good, bad] = [1, 0].map((right) => {
      let t = 0;
      for (let i = 0; i < 12; i++) {
        const c = run(i, right);
        expect(c.end).toBe('won');
        expect(c.back).toBe(RUN.need);
        t += c.t;
      }
      return t;
    });
    expect(good!).toBeLessThan(bad! * 0.6);
  });
  test('가만히 있으면 놓친다', () => {
    const c = openChase();
    const rng = createRng('still');
    while (!c.end) stepChase(c, { x: 0, y: 1, use: false }, rng, DT);
    expect(c.end).toBe('lost');
  });
});

describe('허풍', () => {
  test('몇을 적든 한꺼번에 셋까지만 함께 있다', () => {
    for (const count of COUNTS) {
      const s = openBoast(count, 'stick');
      const rng = createRng('three', count);
      const bot = createBoastBot(200);
      while (!s.end && s.t < 120_000) {
        stepBoast(s, bot(s), rng, DT);
        expect(s.boars.filter((b) => b.mode !== 'fallen').length).toBeLessThanOrEqual(3);
      }
    }
  });
  test('일곱도 깰 수 있다', () => {
    let won = 0;
    for (let i = 0; i < 30; i++) {
      const s = openBoast(7, 'stick');
      const rng = createRng('seven', i);
      const bot = createBoastBot(400);
      while (!s.end && s.t < 120_000) stepBoast(s, bot(s), rng, DT);
      if (s.end === 'won') won++;
    }
    expect(won).toBeGreaterThan(10);
  });
  test('가만히 있으면 일곱에게 진다', () => {
    const s = openBoast(7, 'stick');
    const rng = createRng('stand');
    const none = { x: 0, y: 0, run: false, roll: false, hit: false, aim: null };
    while (!s.end && s.t < 120_000) stepBoast(s, none, rng, DT);
    expect(s.end).toBe('lost');
  });
});
