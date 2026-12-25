/** M8-01: 오늘의 일 — 마을을 걸어가 직접 해 보기, 그날 판이 바뀌는지 */
import { expect, test, type Page } from '@playwright/test';
import type { CarryPlan } from '../../src/core/jobs/carry';
import { turn } from '../../src/core/chorePlay';
import { loadLayout } from '../../src/minigames/carry/layout';
import { e2eData } from './gameData';
import { gameState, happenToday, setup, visit, waitForMinigame, openGame } from './helpers';

const owned = async (page: Page, id: string) =>
  (await gameState(page)).inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0);
const seen = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.world.happening() !== null))
    .toBe(true);
async function goThere(page: Page) {
  await seen(page);
  await page.evaluate(() => window.__nogadaTest!.world.warp('@happening'));
}

test.beforeEach(async ({ page }) => {
  await openGame(page);
  await expect(page.getByTestId('world')).toBeVisible();
});

test('할 일 단추를 누르면 버섯이 있는 곳까지 걸어가고, 따면 가방에 들어온다', async ({ page }) => {
  await happenToday(page, 'mushroom');
  await expect(page.getByTestId('todo')).toContainText('버섯');
  await page.getByTestId('todo').click();
  const use = page.getByTestId('act-use');
  await expect(use).toContainText('따기', { timeout: 15_000 });
  await use.click();
  await expect.poll(() => owned(page, 'herb.rain_mushroom')).toBe(1);
  await expect(page.getByTestId('toast')).toContainText('버섯');
  expect((await gameState(page)).clock.hour).toBe(8);
});

test('떠돌이 장수와 물건을 이어서 바꾼다', async ({ page }) => {
  await happenToday(page, 'peddler');
  await goThere(page);
  await page.getByTestId('act-use').click();
  const barter = page.getByTestId('barter');
  await expect(barter).toBeVisible();
  await expect(page.getByTestId('swap-0')).toBeDisabled();
  // 첫 거래에 낼 만한 것을 넉넉히 둔다
  const { play } = e2eData.happeningById['happening.peddler']!;
  if (play.kind !== 'barter') throw new Error('물물교환이 아닙니다');
  await setup(page, {
    inventory: play.tiers[0]!.map((itemId) => ({ itemId, qty: 18, age: 0, quality: 0 })),
  });
  for (const i of [0, 1, 2]) await page.getByTestId(`swap-${i}`).click();
  await expect(page.getByTestId('swap-2')).toContainText('✔');
  expect((await gameState(page)).happening.done).toEqual([0, 1, 2]);
  await page.getByTestId('barter-close').click();
  await expect(barter).toHaveCount(0);
  await expect(page.getByTestId('todo').getByText('떠돌이 장수')).toHaveCount(0);
});

test('궤짝을 세 번 두드려 연다', async ({ page }) => {
  await happenToday(page, 'crate');
  await goThere(page);
  const use = page.getByTestId('act-use');
  await expect(use).toContainText('두드리기');
  for (let i = 0; i < 3; i++) await use.click();
  await expect.poll(async () => (await gameState(page)).happening.done.length).toBe(1);
  await expect(page.getByTestId('toast')).toBeVisible();
});

test('까치가 딴 데 볼 때 돌을 던져 되찾는다', async ({ page }) => {
  await happenToday(page, 'magpie');
  for (let i = 0; i < 6 && (await gameState(page)).happening.done.length === 0; i++) {
    await goThere(page);
    await expect
      .poll(() => page.evaluate(() => window.__nogadaTest!.world.happening()?.watch), {
        intervals: [60],
      })
      .toBe(false);
    await page.getByTestId('act-throw').click();
    await page.waitForTimeout(900);
  }
  expect((await gameState(page)).happening.done).toEqual([0]);
});

test('송아지는 다가가면 달아난다', async ({ page }) => {
  await happenToday(page, 'calf');
  const at = () =>
    page.evaluate(() => {
      const { x, y } = window.__nogadaTest!.world.happening() as { x: number; y: number };
      return { x, y };
    });
  await seen(page);
  const before = await at();
  await goThere(page);
  await expect
    .poll(async () => {
      const now = await at();
      return Math.hypot(now.x - before.x, now.y - before.y);
    })
    .toBeGreaterThan(30);
});

test('이삿짐 날에는 짐을 골라 싣고 떠난다', async ({ page }) => {
  await happenToday(page, 'moving');
  await visit(page, 'place.carry');
  await expect(page.getByTestId('today-twist')).toBeVisible();
  await page.getByTestId('carry-start').click();
  await waitForMinigame(page, 'job.carry');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as CarryPlan;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const scale = box.width / 360;
  const { crates, depart } = loadLayout(plan.pile!.length);
  const tap = (r: { x: number; y: number; w: number; h: number }) =>
    page.mouse.click(box.x + (r.x + r.w / 2) * scale, box.y + (r.y + r.h / 2) * scale);
  const phase = () =>
    page.evaluate(() => (window.__nogadaTest!.minigame.inspect() as { phase: string }).phase);
  for (let i = 0; i < plan.boxes; i++) await tap(crates[i]!);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window.__nogadaTest!.minigame.inspect() as { load: number[] }).load.length,
      ),
    )
    .toBe(plan.boxes);
  await tap(depart);
  await expect.poll(phase).not.toBe('loading');
});

