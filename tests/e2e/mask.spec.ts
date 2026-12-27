/** M9-109: 도적 옷 첫 판. 옷을 입고 문 앞에 서면 문이 열리고 절을 받는다. 달아나기부터 열면 쫓기고 솥뚜껑이 울린다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  mode: string;
  me: { x: number; y: number };
  worn: boolean;
  open: boolean;
  bows: number;
  lidReady: boolean;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;
async function hold(page: Page, key: string, till: (s: Seen) => boolean) {
  await page.keyboard.down(key);
  await expect
    .poll(async () => till((await look(page))!), { intervals: [30], timeout: 15_000 })
    .toBe(true);
  await page.keyboard.up(key);
}

test('도적 옷을 입으면 문이 열리고 줄지어 절한다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=mask');
  await expect.poll(async () => (await look(page))?.mode ?? null).toBe('walk');
  await hold(page, 'KeyA', (s) => s.me.x < 830);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await look(page))!.worn).toBe(true);
  await hold(page, 'KeyA', (s) => s.me.x < 508);
  await hold(page, 'KeyW', (s) => s.open);
  await hold(page, 'KeyW', (s) => s.bows > 3);
});

test('달아나기부터 열면 쫓기고, 치면 솥뚜껑이 울린다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=mask.3');
  await expect.poll(async () => (await look(page))?.mode ?? null).toBe('run');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await look(page))!.lidReady, { intervals: [50] }).toBe(false);
});
