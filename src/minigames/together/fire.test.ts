import { describe, expect, it } from 'vitest';
import { FIRE, startFire, stepFire, type Fire } from './fire';

const DT = 1000 / 60;
const cooked = (): Fire => {
  const s = startFire();
  for (let i = 0; i < FIRE.meats; i++) stepFire(s, { hold: true, pressed: true }, DT);
  return s;
};
/** hold를 정하는 손으로 끝까지. 걸린 초 */
function play(s: Fire, hand: (s: Fire, i: number) => boolean, max = 180) {
  const seen: string[] = [];
  for (let i = 0; i < max * 60 && s.phase !== 'end'; i++)
    for (const e of stepFire(s, { hold: hand(s, i), pressed: false }, DT))
      seen.push('kind' in e ? `${e.type}.${e.kind}` : e.type);
  return { seen, sec: s.t / 1000 };
}

describe('불 지피기', () => {
  it('고기 넷을 넣어야 불을 다룬다', () => {
    const s = startFire();
    stepFire(s, { hold: true, pressed: false }, 1000);
    expect(s.flame).toBe(FIRE.low);
    expect(cooked().phase).toBe('boil');
  });

  it('0.4초 늦는 손으로도 1분 안에 끝나고 바람과 장작이 두 번씩 온다', () => {
    const s = cooked();
    const late: number[] = [];
    const { seen, sec } = play(s, (now) => {
      late.push(now.flame);
      return now.phase === 'blast' || (late.length < 25 ? 0 : late[late.length - 25]!) < 0.58;
    });
    expect(s.phase).toBe('end');
    expect(sec).toBeLessThan(50);
    expect(seen.filter((e) => e === 'start.gust')).toHaveLength(2);
    expect(seen.filter((e) => e === 'start.log')).toHaveLength(2);
    expect(seen.slice(-2)).toEqual(['ready', 'pop']);
  });

  it('누르고만 있으면 넘치고, 떼고만 있으면 안 끓는다. 그래도 지지 않는다', () => {
    const s = cooked();
    const { seen } = play(s, () => true, 20);
    expect(seen.filter((e) => e === 'spill').length).toBeGreaterThan(3);
    const cold = cooked();
    play(cold, () => false, 20);
    expect([cold.phase, cold.soup, cold.flame]).toEqual(['boil', 0, FIRE.low]);
  });

  it('바람에는 누르고 있어야 불이 버티고, 장작에는 떼고 있으면 안 넘친다', () => {
    for (const [kind, hold] of [
      ['gust', true],
      ['log', false],
    ] as const) {
      const s = cooked();
      Object.assign(s, { flame: 0.6, came: 4, visit: { kind, at: s.t - FIRE.warn } });
      for (let i = 0; i < 100 && s.visit; i++) stepFire(s, { hold, pressed: false }, DT);
      expect(s.flame).toBeGreaterThan(FIRE.band[0]);
      expect(s.spills).toBe(0);
    }
  });
});
