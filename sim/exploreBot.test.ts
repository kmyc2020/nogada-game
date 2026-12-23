/** M5-04 탐험 균형: 실력이나 돈으로 넘을 수 있고, 전리품이 노가다보다 돈이 되지는 않는다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../src/data';
import { DUEL_SKILLS } from './duelBot';
import { runExpedition, type Outfit } from './exploreBot';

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

describe('탐험 균형 (봇)', () => {
  it('뒷산: 보통 실력은 가장 싼 장비로 이기고, 마구 치면 진다', () => {
    const cheap = (s: string) => outfit(s, 1, 0, 'supply.riceball');
    expect(many('trail.backhill', cheap, 'normal').win).toBeGreaterThanOrEqual(0.8);
    expect(many('trail.backhill', cheap, 'masher').win).toBeLessThanOrEqual(0.2);
  });

  it('초보도 장비에 돈을 들이면 이긴다', () => {
    const win = (site: string, tier: number, plus: number) =>
      many(site, (s) => outfit(s, tier, plus, 'supply.herbtea'), 'novice').win;
    expect(win('trail.backhill', 2, 3)).toBeGreaterThanOrEqual(0.8);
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
    expect(many('trail.backhill', kit, 'normal').value).toBeLessThanOrEqual((140 * hours) / 2);
    expect(many('trail.foggy', kit, 'normal').value).toBeLessThanOrEqual((600 * hours) / 2);
  });
});
