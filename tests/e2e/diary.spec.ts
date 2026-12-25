import { expect, test } from '@playwright/test';
import { bigOfSeason } from '../../src/core/bigWeather';
import { e2eData } from './gameData';
import {
  closeReport,
  fishWithInjectedResult,
  gameState,
  goToBed,
  openGame,
  openPanel,
  setup,
  waitForMinigame,
} from './helpers';

test('처음 잡은 물고기가 그림일기에 남고, 정산에서 알려 주고, 장부에서 넘겨 본다(M9-50a)', async ({
  page,
}) => {
  await openGame(page);
  await fishWithInjectedResult(page, 2);
  await goToBed(page);
  await expect(page.getByTestId('report-diary')).toBeVisible();
  await closeReport(page);
  expect(Object.keys((await gameState(page)).diary.pages).length).toBeGreaterThan(0);
  await openPanel(page, 'book');
  await page.getByRole('tab', { name: /일기/ }).click();
  await expect(page.getByTestId('diary-page')).toBeVisible();
  const before = await page.getByTestId('diary-page').textContent();
  await page.getByTestId('diary-next').click();
  await expect(page.getByTestId('diary-page')).not.toHaveText(before!);
});

test('큰 날씨: 며칠 전에 지붕을 함께 묶으면 평판이 오르고, 지나간 뒤 소식이 온다(M9-50a)', async ({
  page,
}) => {
  await openGame(page);
  const s = await gameState(page);
  let nth = 1;
  let big = bigOfSeason(e2eData, s.meta.seed, nth);
  while (!big) big = bigOfSeason(e2eData, s.meta.seed, (nth += 4));
  const { def, start } = big;
  await setup(page, { day: start - 1, earned: 100_000 });
  await expect(async () => {
    await page.evaluate(() => window.__nogadaTest!.world.warp('@big'));
    await expect(page.getByTestId('act-use')).toContainText('일손 돕기', { timeout: 500 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await page.getByTestId('big-help').click();
  await waitForMinigame(page, 'chore');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  await expect(page.getByTestId('big')).toContainText(`평판 +${e2eData.world.big.reputation}`);
  await page.getByTestId('big-close').click();
  expect((await gameState(page)).diary.ready).toEqual({ [def.id]: start });
  await setup(page, { day: start + def.days });
  await openPanel(page, 'book');
  await expect(page.getByTestId('big-weather')).toContainText(def.news.after);
});