for (const [kind, place, start, id] of [
  ['school', 'place.dock', 'fishing-start', 'job.fishing'],
  ['leak', 'place.mine_shallow', 'mining-start', 'job.mining'],
] as const)
  test(`${kind}: 들어가면 오늘 판이 다르다고 알리고, 판도 바뀌어 있다`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await happenToday(page, kind);
    await visit(page, place);
    await expect(page.getByTestId('today-twist')).toBeVisible();
    await page.getByTestId(start).click();
    await waitForMinigame(page, id);
    const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as {
      casts?: { shadows?: unknown[] }[];
      floodEvery?: number;
    };
    if (kind === 'school') expect(plan.casts![0]!.shadows!.length).toBeGreaterThan(0);
    else expect(plan.floodEvery).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

test('짧은 일: 거들기를 누르면 판이 열리고, 풀면 고맙다며 선물을 준다(M9-30g)', async ({
  page,
}) => {
  await happenToday(page, 'paddy');
  await goThere(page);
  await expect(page.getByTestId('act-use')).toContainText('거들기');
  await page.getByTestId('act-use').click();
  await waitForMinigame(page, 'chore');
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const look = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as unknown as Promise<{
      phase: string;
      tiles: number[];
      size: number;
      buttons: { id: string; x: number; y: number; w: number; h: number }[];
    }>;
  // 칸을 돌릴 때마다 물이 얼마나 가는지 보며 길을 찾는다
  const first = await look();
  const { size: n } = first;
  const DIR = [
    [-n, 1, 4],
    [1, 2, 8],
    [n, 4, 1],
    [-1, 8, 2],
  ] as const;
  const find = (i: number, from: number, path: Map<number, number>): Map<number, number> | null => {
    let mask = first.tiles[i]!;
    for (let k = 0; k < 4; k++, mask = turn(mask)) {
      if (!(mask & from)) continue;
      const here = new Map(path).set(i, k);
      if (i === n * n - 1 && mask & 2) return here;
      for (const [d, out, into] of DIR) {
        const j = i + d;
        if (!(mask & out) || out === from || j < 0 || j >= n * n || here.has(j)) continue;
        if (Math.abs(d) === 1 && Math.floor(j / n) !== Math.floor(i / n)) continue;
        const found = find(j, into, here);
        if (found) return found;
      }
    }
    return null;
  };
  for (const [i, turns] of find(0, 8, new Map())!) {
    const b = first.buttons.find((x) => x.id === `tile-${i}`)!;
    for (let k = 0; k < turns; k++)
      await page.mouse.click(
        box.x + ((b.x + b.w / 2) * box.width) / 360,
        box.y + ((b.y + b.h / 2) * box.height) / 640,
      );
  }
  await expect.poll(async () => (await look()).phase).toBe('over');
  await page.waitForTimeout(500);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.9);
  await expect(page.getByTestId('play')).toHaveCount(0);
  const s = await gameState(page);
  expect(s.happening.done).toEqual([0]);
  expect(s.inventory.length).toBeGreaterThan(0);
  await expect(page.getByTestId('todo').getByText('마른 논')).toHaveCount(0);
});

test('길 잃은 할머니는 데려가기를 누르면 따라온다(M9-30g)', async ({ page }) => {
  await happenToday(page, 'granny');
  await goThere(page);
  await page.getByTestId('act-use').click();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.world.happening()?.following))
    .toBe(true);
});

test('창고에 자리가 없으면 판을 풀기 전에 알려 준다(M9-30g)', async ({ page }) => {
  await happenToday(page, 'paddy');
  await setup(page, {
    inventory: [{ itemId: 'junk.driftwood', qty: 5000, age: 0, quality: 0 }],
  });
  await goThere(page);
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('toast')).toContainText('창고');
  await expect(page.getByTestId('play')).toHaveCount(0);
});

test('이어지는 사건: 이야기를 듣고 고르면 이어지고, 끝나면 마을에 남는다', async ({ page }) => {
  await setup(page, {
    day: 12,
    inventory: [{ itemId: 'supply.riceball', qty: 2, age: 0, quality: 0 }],
  });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.affair = { id: 'affair.boat', step: 'found', day: 12, ended: {} };
    api.replaceState(s);
  });
  await expect(page.getByTestId('todo')).toContainText('배');
  await seen(page);
  await page.evaluate(() => window.__nogadaTest!.world.warp('@affair'));
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('affair-say')).toContainText('발목');
  // 창이 열린 동안 마을은 멈춘다
  const at = () => page.evaluate(() => window.__nogadaTest!.world.position());
  const before = await at();
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowLeft');
  expect(await at()).toEqual(before);
  // 이어 누른 키로 모르고 고르지 않게 닫기에 초점이 있다
  await expect(page.getByTestId('affair-close')).toBeFocused();
  await page.getByTestId('affair-pick-0').click();
  await expect(page.getByTestId('affair-end')).toContainText('마을에 남았어요');
  expect((await gameState(page)).affair.ended).toEqual({ 'affair.boat': 'home' });
  await page.getByTestId('affair-close').click();
  await expect(page.getByTestId('affair')).toHaveCount(0);
});
