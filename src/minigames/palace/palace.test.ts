import { expect, it } from 'vitest';
import type { Action } from '../../core/actions';
import { askingOn } from '../../core/palace';
import { PALACE, type PalacePlay } from '../../data/palace';
import type { InputFrame, PadKey } from '../engine/types';
import { ground } from './art';
import { createPalaceScene, type PalacePlan } from './index';

const DT = 1000 / 60;
type Look = {
  x: number;
  y: number;
  lit: number;
  done: boolean;
  feast: boolean;
  quest: {
    folk: string;
    n: number;
    back: boolean;
    spot: string;
    next: { x: number; y: number } | null;
    open: boolean[];
  } | null;
};

/** 방향키로만 논다 */
function play(lit: number, done = false) {
  const day = 2;
  const sent: Action[] = [];
  const plan: PalacePlan = {
    seed: 'test',
    day,
    lit,
    all: 10,
    helped: {},
    asking: askingOn(day).map((f) => f.id),
    done,
    touch: false,
  };
  const scene = createPalaceScene(plan, {
    finish: () => {},
    report: (a) => {
      sent.push(a);
      return { ok: true };
    },
    labels: {},
  });
  let now = 0;
  const look = () => scene.inspect!() as Look;
  const step = (keys: PadKey[] = [], pressed: PadKey[] = []) => {
    now += DT;
    scene.update(
      DT,
      {
        events: [],
        pad: { pointers: [], pressed: [], keys: new Set(keys), keyPressed: pressed },
      } as unknown as InputFrame,
      now,
    );
  };
  const to = (x: number, y: number, near = 30, until = () => false) => {
    for (let i = 0; i < 3000 && !until(); i++) {
      const me = look();
      const [dx, dy] = [x - me.x, y - me.y];
      if (Math.hypot(dx, dy) < near) return;
      const keys: PadKey[] = [];
      if (Math.abs(dx) > near / 2) keys.push(dx > 0 ? 'right' : 'left');
      if (Math.abs(dy) > near / 2) keys.push(dy > 0 ? 'down' : 'up');
      step(keys);
    }
  };
  const press = () => step([], ['attack']);
  const ask = (kind: PalacePlay) => {
    const f = askingOn(day).find((x) => x.play === kind)!;
    to(f.x, ground(f.x) - 70);
    press();
    return f;
  };
  return { look, step, to, press, ask, sent, plan };
}

it('고리를 차례로 지나고 돌아가면 부탁이 끝난다. 하루에 한 번만 알린다', () => {
  const p = play(3);
  for (let round = 0; round < 2; round++) {
    const f = p.ask('ring');
    expect(p.look().quest?.folk).toBe(f.id);
    while (p.look().quest?.next) {
      const { next, n } = p.look().quest!;
      p.to(next!.x, next!.y, 20, () => p.look().quest?.n !== n);
      expect(p.look().quest!.n).toBe(n + 1);
    }
    expect(p.look().quest!.back).toBe(true);
    p.to(f.x, ground(f.x) - 70, 20, () => p.look().quest === null);
    expect(p.look().quest).toBeNull();
  }
  expect(p.sent).toEqual([{ type: 'palace/help', folk: askingOn(2)[0]!.id }]);
  expect(p.look().lit).toBe(4);
});

it('조개는 다문 때에 열면 아무 일 없고, 벌린 때에 열면 진주가 나온다', () => {
  const p = play(0);
  const f = p.ask('clam');
  let shut = 0;
  for (let i = 0; i < PALACE.pearls; i++) {
    const [x, y] = PALACE.clams[i]!;
    p.to(x, y);
    while (p.look().quest!.open[i]) p.step();
    for (let n = 0; n < 30; n++) p.step();
    p.press();
    if (p.look().quest!.n === i) shut += 1;
    for (let n = 0; n < 600 && !p.look().quest!.open[i]; n++) p.step();
    p.press();
    expect(p.look().quest!.n).toBe(i + 1);
  }
  expect(shut).toBeGreaterThan(0);
  p.to(f.x, ground(f.x) - 70, 20, () => p.look().quest === null);
  for (let i = 0; i < 60; i++) p.step();
  expect(p.look().lit).toBe(1);
});

it('마지막 부탁을 들어주면 잔치가 열리고, 끝나면 다시 헤엄친다', () => {
  const p = play(9);
  const f = p.ask('find');
  const { spot } = p.look().quest!;
  const wrong = PALACE.spots.find((s) => s.id !== spot)!;
  p.to(wrong.x, ground(wrong.x) - 60);
  p.press();
  expect(p.look().quest!.back).toBe(false);
  const { x } = PALACE.spots.find((s) => s.id === spot)!;
  p.to(x, ground(x) - 60);
  p.press();
  expect(p.look().quest!.back).toBe(true);
  p.to(f.x, ground(f.x) - 70, 20, () => p.look().quest === null);
  for (let i = 0; i < 60; i++) p.step();
  expect(p.look().lit).toBe(10);
  for (let i = 0; i < 400; i++) p.step();
  expect(p.look().feast).toBe(true);
  for (let i = 0; i < 1300; i++) p.step();
  expect(p.look().feast).toBe(false);
});
