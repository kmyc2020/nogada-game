/** M8-08c ②: 숨은 곳 — 가까이 가면 보이고, 화약으로 열어 배낭에 담고, 지도에 남는다 */
import { expect, test } from '@playwright/test';
import { readyToExplore } from './exploreDriver';
import { FIELD, calm, walkNear } from './fieldDriver';
import { gameState, setup, visit, waitForMinigame } from './helpers';

const WALL = 'secret.flatrock_wall';
const BOMB = 'supply.dynamite';

test('금 간 바위벽에 다가가 화약으로 열면 물건을 얻고 지도에 남는다', async ({ page }) => {
  test.setTimeout(60_000); // 숲을 실제로 걷는다
  await readyToExplore(page);
  await setup(page, { gradeId: 'grade.g3' });
  await visit(page, 'place.trail');
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, FIELD);
  await page.evaluate((itemId) => {
    const api = window.__nogadaTest!;
    api.dispatch({ type: 'field/go', to: 'field.flatrock' });
    const s = structuredClone(api.getState());
    s.inventory.push({ itemId, qty: 2, age: 0, quality: 0 });
    s.fields.out!.bombs = 2;
    delete s.fields.days['field.flatrock']!.road;
    api.replaceState(s);
  }, BOMB);
  await calm(page);
  expect((await gameState(page)).fields.secrets).toEqual({});
  await walkNear(page, { x: 760, y: 584 }, 44);
  await expect.poll(async () => (await gameState(page)).fields.secrets[WALL]).toBe(0);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await gameState(page)).fields.secrets[WALL]).toBe(1);
  const { fields } = await gameState(page);
  expect(fields.out!.bombs).toBe(1);
  expect(Object.keys(fields.out!.bag)).toHaveLength(1);
  await page.getByTestId('field-map').click();
  await expect(page.locator('.mini-map__pin.is-secret')).toHaveText(['🎁']);
});
