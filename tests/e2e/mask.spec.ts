/** M9-109: 도적 옷 첫 판. 옷을 입고 문 앞에 서면 문이 열리고 절을 받는다. 달아나기부터 열면 쫓기고 솥뚜껑이 울린다 */
import { waitForMinigame } from './helpers';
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

test('일옷 위에 걸치고 벗는다. 이끼 늪에서 옷을 입고 들어가면 바로 잠입한다', async ({ page }) => {
  await page.goto('./?test=1&try=wear');
  await page.getByTestId('tab-wear').click();
  const button = page.getByTestId('guise');
  const outfit = () => page.evaluate(() => window.__nogadaTest!.getState().outfit);
  const before = await outfit();
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(await outfit()).toEqual({ ...before, guise: 'bandit' });
  await button.click();
  expect(await outfit()).toEqual(before);
  await page.goto('./?test=1&how=0&try=field.mask');
  await waitForMinigame(page, 'field.walk');
  await expect(page.getByTestId('play')).toHaveAttribute('aria-label', /이끼 늪/);
  await page.keyboard.down('KeyA');
  await expect.poll(async () => (await look(page))?.worn).toBe(true);
  await page.keyboard.up('KeyA');
  await expect(page.getByTestId('play')).toHaveAttribute('aria-label', '도적 옷');
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('play')).toHaveAttribute('aria-label', /이끼 늪/);
  const s = await page.evaluate(() => window.__nogadaTest!.getState());
  expect(s.stats['mask.day']).toBe(s.clock.day);
  expect(s.outfit.guise).toBe('bandit');
});
