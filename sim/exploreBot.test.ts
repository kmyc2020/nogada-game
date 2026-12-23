/** M5-04 탐험 균형: 실력이나 돈으로 넘을 수 있고, 전리품이 노가다보다 돈이 되지는 않는다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { DUEL_SKILLS } from './duelBot';
import { runExpedition, type Outfit } from './exploreBot';
import { runOuting } from './fieldBot';

const data = getGameData();
const STYLES = ['sword', 'spear', 'club'];
const outfit = (style: string, tier: number, plus: number, food: string, armor = true): Outfit => ({
  weapon: `tool.weapon.${style}${tier}`,
  weaponPlus: plus,
  ...(armor && { armor: `tool.armor.vest${tier}`, armorPlus: plus }),
  foods: Array.from({ length: 4 }, () => food),
});
function many(siteId: string, make: (style: string) => Outfit, skill: keyof typeof DUEL_SKILLS) {
  const list = STYLES.flatMap((style) =>
    Array.from({ length: 10 }, (_, i) =>
      runExpedition(data, siteId, make(style), DUEL_SKILLS[skill], `t${i}`),
    ),
  );
  const mean = (f: (x: (typeof list)[number]) => number) =>
    list.reduce((n, x) => n + f(x), 0) / list.length;
  return {
    win: mean((x) => (x.result.outcome === 'won' ? 1 : 0)),
    value: mean((x) => x.value),
    seconds: mean((x) => x.ms) / 1000,
  };
}

/** 필드가 된 뒷산을 한 바퀴(straight면 문까지만) 돌고 온다 */
function walk(
  make: (style: string) => Outfit,
  skill: keyof typeof DUEL_SKILLS,
  straight = false,
  runs = 10,
) {
  const list = STYLES.flatMap((style) =>
    Array.from({ length: runs }, (_, i) =>
      runOuting(data, 'trail.backhill', make(style), DUEL_SKILLS[skill], `t${i}`, { straight }),
    ),
  );
  const sum = (f: (x: (typeof list)[number]) => number) => list.reduce((n, x) => n + f(x), 0);
  return {
    win: sum((x) => (x.outcome === 'won' ? 1 : 0)) / list.length,
    perHour: (sum((x) => x.value) / sum((x) => x.minutes)) * 60,
  };
}

describe('탐험 균형 (봇)', () => {
  it('뒷산: 보통 실력은 가장 싼 장비로 한 바퀴 돌고 우두머리를 이기고, 마구 치면 진다', () => {
    const cheap = (s: string) => outfit(s, 1, 0, 'supply.riceball');
    expect(walk(cheap, 'normal').win).toBeGreaterThanOrEqual(0.8);
    expect(walk(cheap, 'masher').win).toBeLessThanOrEqual(0.2);
    // 문으로 곧장 가도 마구 쳐서는 못 이긴다
    expect(walk(cheap, 'masher', true).win).toBeLessThanOrEqual(0.2);
  });

  it('초보도 장비에 돈을 들이면 이긴다', () => {
    const win = (site: string, tier: number, plus: number) =>
      many(site, (s) => outfit(s, tier, plus, 'supply.herbtea'), 'novice').win;
    const rich = (s: string) => outfit(s, 2, 3, 'supply.herbtea');
    expect(walk(rich, 'novice').win).toBeGreaterThanOrEqual(0.8);
    expect(win('trail.foggy', 2, 0)).toBeLessThanOrEqual(0.4);
    expect(win('trail.foggy', 4, 3)).toBeGreaterThanOrEqual(0.8);
  });

  it('싸움 스탯에 20점을 찍으면 초보의 승률이 25%p 넘게 오른다(M8-07b)', () => {
    const win = (points: Outfit['points']) =>
      many(
        'trail.grotto',
        (s) => ({ ...outfit(s, 4, 0, 'supply.herbtea'), ...(points && { points }) }),
        'novice',
      ).win;
    expect(win({ might: 10, body: 10 }) - win(undefined)).toBeGreaterThanOrEqual(0.25);
  });

  it('끝까지 가도 전리품 값은 그맘때 같은 시간 수입(시간당 140냥·600냥, 2026-12-22 전체 시뮬)의 절반을 넘지 않는다', () => {
    const kit = (s: string) => outfit(s, 3, 3, 'supply.herbtea');
    const hours = data.jobs.explore.round.hours;
    // 산삼 하나가 평균을 흔들지 않게 넉넉히 돌린다
    expect(walk(kit, 'normal', false, 80).perHour).toBeLessThanOrEqual(140 / 2);
    expect(many('trail.foggy', kit, 'normal').value).toBeLessThanOrEqual((600 * hours) / 2);
  });
});
