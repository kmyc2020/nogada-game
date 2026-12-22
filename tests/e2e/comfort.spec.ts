import { expect, test } from '@playwright/test';

test('글자 크기·빠르기·움직임·진한 글자를 고르면 바로 바뀌고 다시 열어도 그대로다(M7-04)', async ({
  page,
}) => {
  await page.goto('/?test=1#/menu');
  const root = page.locator('html');
  await expect(root).toHaveCSS('font-size', '16px');
  await page.getByTestId('comfort-text-huge').click();
  await expect(root).toHaveCSS('font-size', '20.8px');
  await page.getByTestId('comfort-speed-slow').click();
  await page.getByTestId('comfort-calm').click();
  await page.getByTestId('comfort-contrast').click();
  await expect(page.getByTestId('comfort-contrast')).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(root).toHaveCSS('font-size', '20.8px');
  await expect(root).toHaveAttribute('data-calm');
  await expect(root).toHaveAttribute('data-contrast');
  await expect(page.getByTestId('comfort-speed-slow')).toHaveAttribute('aria-pressed', 'true');
  // 아주 큰 글자에서도 화면이 옆으로 넘치지 않고 돈이 다 보인다
  await page.goto('/?test=1#/');
  const right = await page.locator('.hud__money').evaluate((e) => e.getBoundingClientRect().right);
  expect(right).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.goto('/?test=1#/menu');
  await page.getByTestId('comfort-text-normal').click();
  await expect(root).toHaveCSS('font-size', '16px');
});
