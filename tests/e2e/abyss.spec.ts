/** M8-11a: 끝없는 굴에 들어가 층을 비우고 내려갔다가, 이정표에서 다시 시작한다 */
import { expect, test, type Page } from '@playwright/test';
import { readyToExplore } from './exploreDriver';
import { calm, FIELD, fieldView, walkNear } from './fieldDriver';
import { gameState, waitForMinigame } from './helpers';

const HOLE = { x: 330, y: 1266 };
const DOWN = { x: 380, y: 200 };

/** 깊은 갱도의 구멍 앞에 선다 */
async function atHole(page: Page, won = true) {
  await readyToExplore(page, { isle: true, items: [['supply.herbtea', 4]] });
  await page.evaluate((won) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    if (won) s.fields.doors['door.charcoal'] = 1;
    api.replaceState(s);
    api.dispatch({ type: 'field/enter', to: 'field.gallery', foods: ['supply.herbtea'], bombs: 0 });
  }, won);
  await calm(page);
  await walkNear(page, HOLE, 50);
  await page.keyboard.press('KeyE');
}

/** 이 층의 적을 모두 이긴 것으로 한다 */
async function clearFloor(page: Page) {
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.fields.out!.abyss!.beaten = [0, 1, 2, 3, 4, 5];
    api.replaceState(s);
    api.flush();
  });
  await page.reload();
  await waitForMinigame(page, FIELD);
}
const run = async (page: Page) => (await gameState(page)).fields.out!.abyss;

test('층을 비우면 구멍이 열리고, 힘을 골라 다음 층으로 내려간다', async ({ page }) => {
  await atHole(page);
  await page.getByTestId('abyss-from-1').click();
  await expect.poll(async () => (await run(page))?.floor).toBe(1);
  await waitForMinigame(page, FIELD);
  await clearFloor(page);
  await walkNear(page, DOWN, 50);
  await page.keyboard.press('KeyE');
  const pick = page.getByTestId('abyss-pick');
  await expect(pick.locator('.dusk__pick')).toHaveCount(3);
  await pick.locator('.dusk__pick').first().click();
  await expect.poll(async () => (await run(page))?.floor).toBe(2);
  expect((await run(page))!.boons).toHaveLength(1);

  // 새로고침해도 그 층에서 이어진다
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await waitForMinigame(page, FIELD);
  expect((await run(page))!.floor).toBe(2);
  await expect.poll(async () => (await fieldView(page)).foes.length).toBeGreaterThan(2);
  await page.getByTestId('field-map').click();
  await expect(page.getByTestId('abyss-bag').locator('li')).toHaveCount(1);
});

test('최종 보스를 이기기 전에는 무엇을 해야 하는지 알려 준다', async ({ page }) => {
  await atHole(page, false);
  await expect(page.getByTestId('abyss-locked')).toBeVisible();
});
