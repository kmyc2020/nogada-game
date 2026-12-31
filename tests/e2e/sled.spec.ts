/** 썰매 터(M9-63 나): 큰상인이 되면 솔재에서 열리고, 끝까지 내려간 것만 남는다. 길과 셈은 단위 시험이 본다 */
import { expect, test, type Page } from '@playwright/test';
import { openPanel, setup } from './helpers';

const playing = (page: Page) =>
  expect.poll(() => page.evaluate(() => !!window.__nogadaTest?.minigame.inspect?.())).toBe(true);
const stat = (page: Page, key: string) =>
  page.evaluate((k) => window.__nogadaTest!.getState().stats[k] ?? 0, key);

test('썰매 터: 그만두면 안 남고, 끝까지 내려가면 기록과 강아지가 파낸 것이 남는다', async ({
  page,
}) => {
  await openPanel(page, 'map', 'test=1&how=0');
  await setup(page, { gradeId: 'grade.g4' });
  await page.getByTestId('go-place.road').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.soljae');
  await openPanel(page, 'map');
  await page.getByTestId('go-place.sol_sled').click();
  await expect(page.getByTestId('place-locked')).toContainText('큰상인');
  await setup(page, { gradeId: 'grade.g5' });

  await page.getByTestId('sled-go').click();
  await playing(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('sled-go')).toBeVisible();
  expect(await stat(page, 'sled.rides')).toBe(0);

  await page.getByTestId('sled-go').click();
  await playing(page);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      ms: 70000,
      bumps: 2,
      buried: 0,
      hats: ['nest', 'fish'],
      landed: true,
    }),
  );
  await expect(page.getByTestId('sled-end')).toContainText('강아지가 눈에서 파냈어요');
  await expect(page.getByTestId('sled-best')).toContainText('2번');
  expect(await stat(page, 'sled.rides')).toBe(1);
});
