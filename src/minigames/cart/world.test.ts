/** 수레 길의 규칙(M9-84). 사람처럼 길을 따라 끌어 본다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { fieldWalk } from '../field/map';
import { COURSES, onCourse } from './course';
import { HITCH, IDLE, startWorld, step, type CartEvent, type CartInput, type World } from './world';

const DT = 1000 / 60;
const COURSE = COURSES['field.bamboo']!;
const ROUTE = COURSE.route;
const onRoute = (d: number) => onCourse(COURSE, d);
const map = fieldWalk(
  getGameData().fields.fields.find((f) => f.id === 'field.bamboo')!,
  7,
);

const toward = (w: World, to: { x: number; y: number }): Partial<CartInput> => {
  const d = Math.hypot(to.x - w.me.x, to.y - w.me.y) || 1;
  return { mx: (to.x - w.me.x) / d, my: (to.y - w.me.y) / d };
};
/** sec초 동안. act가 때마다 누를 것을 정한다. 돌려주는 것은 그동안의 사건 */
function play(w: World, sec: number, act: (w: World) => Partial<CartInput> = () => ({})) {
  const seen: CartEvent[] = [];
  for (let n = 0; n < sec * 60 && !w.done; n++) {
    step(w, map, { ...IDLE, ...act(w) }, DT);
    seen.push(...w.events);
  }
  return seen;
}
const count = (seen: CartEvent[], type: CartEvent['type']) =>
  seen.filter((e) => e.type === type).length;

/** 꺾은 선을 따라 끈다. 굽이를 잘라 둥글게 돌려면 점을 여럿 준다 */
const along = (points: readonly { x: number; y: number }[], run = false) => {
  let i = 0;
  return (w: World): Partial<CartInput> => {
    while (i < points.length - 1 && Math.hypot(points[i]!.x - w.me.x, points[i]!.y - w.me.y) < 5)
      i += 1;
    return { ...toward(w, points[i]!), run };
  };
};
/** 삼 형제가 이미 간 뒤의 길. 굽이 앞에 세운다 */
function atCorner(layers: number): World {
  const w = startWorld(2, layers);
  Object.assign(w.me, { x: 480, y: 510 });
  Object.assign(w.axle, { x: 480, y: 510 + HITCH });
  for (const th of w.thieves) th.mode = 'gone';
  w.raid = 'after';
  return w;
}
const SQUARE = [ROUTE[1]!, ROUTE[2]!];
const ROUND = [0, 1, 2, 3, 4, 5, 6].map((k) => {
  const a = Math.PI + (k / 6) * (Math.PI / 2);
  return { x: 550 + Math.cos(a) * 70, y: 495 + Math.sin(a) * 70 };
});

/** 삼 형제가 뛰어나온 때까지 */
function raided(pass: 1 | 2 | 3, layers = 5): World {
  const w = startWorld(pass, layers);
  Object.assign(w.me, { x: 480, y: 870 });
  Object.assign(w.axle, { x: 480, y: 870 + HITCH });
  if (pass === 3) w.rail = 1440 - 870;
  Object.assign(w.guard, { x: 480, y: 940 });
  while (w.thieves[0]!.mode === 'hide' || w.thieves[0]!.mode === 'rustle')
    step(w, map, { ...IDLE, my: -0.4 }, DT);
  return w;
}

describe('끌기와 기울기', () => {
  it('① 축은 늘 손잡이에서 46', () => {
    const w = startWorld(2, 5);
    play(w, 6, (o) => {
      expect(Math.hypot(o.axle.x - o.me.x, o.axle.y - o.me.y)).toBeCloseTo(HITCH, 5);
      return along([{ x: 480, y: 900 }])(o);
    });
    expect(w.me.y).toBeLessThan(1100);
  });

  it('② 3층은 걸어서 꺾어도 멀쩡하고, 7층은 쏟고, 둥글게 돌면 안 쏟는다', () => {
    expect(count(play(atCorner(3), 4, along(SQUARE)), 'spill')).toBe(0);
    expect(count(play(atCorner(5), 4, along(SQUARE)), 'spill')).toBe(0);
    expect(count(play(atCorner(5), 4, along(SQUARE, true)), 'spill')).toBeGreaterThan(0);
    expect(count(play(atCorner(7), 4, along(SQUARE)), 'spill')).toBeGreaterThan(0);
    expect(count(play(atCorner(7), 4, along([...ROUND, { x: 638, y: 425 }])), 'spill')).toBe(0);
  });

  it('③ 하나 쏟으면 0.5초 안에 또 안 쏟는다', () => {
    const w = atCorner(7);
    let last = -1e9;
    play(w, 4, (o) => {
      o.tilt = 40;
      if (o.events.some((e) => e.type === 'spill')) {
        expect(o.t - last).toBeGreaterThanOrEqual(500);
        last = o.t;
      }
      return {};
    });
    expect(w.tally.spilled).toBe(7);
  });
});

