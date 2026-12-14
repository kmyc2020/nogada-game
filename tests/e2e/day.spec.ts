import { expect, test } from '@playwright/test';
import { fishWithInjectedResult, gameState } from './helpers';

test('오늘 카드: 남은 시간·오늘 번 돈·할 일 힌트, 잠자기 확인 → 정산 리포트 → 다음 날', async ({
  page,
}) => {
  await page.goto('./?test=1#/work');
  const today = page.getByTestId('today');
  await expect(today).toContainText('오늘 · 1일차');
  await expect(today.getByTestId('today-hours')).toHaveText('12 / 12시간');
  await expect(page.getByTestId('last-report')).toHaveCount(0);

  await fishWithInjectedResult(page, 3);
  await expect(today.getByTestId('today-hours')).toHaveText('11 / 12시간');
  await expect(today.getByTestId('today-hints')).toContainText('팔 수 있는 물건 3개');

  // 하나 팔아 오늘 번 돈을 만든다
  await today.getByRole('link', { name: /팔 수 있는 물건/ }).click();
  await expect(page.getByTestId('screen-market')).toBeVisible();
  await page.getByTestId('sell-open').first().click();
  await page.getByTestId('sell-confirm').click();
  await expect(page.getByTestId('market-notice')).toBeVisible();
  const earned = (await gameState(page)).today.earned;
  expect(earned).toBeGreaterThan(0);

  await page.getByTestId('nav-work').click();
  await expect(today.getByTestId('today-earned')).toContainText(earned.toLocaleString('ko-KR'));

  // 남은 시간이 있으면 한 번 더 묻는다: 더 일하기 → 그대로
  await page.getByTestId('sleep').click();
  await expect(page.getByTestId('sleep-confirm')).toContainText('아직 11시간 남았습니다');
  await page.getByRole('button', { name: '더 일하기' }).click();
  await expect(page.getByTestId('sleep-confirm')).toHaveCount(0);
  expect((await gameState(page)).clock.day).toBe(1);

  await page.getByTestId('sleep').click();
  await page.getByTestId('sleep-yes').click();
  const report = page.getByTestId('day-report');
  await expect(report).toContainText('1일차 정산');
  const s = await gameState(page);
  expect(s.clock.day).toBe(2);
  expect(s.lastReport!.earned).toBe(earned);
  await expect(report.getByTestId('report-earned')).toContainText(earned.toLocaleString('ko-KR'));
  await expect(report.getByTestId('report-next')).toContainText('2일차');
  await expect(page.getByTestId('report-close')).toBeFocused();
  await page.getByTestId('report-close').click();
  await expect(report).toHaveCount(0);

  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  await expect(today.getByTestId('today-hours')).toHaveText('12 / 12시간');
  await expect(today.getByTestId('today-earned')).toHaveText('0냥');

  // 어제 정산 다시 보기, Esc로 닫기
  await page.getByTestId('last-report').click();
  await expect(report).toContainText('1일차 정산');
  await page.keyboard.press('Escape');
  await expect(report).toHaveCount(0);
});

test('첫 실행이면 처음 안내를 보여 주고, 다 보면 시작한다. 새로고침하면 다시 나오지 않는다', async ({
  page,
}) => {
  await page.goto('./?test=1&intro=1#/work');
  const intro = page.getByTestId('intro');
  await expect(intro).toBeVisible();
  await expect(page.getByTestId('intro-step')).toHaveText('1 / 4');
  await expect(intro).toContainText('물빛나루에 오신 것을 환영합니다');
  for (let i = 2; i <= 4; i++) {
    await page.getByTestId('intro-next').click();
    await expect(page.getByTestId('intro-step')).toHaveText(`${i} / 4`);
  }
  await page.getByRole('button', { name: '이전' }).click();
  await expect(page.getByTestId('intro-step')).toHaveText('3 / 4');
  await page.getByTestId('intro-next').click();
  await page.getByTestId('intro-start').click();
  await expect(intro).toHaveCount(0);
  await expect(page.getByTestId('fishing-start')).toBeEnabled();

  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await expect(page.getByTestId('today')).toBeVisible();
  await expect(intro).toHaveCount(0);

  // 더보기에서 다시 볼 수 있다
  await page.getByTestId('nav-more').click();
  await page.getByTestId('intro-again').click();
  await expect(intro).toBeVisible();
  await page.getByTestId('intro-skip').click();
  await expect(intro).toHaveCount(0);
});

test('처음 안내의 마지막 장에서 저장 불러오기로 갈 수 있다', async ({ page }) => {
  await page.goto('./?test=1&intro=1#/work');
  for (let i = 0; i < 3; i++) await page.getByTestId('intro-next').click();
  await page.getByTestId('intro-load').click();
  await expect(page.getByTestId('intro')).toHaveCount(0);
  await expect(page.getByTestId('screen-more')).toBeVisible();
  await expect(page.getByTestId('import-code')).toBeVisible();
});
