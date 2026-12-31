/** 눈보라 능선(M9-64b): 큰상인이 되면 솔재에서 열리고, 넘은 등성이는 그만두어도 남는다. 굴리기의 셈은 단위 시험이 본다 */
import { expect, test, type Page } from '@playwright/test';
import { openPanel, setup } from './helpers';

const playing = (page: Page) =>
  expect.poll(() => page.evaluate(() => !!window.__nogadaTest?.minigame.inspect?.())).toBe(true);
const stat = (page: Page, key: string) =>
  page.evaluate((k) => window.__nogadaTest!.getState().stats[k] ?? 0, key);
const done = (page: Page, won: boolean, passed: number) =>
  page.evaluate(
    (r) =>
      window.__nogadaTest!.minigame.finish({ ms: 60000, falls: 1, eaten: 30, best: 100, ...r }),
    { won, passed },
  );

test('눈보라 능선: 첫 등성이만 열려 있고, 넘은 데부터 다시 해서 눈거인을 이긴다', async ({
  page,
}) => {
  await openPanel(page, 'map', 'test=1&how=0');
  await setup(page, { gradeId: 'grade.g4' });
  await page.getByTestId('go-place.road').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.soljae');
  await openPanel(page, 'map');
  await page.getByTestId('go-place.sol_ridge').click();
  await expect(page.getByTestId('place-locked')).toContainText('큰상인');
  await setup(page, { gradeId: 'grade.g5' });
  await expect(page.getByTestId('ridge-2')).toBeDisabled();

  await page.getByTestId('ridge-1').click();
  await playing(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('ridge-2')).toBeDisabled();

  // 둘을 넘고 그만두었다
  await page.getByTestId('ridge-1').click();
  await playing(page);
  await done(page, false, 2);
  await expect(page.getByTestId('ridge-3')).toBeEnabled();
  expect(await stat(page, 'ridge.2')).toBe(0);

  await page.getByTestId('ridge-3').click();
  await playing(page);
  await done(page, true, 1);
  await expect(page.getByTestId('ridge')).toContainText('마을까지 내려왔어요');
  await expect(page.getByTestId('ridge-end')).toContainText('5.0배');
  expect(await stat(page, 'ridge.2')).toBe(1);
});