describe('길의 거침새', () => {
  const over = (k: number, layers: number) => {
    const w = startWorld(2, layers);
    // 돌부리 바로 위로 지난다
    w.me.x = w.axle.x = 470;
    let top = 0;
    const seen = play(w, 2.4, (o) => {
      top = Math.max(top, Math.abs(o.tilt));
      return { my: -k };
    });
    return { top, stones: count(seen, 'stone') };
  };
  it('④ 돌부리는 천천히 가면 아무 일 없고 그냥 가면 덜컹한다', () => {
    expect(over(0.6, 5).stones).toBe(0);
    const fast = over(1, 5);
    expect(fast.stones).toBeGreaterThan(0);
    expect(fast.top).toBeGreaterThan(5);
  });

  it('⑤ 내리막에서는 밀리고, 뒤로 당기면 느려진다', () => {
    const slope = (my: number) => {
      const w = atCorner(5);
      Object.assign(w.me, { x: 638, y: 320 });
      Object.assign(w.axle, { x: 638, y: 320 + HITCH });
      play(w, 1, () => ({ my }));
      return 320 - w.me.y;
    };
    expect(slope(0)).toBeGreaterThan(130);
    expect(slope(1)).toBeLessThan(60);
    expect(slope(1)).toBeGreaterThan(20);
  });
});

describe('줍기와 손잡이', () => {
  it('떨어진 것을 0.4초 만에 도로 올린다. 손잡이를 잡은 채로도', () => {
    const w = atCorner(5);
    w.tilt = 40;
    play(w, 0.05);
    const b = w.bundles.find((o) => o.at === 'ground')!;
    Object.assign(b, { x: w.me.x + 20, y: w.me.y });
    step(w, map, { ...IDLE, use: true }, DT);
    play(w, 0.5);
    expect(w.stack).toHaveLength(5);
    expect(w.me.holding).toBe(true);
  });

  it('공격을 누르면 놓으면서 바로 휘두르고, 들어가기로 다시 잡는다', () => {
    const w = atCorner(5);
    step(w, map, { ...IDLE, attack: true, held: true }, DT);
    expect(w.me.holding).toBe(false);
    expect(w.me.swing).not.toBeNull();
    play(w, 0.2);
    step(w, map, { ...IDLE, use: true }, DT);
    expect(w.me.holding).toBe(true);
  });
});

