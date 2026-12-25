/** M9-60a: 내 배로 바다. 나루터에서 짐을 고르고, 섬 곁에서 내려 놀이를 해내고, 맞바꾸고, 배로 돌아온다 */
import { expect, test, type Page } from '@playwright/test';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

type Seen = {
  found: number;
  near: string | null;
  stage: { width: number };
  visit: null | {
    step: string;
    hits: string[];
    spots: { id: string; x: number; y: number }[];
  };
};
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Seen>;

test('식빵섬에 내려 숨은 고양이를 다 찾고 물건을 맞바꾼 뒤 배로 돌아온다', async ({ page }) => {
  await page.goto('?test=1&try=sail.cat');
  await expect.poll(async () => (await look(page).catch(() => null))?.near).toBe('isle.cat');
  const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
  const tap = async (id: string) => {
    const { visit, stage } = await look(page);
    const spot = visit!.spots.find((s) => s.id === id)!;
    const k = box.width / stage.width;
    await page.mouse.click(box.x + spot.x * k, box.y + spot.y * k);
  };
  await page.keyboard.press('Space');
  await expect(async () => {
    if ((await look(page)).visit!.step === 'hello') await tap('next');
    expect((await look(page)).visit!.step).toBe('play');
  }).toPass();
  await expect(async () => {
    const { step, hits } = (await look(page)).visit!;
    if (step === 'play') await tap(hits[0]!);
    expect((await look(page)).visit!.step).toBe('end');
  }).toPass();
  await tap('trade');
  await expect
    .poll(async () => (await look(page)).visit!.spots.map((s) => s.id))
    .not.toContain('trade');
  await tap('leave');
  await expect.poll(async () => (await look(page)).visit).toBeNull();
  const { sail } = await page.evaluate(() => window.__nogadaTest!.getState());
  expect(sail).toMatchObject({ found: ['isle.cat'], won: ['isle.cat'], day: 12 });
});

test('나루터에서 짐을 골라 싣고 길을 고른 뒤 떠난다', async ({ page }) => {
  await openGame(page, { lands: true });
  const s = structuredClone(await gameState(page));
  s.player.gradeId = 'grade.g3';
  s.sail.found = ['isle.cat', 'isle.jar', 'isle.gull'];
  await page.evaluate((to) => window.__nogadaTest!.replaceState(to), s);
  await visit(page, 'place.dock');
  await page.getByTestId('sail-cargo').click();
  await page.getByTestId('sail-order-jar').click();
  await waitForMinigame(page, 'sail');
  type Sea = { big: boolean; cargo: { left: number; to: string } | null };
  const sea = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Sea>;
  expect(await sea()).toMatchObject({ big: true, cargo: { left: 5 } });
  await page.keyboard.press('KeyQ');
  await expect.poll(async () => (await sea()).big).toBe(false);
  // 그냥 돌아와도 잃는 것이 없고, 오늘 다시 나를 수 있다
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('sail-cargo')).toBeEnabled();
  expect((await gameState(page)).sail.cargo).toBe(0);
});
