/** M9-60a: 내 배로 바다. 섬 곁에서 내려 놀이를 해내고, 맞바꾸고, 배로 돌아온다 */
import { expect, test, type Page } from '@playwright/test';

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
