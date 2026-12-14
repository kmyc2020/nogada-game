import { expect, test } from '@playwright/test';

// 모든 프로젝트(desktop·mobile·small)에서 첫 화면이 오류 없이 뜨고 가로로 넘치지 않는지 확인한다.
test('첫 화면: 새 게임이 시작되고 상태줄이 보인다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('./');
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  await expect(page.getByTestId('status-clock')).toContainText('8시');
  await expect(page.getByTestId('screen-work')).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
});

test('입력 장치가 프로젝트 설정과 맞다', async ({ page }, testInfo) => {
  await page.goto('./');
  const hasTouch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  expect(hasTouch).toBe(testInfo.project.name !== 'desktop');
});

test('더보기에 빌드 정보(버전·커밋 해시)가 보인다', async ({ page }) => {
  await page.goto('./#/more');
  await expect(page.getByTestId('build-info')).toHaveText(/^v\d+\.\d+\.\d+ · [0-9a-z]{5,7} · /);
});
