/** 마을 문 앞에 서는 도우미 (M5-04 E2E) */
import type { Page } from '@playwright/test';
import { openPanel, setup, standIn, visit } from './helpers';

export const stock = (list: [string, number][]) =>
  list.map(([itemId, qty]) => ({ itemId, qty, age: 0, quality: 0 }));

/** 뒷산 마을 문(isle이면 섬의 달그늘 숲)이 열린 저장을 만든다. 무기는 따로 */
export async function readyToExplore(
  page: Page,
  opts: { armed?: boolean; items?: [string, number][]; isle?: boolean } = {},
) {
  // 창은 챙긴 것을 열 때 한 번만 담으므로, 섬은 물건부터 갖추고 연다
  if (opts.isle) {
    await openPanel(page, 'map');
    await standIn(page, 'region.meonmul');
  } else await visit(page, 'place.trail');
  await setup(page, {
    gradeId: opts.isle ? 'grade.g5' : 'grade.g2',
    money: 20_000,
    inventory: stock(opts.items ?? [['supply.riceball', 5]]),
  });
  await page.evaluate((armed) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.stats['money.earned'] = 15_000;
    api.replaceState(s);
    if (armed) api.dispatch({ type: 'tool/buy', toolId: 'tool.weapon.sword1', equip: true });
  }, opts.armed ?? true);
  if (opts.isle) await visit(page, 'place.isl_trail');
}
