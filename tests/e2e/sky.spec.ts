import { expect, test } from '@playwright/test';
import { fateOf } from '../../src/core/calendar';
import { e2eData } from './gameData';
import { forecastFor, weatherLeft, weatherOn } from '../../src/core/world';
import { text } from '../../src/ui/text.ko';
import { windowText } from '../../src/ui/windowText';
import { gameState, openPanel, setup, openGame } from './helpers';

const data = e2eData;

test.beforeEach(async ({ page }) => {
  await openGame(page);
});

test('장부의 달력에 지난 날씨·내일 예보·남은 카드·하늘의 날이 보인다', async ({ page }) => {
  await setup(page, { day: 9 });
  const seed = (await gameState(page)).meta.seed;
  await openPanel(page, 'book');
  await page.getByRole('tab', { name: windowText.book.tabs.calendar }).click();
  const calendar = page.getByTestId('calendar');
  await expect(calendar.getByRole('button')).toHaveCount(data.game.calendar.seasonLength);

  await page.getByTestId('calendar-7').click();
  const note = page.getByTestId('calendar-note');
  await expect(note).toContainText(weatherOn(data, fateOf(seed), 7).name);
  await page.getByTestId('calendar-10').click();
  await expect(note).toContainText(`${forecastFor(data, fateOf(seed), 9).name} 예보`);
  await expect(note).toContainText(text.status.marketDay);

  // 유성우는 닷새 안이라 적혀 있고, 아직 먼 월식은 모른다
  await expect(page.getByTestId('calendar-12')).toHaveAttribute('aria-label', /유성우/);
  await expect(page.getByTestId('calendar-18')).not.toHaveAttribute('aria-label', /월식/);
  await expect(page.getByTestId('calendar-sky').locator('[data-sky]')).toHaveCount(1);
  for (const { weather, count } of weatherLeft(data, seed, 9))
    await expect(page.getByTestId('calendar-cards')).toContainText(`${weather.name} ${count}`);

  // 한 번 겪으면 다음 날짜가 적힌다
  await setup(page, { day: 13 });
  await expect(page.getByTestId('calendar-sky').locator('[data-sky="sky.meteors"]')).toContainText(
    '37일차',
  );
});

test('하늘의 날마다 마을이 그려지고 상태줄에 보인다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const sky of data.world.sky.kinds) {
    for (const hour of [11, 19]) {
      await setup(page, { day: sky.first, hour });
      await expect(page.getByTestId('status-weather')).toHaveAttribute(
        'aria-label',
        new RegExp(sky.name),
      );
      await page.waitForTimeout(60);
    }
  }
  expect(errors).toEqual([]);
});
