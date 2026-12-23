/** 탐험 장면을 키보드로 조작하는 도우미 (M5-04·05 E2E) */
import { expect, type Page } from '@playwright/test';
import { openPanel, setup, standIn, visit } from './helpers';

export interface ExploreView {
  phase: string;
  kind: string;
  stage: number;
  hp: number;
  foods: number;
  me: { x: number; y: number };
  exits: { x: number; y: number; kind: string }[];
  nodes: { x: number; y: number; taken: boolean }[];
  home: { x: number; y: number };
  meet: { x: number; y: number; petId: string; gave: boolean } | null;
  pet: string | null;
  duel: { foe: { hp: number } } | null;
}
export const exploreView = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as unknown as Promise<ExploreView>;
export const stock = (list: [string, number][]) =>
  list.map(([itemId, qty]) => ({ itemId, qty, age: 0, quality: 0 }));

/** 뒷산 마을 문(forks면 갈림길을 고르는 섬의 달그늘 숲)이 열린 저장을 만든다. 무기는 따로 */
export async function readyToExplore(
  page: Page,
  opts: { armed?: boolean; items?: [string, number][]; forks?: boolean } = {},
) {
  // 창은 챙긴 것을 열 때 한 번만 담으므로, 섬은 물건부터 갖추고 연다
  if (opts.forks) {
    await openPanel(page, 'map');
    await standIn(page, 'region.meonmul');
  } else await visit(page, 'place.trail');
  await setup(page, {
    gradeId: opts.forks ? 'grade.g5' : 'grade.g2',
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
  if (opts.forks) await visit(page, 'place.isl_trail');
}

/** 키보드로 그 자리까지 걸어간다 */
export async function walkTo(page: Page, at: () => Promise<{ x: number; y: number } | null>) {
  const held = new Set<string>();
  const hold = async (key: string, on: boolean) => {
    if (on === held.has(key)) return;
    if (on) held.add(key);
    else held.delete(key);
    await (on ? page.keyboard.down(key) : page.keyboard.up(key));
  };
  await expect(async () => {
    const to = await at();
    const me = to && (await exploreView(page)).me;
    await hold('KeyA', !!me && to.x < me.x - 8);
    await hold('KeyD', !!me && to.x > me.x + 8);
    await hold('KeyW', !!me && to.y < me.y - 8);
    await hold('KeyS', !!me && to.y > me.y + 8);
    expect(to).toBeNull();
  }).toPass({ intervals: [50], timeout: 20_000 });
}
