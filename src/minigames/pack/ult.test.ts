/** 달을 찧는 토끼의 멈춘 8초(M9-80b). 번호는 docs/design/jobs/max.md §8의 시험 */
import { describe, expect, it } from 'vitest';
import {
  duelEnemy,
  foeIsAway,
  IDLE_INPUT,
  startDuel,
  stepDuel,
  threats,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from '../../core/duel';
import { MOON_MATE } from '../../core/duelMate';
import { HOLD, release } from '../../core/hold';
import { getGameData } from '../../data';
import { combatOf } from '../../data/foes';
import { ultConfig, ultDuel } from './ultPlan';

const config = ultConfig(combatOf(getGameData().combat), '물빛 용');
const STEP = 1000 / 60;
const BIG = { mates: [{ i: 0, out: true, big: true as const }] };
const planOf = (seed = 'u') => ultDuel(config, seed);
const step = (p: DuelPlan, s: DuelState, input: Partial<DuelInput> = {}) => {
  stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
  return s.events;
};
function until(p: DuelPlan, s: DuelState, done: () => boolean, input: Partial<DuelInput> = {}) {
  const all: DuelEvent[] = [];
  for (let i = 0; i < 6000 && !done(); i++) all.push(...step(p, s, input));
  expect(done()).toBe(true);
  return all;
}
const fires = (s: DuelState) => s.hazards.filter((h) => h.kind === 'mark');
/** 불비가 다 떠 있는 때 */
function raining(seed = 'u') {
  const p = planOf(seed);
  const s = startDuel(p);
  until(p, s, () => fires(s).length === 14);
  return { p, s };
}

describe('멈춘 8초', () => {
  it('⑦ 8초 동안 적은 1초도 못 움직이고, 뛰어오르는 동안에는 아예 굳는다', () => {
    const { p, s } = raining();
    step(p, s, BIG);
    const left = fires(s).map((h) => ('at' in h ? h.at - s.t : 0));
    until(p, s, () => s.hold?.phase === 'on');
    // 아직 안 보이던 것도 모두 걸린다
    expect(fires(s)).toHaveLength(14);
    expect(fires(s).every((h) => h.born <= s.t)).toBe(true);
    expect(Math.min(...left)).toBeGreaterThan(1000);
    const [from, at, last] = [
      s.t,
      { x: s.foe.x, y: s.foe.y },
      fires(s).map((h) => 'at' in h && h.at - s.t),
    ];
    until(p, s, () => s.hold?.phase === 'hush');
    expect(s.t - from).toBeCloseTo(8000, -2);
    expect(Math.hypot(s.foe.x - at.x, s.foe.y - at.y)).toBeLessThan(90);
    const now = fires(s).map((h) => 'at' in h && h.at - s.t);
    expect(Number(last[13]) - Number(now[now.length - 1])).toBeLessThan(1000);
  });

  it('⑧ 불덩이 한가운데 서 있어도 안 다친다', () => {
    const { p, s } = raining();
    step(p, s, BIG);
    const spot = fires(s)[0]! as unknown as { x: number; y: number };
    until(p, s, () => {
      s.me.x = spot.x;
      s.me.y = spot.y;
      return s.hold === null;
    });
    expect(s.me.hp).toBe(s.me.maxHp);
  });

  it('⑨⑪ 용의 체력은 풀릴 때까지 그대로이고, 합한 값의 1.5배가 한 번에 들어간다', () => {
    const { p, s } = raining();
    const hp = s.foe.hp;
    step(p, s, BIG);
    let want = 0;
    const all = until(p, s, () => s.hold === null || s.foe.hp < hp, {
      get attackPressed() {
        // 용의 곁에 붙어 줄곧 친다
        s.me.x = s.foe.x;
        s.me.y = s.foe.y + duelEnemy(p).radius + 14;
        if (s.hold) want = release(s.hold);
        return true;
      },
    } as Partial<DuelInput>);
    const marks = all.filter((e) => e.type === 'holdMark');
    expect(marks.some((e) => e.by === 'me')).toBe(true);
    expect(marks.filter((e) => e.by === 'mate').length).toBeGreaterThanOrEqual(6);
    expect(all.filter((e) => e.type === 'holdPop')).toHaveLength(marks.length);
    const end = all.find((e) => e.type === 'holdEnd')!;
    expect(end.amount).toBe(want);
    expect(hp - s.foe.hp).toBe(want);
    expect(s.foe.phase).toBe('stunned');
    expect(s.pack!.tally).toMatchObject({ all: 1, most: want });
    // 고요 0.3초 + 터짐 1.2초 + 날아감 0.5초를 넘지 않는다
    expect(HOLD.hushMs + HOLD.popMs + HOLD.flyMs).toBe(2000);
  });

  it('⑩ 불덩이는 하나에 한 번만 돌아서고, 돌아선 것은 떨어지지 않는다', () => {
    const { p, s } = raining();
    step(p, s, BIG);
    until(p, s, () => s.hold?.phase === 'on');
    const spot = fires(s)[3]! as unknown as { x: number; y: number };
    const all = until(p, s, () => s.hold?.phase === 'hush', {
      get attackPressed() {
        s.me.x = spot.x;
        s.me.y = spot.y;
        return true;
      },
    } as Partial<DuelInput>);
    const here = all.filter((e) => e.type === 'holdTurn' && e.x === spot.x && e.y === spot.y);
    expect(here).toHaveLength(1);
    expect(s.hold!.turned.length + fires(s).length).toBeLessThanOrEqual(14);
    expect(release({ marks: [], turned: [spot, spot] })).toBe(1350);
  });

  it('용이 무슨 짓을 하던 때든 멎으면 그 자리에 있고, 토끼도 안 다친다', () => {
    const p = planOf();
    for (let at = 200; at < 22000; at += 450) {
      const s = startDuel(p);
      while (s.t < at) {
        s.me.hp = s.me.maxHp;
        step(p, s, { moveX: 0, moveY: -1 });
      }
      step(p, s, BIG);
      until(p, s, () => s.hold?.phase === 'on');
      const [x, y, hp] = [s.foe.x, s.foe.y, s.pack!.mates[0]!.hp];
      expect(foeIsAway(s)).toBe(false);
      until(p, s, () => s.hold?.phase === 'hush');
      expect(Math.hypot(s.foe.x - x, s.foe.y - y)).toBeLessThan(100);
      expect(s.pack!.mates[0]!.hp).toBeGreaterThanOrEqual(hp);
      expect(s.me.hp).toBe(s.me.maxHp);
    }
  });

  it('기운은 22초에 저절로 차고, 멈춘 동안에는 다시 못 멈춘다', () => {
    const p = planOf();
    const s = startDuel(p);
    step(p, s, BIG);
    s.pack!.mates[0]!.zeal = 1;
    const all = until(p, s, () => s.hold === null, BIG);
    expect(all.filter((e) => e.type === 'holdLeap')).toHaveLength(0);
    const from = s.t;
    s.pack!.mates[0]!.zeal = 0;
    until(p, s, () => s.pack!.mates[0]!.zeal >= 1);
    expect(s.t - from).toBeCloseTo(MOON_MATE.hold!.fillMs, -2);
  });
});

/** 불비를 기다렸다가 멈추고, 불덩이를 돌린 다음 등을 치는 사람 */
function play(seed: string, how: 'both' | 'back' = 'both', slow = 1) {
  const p = planOf(seed);
  const s = startDuel(p);
  const sums: number[] = [];
  while (s.outcome === 'playing' && s.t < 240000) {
    const { me, foe, hold } = s;
    const mate = s.pack!.mates[0]!;
    const lit = fires(s).filter((h) => h.born <= s.t) as unknown as { x: number; y: number }[];
    const ready = mate.zeal >= 1 && lit.length >= 12;
    const back = { x: foe.x - Math.cos(s.pack!.face) * 44, y: foe.y - Math.sin(s.pack!.face) * 44 };
    let to = back;
    if (how === 'both' && hold && lit.length)
      to = lit.reduce((a, b) =>
        Math.hypot(b.x - me.x, b.y - me.y) < Math.hypot(a.x - me.x, a.y - me.y) ? b : a,
      );
    const far = Math.hypot(to.x - me.x, to.y - me.y);
    const hot =
      !hold &&
      threats(p, s).find(
        (t) => t.kind === 'circle' && Math.hypot(t.x - me.x, t.y - me.y) < t.r + 12,
      );
    const away = hot && hot.kind === 'circle' ? { x: me.x - hot.x || 1, y: me.y - hot.y } : null;
    const go = away ?? (far > 12 ? { x: to.x - me.x, y: to.y - me.y } : { x: 0, y: 0 });
    const n = Math.hypot(go.x, go.y) || 1;
    const mates = ready ? BIG.mates : mate.mode === 'home' ? [{ i: 0, out: true }] : [];
    const near =
      how === 'both' && hold && lit.length ? far < 40 : Math.hypot(foe.x - me.x, foe.y - me.y) < 70;
    step(p, s, {
      moveX: (go.x / n) * slow,
      moveY: (go.y / n) * slow,
      attackPressed: near && (slow === 1 || s.t % 500 < 20),
      mates,
    });
    for (const e of s.events) if (e.type === 'holdEnd') sums.push(e.amount);
  }
  return { s, sums };
}

it('한 판이 45~130초이고 두 번에서 네 번 멈춘다. 등만 치는 것보다 불덩이와 섞는 것이 세다', () => {
  for (const seed of ['a', 'b', 'c', 'd'])
    for (const slow of [1, 0.7]) {
      const { s, sums } = play(seed, 'both', slow);
      const back = play(seed, 'back', slow);
      expect(s.outcome).toBe('won');
      expect(s.t).toBeGreaterThan(45000);
      expect(s.t).toBeLessThan(130000);
      expect(sums.length).toBeGreaterThanOrEqual(2);
      expect(sums.length).toBeLessThanOrEqual(4);
      expect(sums[0]).toBeGreaterThan(back.sums[0]! * 1.1);
    }
});
