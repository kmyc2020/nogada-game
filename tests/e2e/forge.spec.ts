import { expect, test, type Page } from '@playwright/test';

/** 판의 좌표(360×640)를 누른다 */
async function tapAt(page: Page, x: number, y: number) {
  const box = (await page.locator('[data-testid="play"] canvas').boundingBox())!;
  const k = Math.min(box.width / 360, box.height / 640);
  await page.mouse.click(
    box.x + (box.width - 360 * k) / 2 + x * k,
    box.y + (box.height - 640 * k) / 2 + y * k,
  );
  await page.waitForTimeout(420);
}

test('맛보기: 무기를 두드려 모양을 잡고, 있던 모양과 견줘 고른다(M9-20a)', async ({ page }) => {
  await page.goto('?try=forge');
  await page.getByTestId('forge-go').click();
  await expect(page.getByTestId('play')).toBeVisible();
  // 첫 안내를 닫는다
  await tapAt(page, 180, 300);
  for (const x of [64, 64, 180, 64, 64, 64, 64, 180, 64, 64]) await tapAt(page, x, 520);
  await page.keyboard.press('Escape');
  await page.getByTestId('play-finish').click();
  const result = page.getByTestId('forge-result');
  await expect(result).toContainText('묵직한 은빛 칼');
  await page.getByTestId('forge-take').click();
  await expect(page.getByTestId('gear-panel')).toContainText('묵직한 은빛 칼');
  await expect(page.getByTestId('forge-now')).toContainText('모아치기');
});
