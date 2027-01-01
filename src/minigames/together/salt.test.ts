import { describe, expect, it } from 'vitest';
import { peak, pulled, SALT, spout, startSalt, stepSalt, type Salt } from './salt';

const DT = 1000 / 60;
const ready = (): Salt => {
  const s = startSalt();
  for (let i = 0; i < SALT.greens; i++) stepSalt(s, { hold: true, pressed: true, x: 0 }, DT);
  return s;
};
function play(s: Salt, x: (s: Salt) => number, max = 120) {
  const seen: string[] = [];
  for (let i = 0; i < max * 60 && s.phase !== 'end'; i++)
    for (const e of stepSalt(s, { hold: true, pressed: i % 20 === 0, x: x(s) }, DT))
      seen.push('stage' in e ? `${e.type}.${e.stage}` : e.type);
  return { seen, sec: s.t / 1000 };
}

describe('소금 붓기', () => {
  it('가운데에 붓고 있기만 해도 1분 안에 끝나고, 세 번 맛보고 세 번 매달린다', () => {
    const s = ready();
    const { seen, sec } = play(s, () => 0);
    expect(s.phase).toBe('end');
    expect(sec).toBeLessThan(60);
    expect(seen.filter((e) => e.startsWith('verdict'))).toEqual([
      'verdict.0',
      'verdict.1',
      'verdict.2',
    ]);
    expect(seen.filter((e) => e === 'grab')).toHaveLength(3);
    expect(seen.slice(-3)).toEqual(['summit', 'grain', 'end']);
  });

  it('매달린 손님의 반대쪽으로 버티면 소금을 덜 흘리고 더 빨리 끝난다', () => {
    const still = ready();
    const a = play(still, () => 0);
    const fight = ready();
    const b = play(fight, (s) => -pulled(s));
    expect(fight.lost).toBeLessThan(still.lost);
    expect(b.sec).toBeLessThan(a.sec);
  });

  it('한쪽 끝에만 부으면 산이 서지 않고 흘러내린다. 가운데로 오면 그제야 선다', () => {
    const s = ready();
    Object.assign(s, { stage: 3, tugs: 3 });
    for (let i = 0; i < 1500; i++) stepSalt(s, { hold: true, pressed: false, x: 62 }, DT);
    expect(s.phase).toBe('pour');
    expect(s.lost).toBeGreaterThan(1000);
    expect(peak(s)).toBeLessThan(SALT.line);
    for (let i = 0; i < 900 && s.phase === 'pour'; i++)
      stepSalt(s, { hold: true, pressed: false, x: 0 }, DT);
    expect(s.phase).toBe('last');
  });

  it('비탈은 정한 것보다 가파르지 않고, 안 누르면 안 쏟아진다', () => {
    const s = ready();
    Object.assign(s, { stage: 3, tugs: 3 });
    for (let i = 0; i < 200; i++) stepSalt(s, { hold: true, pressed: false, x: 0 }, DT);
    const dx = (SALT.rim * 2) / SALT.cols;
    for (let i = 1; i < s.heap.length; i++)
      expect(Math.abs(s.heap[i]! - s.heap[i - 1]!)).toBeLessThan(SALT.steep * dx + 1.5);
    const before = peak(s);
    for (let i = 0; i < 60; i++) stepSalt(s, { hold: false, pressed: false, x: 0 }, DT);
    expect(peak(s)).toBeLessThanOrEqual(before);
    expect(Math.abs(spout(s))).toBeLessThan(40);
  });
});
