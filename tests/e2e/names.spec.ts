import { expect, test } from '@playwright/test';

test('별명: 엉뚱한 기록이 있으면 알려 주고, 장부에서 달고 뗀다', async ({ page }) => {
  await page.goto('/?try=names');
  // 창 묶음을 받으면 마을에 선 채로 알림이 뜬다
  await expect(page.getByTestId('toast')).toContainText('별명');
  await page.getByTestId('open-book').click();
  await page.getByTestId('tab-names').click();
  const rain = page.getByTestId('name-nick.rain');
  await expect(rain).toHaveAttribute('aria-pressed', 'true');
  const sandal = page.getByTestId('name-nick.sandal');
  await sandal.click();
  await expect(sandal).toHaveAttribute('aria-pressed', 'true');
  await expect(rain).toHaveAttribute('aria-pressed', 'false');
  await sandal.click();
  await expect(sandal).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('names-left').locator('li').first()).toBeVisible();
  // 가로로 넘치지 않는다
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