describe('삼 형제', () => {
  const wait = (w: World, mode: string, sec = 12) => {
    for (let n = 0; n < sec * 60; n++) {
      const i = w.thieves.findIndex((th) => th.mode === mode);
      if (i >= 0) return i;
      step(w, map, IDLE, DT);
    }
    throw new Error(`${mode}가 안 온다: ${w.thieves.map((th) => th.mode).join()}`);
  };
  /** 도둑 곁에 가서 한 대 */
  const smack = (w: World, i: number) => {
    const th = w.thieves[i]!;
    Object.assign(w.me, { x: th.x + 20, y: th.y, dir: Math.PI, dizzyUntil: 0, swing: null });
    step(w, map, { ...IDLE, attack: true }, DT);
  };

  it('⑥ 낑낑대는 동안 치면 안 뺏긴다', () => {
    const w = raided(2);
    const i = wait(w, 'grab');
    play(w, 0.6);
    smack(w, i);
    expect(w.stack).toHaveLength(5);
    expect(w.thieves[i]!.mode).toBe('dizzy');
  });

  it('⑦ 지도 끝에 닿아야 잃고, 그 전에 치면 떨어뜨린다', () => {
    const lose = raided(1);
    const i = wait(lose, 'haul');
    expect(lose.stack).toHaveLength(4);
    const seen = play(lose, 5);
    expect(count(seen, 'lost')).toBeGreaterThan(0);
    expect(lose.thieves[i]!.mode).toBe('gone');

    const save = raided(1);
    const j = wait(save, 'haul');
    play(save, 1);
    smack(save, j);
    expect(save.bundles.filter((b) => b.at === 'ground')).toHaveLength(1);
    expect(save.tally.lost).toBe(0);
  });

  it('⑧ 달리면 따라잡고 걸으면 못 따라잡는다. 조는 꾸벅만 걸어서도 잡힌다', () => {
    const chase = (who: 1 | 2, run: boolean) => {
      const w = raided(1);
      for (const [n, th] of w.thieves.entries()) if (n !== who) th.mode = 'gone';
      const i = wait(w, 'haul');
      // 놓고 쫓아가기까지 1초
      Object.assign(w.me, { holding: false, dizzyUntil: 0 });
      play(w, 1);
      let near = 1e9;
      play(w, 4, (o) => {
        const th = o.thieves[i]!;
        if (th.mode !== 'haul') return {};
        near = Math.min(near, Math.hypot(th.x - o.me.x, th.y - o.me.y));
        return { ...toward(o, th), run };
      });
      return near;
    };
    expect(chase(1, true)).toBeLessThan(30);
    expect(chase(1, false)).toBeGreaterThan(44);
    expect(chase(2, false)).toBeLessThan(44);
  });

  it('세 번 맞거나 세게 맞으면 날아가고, 부딪힌 놈도 날아간다', () => {
    const w = raided(2);
    const [a, b] = [w.thieves[1]!, w.thieves[2]!];
    Object.assign(a, { x: 500, y: 800, hits: 2 });
    Object.assign(b, { x: 460, y: 800 });
    Object.assign(w.thieves[0]!, { x: 800, y: 700 });
    smack(w, 1);
    expect(a.mode).toBe('fly');
    play(w, 0.3);
    expect(['fly', 'flee', 'gone']).toContain(b.mode);
  });

  it('⑨ 45초가 지나면 간다', () => {
    const w = raided(2);
    // 셋 다 붙들려 있어도
    const seen = play(w, 60, (o) => {
      for (const th of o.thieves) if (th.mode === 'grab') th.until = o.t + 500;
      return {};
    });
    expect(seen.some((e) => e.type === 'after' && e.late)).toBe(true);
  });
});

describe('지키는 펫', () => {
  it('⑩ 강아지는 두 대 맞고 떨지만 쓰러지지 않는다', () => {
    const w = raided(1);
    const seen = play(w, 12);
    expect(count(seen, 'yelp')).toBe(2);
    expect(count(seen, 'cower')).toBe(1);
    expect(w.guard.hp).toBeCloseTo(0.2);
    step(w, map, { ...IDLE, pet: true }, DT);
    expect(w.events.some((e) => e.type === 'no')).toBe(true);
  });

  it('⑪ 자란 강아지는 훔친 놈을 8초 붙든다', () => {
    const w = raided(2);
    let from = 0;
    let to = 0;
    play(w, 16, (o) => {
      if (o.thieves.some((th) => th.mode === 'bit')) {
        from ||= o.t;
        to = to && o.t - to > 100 ? to : o.t;
      }
      return {};
    });
    expect(from).toBeGreaterThan(0);
    expect((to - from) / 1000).toBeCloseTo(8, 0);
  });

  it('⑫ 흰 범은 3초 안에 셋을 날리고 보따리를 하나도 안 잃는다', () => {
    const w = raided(3, 7);
    const start = w.t;
    const at = w.rail;
    play(w, 3, (o) => toward(o, onRoute(o.rail)));
    expect(w.thieves.every((th) => th.mode === 'gone')).toBe(true);
    expect(w.t - start).toBeLessThanOrEqual(3010);
    expect(w.stack).toHaveLength(7);
    // 수레는 멈추지도 않았다
    expect(w.rail - at).toBeGreaterThan(350);
    expect(w.tally.bonus).toBe(120);
  });
});

it('셋째 길: 둘째 굽이를 돌면 두목 앞에서 서고, 끝까지 쏟지 않는다', () => {
  const w = startWorld(3, 7);
  const lead = (o: World) => toward(o, onRoute(o.rail));
  const seen = play(w, 20, lead);
  expect(count(seen, 'boss')).toBe(1);
  expect(w.halt).toBe(true);
  w.halt = false;
  play(w, 10, lead);
  expect(w.done).toBe(true);
  expect(w.tally.spilled).toBe(0);
});
