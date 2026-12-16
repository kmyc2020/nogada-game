import { expect, test, type Page } from '@playwright/test';
import { e2eData } from './gameData';
import { eventsOn, isJobClosedByWeather, rumorsOn, weatherOn } from '../../src/core/world';
import { text } from '../../src/ui/text.ko';
import { gameState } from './helpers';

const data = e2eData;

/** 날짜만 바꾼다(날씨·사건·소문은 시드와 날짜로 정해진다) */
async function setDay(page: Page, day: number) {
  await page.evaluate((d) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.day = d;
    api.replaceState(s);
  }, day);
}

function findDay(pred: (day: number) => boolean): number {
  for (let day = data.world.calm.days + 1; day < 3000; day++) if (pred(day)) return day;
  throw new Error('조건에 맞는 날이 없습니다');
}

test('새 게임 첫날은 맑고, 오늘 카드에 날씨와 내일 예보가 보인다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  const calm = data.weatherById[data.world.calm.weather]!;
  await expect(page.getByTestId('status-weather')).toContainText(calm.name);
  await expect(page.getByTestId('weather-today')).toContainText(calm.name);
  await expect(page.getByTestId('weather-forecast')).toContainText('예보가 맞을 확률');
});

test('폭풍인 날은 낚시 카드가 닫히고, 정산 리포트에 새 날의 날씨가 나온다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  const seed = (await gameState(page)).meta.seed;
  const storm = findDay((d) => isJobClosedByWeather(data, seed, d, 'job.fishing'));
  await setDay(page, storm);
  const w = weatherOn(data, seed, storm);
  await expect(page.getByTestId('status-weather')).toContainText(w.name);
  await expect(page.getByTestId('fishing-closed')).toBeVisible();
  await expect(page.getByTestId('fishing-start')).toBeDisabled();

  // 잠을 자면 리포트에 다음 날 날씨가 나온다
  await page.getByTestId('sleep').click();
  await page.getByTestId('sleep-yes').click();
  const report = page.getByTestId('day-report');
  await expect(report).toBeVisible();
  const next = weatherOn(data, seed, storm + 1);
  await expect(report.getByTestId('weather-today')).toContainText(next.name);
  await expect(report.getByTestId('weather-forecast')).toBeVisible();
  await page.getByTestId('report-close').click();
  if (!isJobClosedByWeather(data, seed, storm + 1, 'job.fishing')) {
    await expect(page.getByTestId('fishing-closed')).toHaveCount(0);
    await expect(page.getByTestId('fishing-start')).toBeEnabled();
  }
});

test('장터 소식에 지금 일어난 일과 들리는 소문이 출처·확률과 함께 보인다', async ({ page }) => {
  await page.goto('./?test=1#/market');
  const seed = (await gameState(page)).meta.seed;
  const day = findDay(
    (d) => eventsOn(data, seed, d).length > 0 && rumorsOn(data, seed, d).length > 0,
  );
  await setDay(page, day);
  const news = page.getByTestId('market-news');
  for (const ev of eventsOn(data, seed, day)) {
    await expect(news.getByTestId('news-events')).toContainText(ev.def.name);
  }
  const rumors = news.getByTestId('news-rumors').locator('li');
  await expect(rumors).toHaveCount(rumorsOn(data, seed, day).length);
  await expect(rumors.first()).toContainText('맞을 확률');

  // 조용한 날에는 없다는 안내가 나온다
  const quiet = findDay((d) => eventsOn(data, seed, d).length === 0);
  await setDay(page, quiet);
  await expect(news).toContainText(text.world.noEvents);
});
