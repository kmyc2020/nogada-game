import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import { eyed, SALT, startSalt, stepSalt, VESSELS, type Salt } from './salt';

const DT = 1000 / 60;
/** lag(ms)만큼 늦게 움직이는 손으로 끝까지 */
function play(seed: number, lag: number, hand: (s: Salt) => boolean) {
  const rng = createRng('salt.test', seed);
  const s = startSalt();
  const seen: string[] = [];
  const queue: boolean[] = [];
  const late = Math.round(lag / DT);
  for (let i = 0; i < 9000 && s.phase !== 'end'; i++) {
    queue.push(hand(s));
    const hold = queue[queue.length - 1 - late] ?? false;
    const pressed = s.phase === 'greens' && i % 15 === 0;
    for (const e of stepSalt(s, { hold, pressed }, DT, rng.next))
      seen.push(e.type === 'mode' ? e.mode : e.type);
  }
  return { s, seen };
}
const wins = (lag: number, hand: (s: Salt) => boolean) =>
  Array.from({ length: 40 }, (_, i) => play(i, lag, hand)).filter((r) => r.s.won).length;
const careful = (s: Salt) => s.mode === 'back' || s.mode === 'chase';

describe('소금 붓기', () => {
  it('조용해질 때 손을 떼면 반응이 0.6초로 느려도 한 번도 안 들키고 이긴다', () => {
    for (let i = 0; i < 20; i++) {
      const { s, seen } = play(i, 600, careful);
      expect([s.won, s.caught]).toEqual([true, 0]);
      expect(s.t).toBeLessThan(75_000);
      expect(seen.filter((e) => e === 'stare')).toHaveLength(1);
      expect(seen.filter((e) => e === 'chase')).toHaveLength(1);
    }
  });

  it('가만히 있거나, 누르고만 있거나, 겁나서 조금씩만 퍼내면 진다', () => {
    expect(wins(0, () => false)).toBe(0);
    expect(wins(0, () => true)).toBe(0);
    expect(wins(450, (s) => s.mode === 'back' && s.t - s.modeAt < 900)).toBe(0);
  });

  it('국자에 비친 눈을 못 보면 반쯤 지고, 돌아본 뒤에야 떼면 자꾸 들킨다', () => {
    const blind = wins(450, (s) => careful(s) || s.mode === 'shine' || s.mode === 'mirror');
    expect(blind).toBeGreaterThan(5);
    expect(blind).toBeLessThan(32);
    expect(play(1, 300, (s) => !eyed(s)).s.caught).toBeGreaterThan(4);
  });

  it('돌아보기 전에는 언제나 0.6초 넘게 알려 준다', () => {
    for (let i = 0; i < 20; i++) {
      const { seen } = play(i, 300, careful);
      for (const [n, e] of seen.entries()) {
        if (e === 'watch' || e === 'stare') expect(seen[n - 1]).toBe('hush');
        if (e === 'mirror') expect(seen[n - 1]).toBe('shine');
      }
    }
    for (const v of VESSELS) expect(v.hush).toBeGreaterThanOrEqual(600);
  });

  it('들키면 소금이 확 늘고, 뗐다가 다시 눌러야 퍼낸다', () => {
    const s = startSalt();
    Object.assign(s, { phase: 'pour', mode: 'watch', modeMs: 1500, lean: 1, t: 300 });
    const before = s.level;
    const evs = stepSalt(s, { hold: true, pressed: false }, DT, () => 0.5);
    expect(evs).toContainEqual({ type: 'caught' });
    expect(s.level).toBeGreaterThan(before + SALT.scold - 0.01);
    Object.assign(s, { mode: 'back', modeAt: s.t, modeMs: 9000 });
    const scooped = s.scooped;
    for (let i = 0; i < 30; i++) stepSalt(s, { hold: true, pressed: false }, DT, () => 0.5);
    expect(s.scooped).toBe(scooped);
    stepSalt(s, { hold: false, pressed: false }, DT, () => 0.5);
    for (let i = 0; i < 30; i++) stepSalt(s, { hold: true, pressed: false }, DT, () => 0.5);
    expect(s.scooped).toBeGreaterThan(scooped);
  });
});
