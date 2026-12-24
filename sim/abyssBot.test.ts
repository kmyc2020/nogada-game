/** 끝없는 굴의 깊이(M8-11a): 서른 층은 시원하게, 백 층은 깨어난 전설 장비로 겨우 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { dive, type DiverKit } from './abyssBot';
import { DUEL_SKILLS } from './duelBot';

const data = getGameData();
const p = (n: number) => ({ might: n, body: n, nimble: n / 2, eye: n / 2 });
const EPIC: DiverKit = {
  weapon: 'tool.weapon.sword6',
  armor: 'tool.armor.vest6',
  plus: 5,
  points: p(12),
};
const AWAKE: DiverKit = {
  weapon: 'tool.weapon.sword7',
  armor: 'tool.armor.vest7',
  plus: 5,
  awake: true,
  points: p(24),
};
const deep = (kit: DiverKit, seed: string) => dive(data, kit, DUEL_SKILLS.normal, seed, 1, 120);

describe('끝없는 굴', () => {
  it('에픽 장비로도 서른 층은 내려가지만 백 층에는 못 닿는다', () => {
    const { cleared } = deep(EPIC, 'epic');
    expect(cleared).toBeGreaterThanOrEqual(30);
    expect(cleared).toBeLessThan(100);
  });
  it('깨어난 전설 장비는 백 층 언저리까지 가고, 끝없이 가지는 못한다', () => {
    const log = deep(AWAKE, 'awake');
    expect(log.cleared).toBeGreaterThanOrEqual(90);
    expect(log.cleared).toBeLessThan(120);
    // 처음 서른 층의 보스는 길게 끌지 않는다
    expect(log.bosses[30]!).toBeLessThan(40);
  });
});
