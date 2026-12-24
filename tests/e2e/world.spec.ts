import { expect, test } from '@playwright/test';
import { fateOf } from '../../src/core/calendar';
import { e2eData } from './gameData';
import { eventsOn, isJobClosedByWeather, rumorsOn, weatherOn } from '../../src/core/world';
import { closeReport, gameState, goToBed, openPanel, setup, visit } from './helpers';
import { townText } from '../../src/ui/townText';

const data = e2eData;

function findDay(pred: (day: number) => boolean): number {
  for (let day = data.world.calm.days + 1; day < 3000; day++) if (pred(day)) return day;
  throw new Error('조건에 맞는 날이 없습니다');
}

test('새 게임 첫날은 맑고, 장부에 날씨와 내일 예보가 보인다', async ({ page }) => {
  await openPanel(page, 'book');
  const calm = data.weatherById[data.world.calm.weather]!;
  await expect(page.getByTestId('status-weather')).toHaveAttribute('aria-label', /날씨/);
  await expect(page.getByTestId('weather-today')).toContainText(calm.name);
  await expect(page.getByTestId('weather-forecast')).toContainText('예보가 맞을 확률');
});

test('폭풍인 날은 낚시가 닫히고, 정산 리포트에 새 날의 날씨가 나온다', async ({ page }) => {
  await visit(page, 'place.dock');
  const seed = (await gameState(page)).meta.seed;
  const storm = findDay((d) => isJobClosedByWeather(data, fateOf(seed), d, 'job.fishing'));
  await setup(page, { day: storm });
  await expect(page.getByTestId('fishing-closed')).toBeVisible();
  await expect(page.getByTestId('fishing-start')).toBeDisabled();

  await goToBed(page);
  const report = page.getByTestId('day-report');
  const next = weatherOn(data, fateOf(seed), storm + 1);
  await expect(report.getByTestId('weather-today')).toContainText(next.name);
  await expect(report.getByTestId('weather-forecast')).toBeVisible();
  await closeReport(page);
  if (!isJobClosedByWeather(data, fateOf(seed), storm + 1, 'job.fishing')) {
    await visit(page, 'place.dock');
    await expect(page.getByTestId('fishing-closed')).toHaveCount(0);
    await expect(page.getByTestId('fishing-start')).toBeEnabled();
  }
});

test('장터 소식 탭에 지금 일어난 일과 들리는 소문이 출처·확률과 함께 보인다', async ({ page }) => {
  await visit(page, 'place.market');
  const seed = (await gameState(page)).meta.seed;
  const day = findDay(
    (d) => eventsOn(data, seed, d).length > 0 && rumorsOn(data, seed, d).length > 0,
  );
  await setup(page, { day });
  await page.getByTestId('tab-news').click();
  const news = page.getByTestId('market-news');
  for (const ev of eventsOn(data, seed, day)) {
    await expect(news.getByTestId('news-events')).toContainText(ev.def.name);
  }
  const rumors = news.getByTestId('news-rumors').locator('li');
  await expect(rumors).toHaveCount(rumorsOn(data, seed, day).length);
  await expect(rumors.first()).toContainText('맞을 확률');

  // 조용한 날에는 없다는 안내가 나온다
  await setup(page, { day: findDay((d) => eventsOn(data, seed, d).length === 0) });
  await expect(news).toContainText(townText.world.noEvents);
});
