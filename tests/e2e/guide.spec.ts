import { expect, test } from '@playwright/test';
import { fishWithInjectedResult, visit, waitForMinigame } from './helpers';

// 노가다 시작 전 안내(M2-15). 다른 E2E는 ?test=1이라 안내가 뜨지 않고, 여기서는 guide를 켠다.

test('처음 시작할 때 안내가 뜨고, 시작을 누르면 판이 열린다', async ({ page }) => {
  await visit(page, 'place.dock', 'test=1&guide=1');
  await page.getByTestId('fishing-start').click();
  const guide = page.getByTestId('job-guide');
  await expect(guide).toBeVisible();
  await expect(guide).toContainText('나루 낚시 하는 법');
  await expect(page.getByTestId('guide-goal')).toContainText('미끼 5개');
  await expect(guide).toContainText('PC');
  await expect(guide).toContainText('폰');
  await expect(page.getByTestId('play')).toHaveCount(0);
  await page.getByTestId('guide-start').click();
  await expect(guide).toHaveCount(0);
  await waitForMinigame(page, 'job.fishing');
});

test('안내를 닫으면 시작하지 않고, 다음부터는 안내 없이 시작한다. 하는 법으로 다시 볼 수 있다', async ({
  page,
}) => {
  await visit(page, 'place.dock', 'test=1&guide=1');
  await page.getByTestId('fishing-start').click();
  await expect(page.getByTestId('job-guide')).toBeVisible();
  await page.getByTestId('guide-close').click();
  await expect(page.getByTestId('job-guide')).toHaveCount(0);
  await expect(page.getByTestId('play')).toHaveCount(0);
  const seen = await page.evaluate(
    () => JSON.parse(localStorage.getItem('nogada-game/settings') ?? '{}').seenGuides,
  );
  expect(seen).toEqual(['job.fishing']);

  // 두 번째는 안내 없이 바로 판이 열린다(헬퍼가 시작 → 판 → 결과까지 확인)
  await fishWithInjectedResult(page, 1);

  // 하는 법: 시작 버튼 없이 다시 보기만
  await page.getByTestId('guide-job.fishing').click();
  const guide = page.getByTestId('job-guide');
  await expect(guide).toBeVisible();
  await expect(page.getByTestId('guide-start')).toHaveCount(0);
  await expect(guide.getByText('자세한 설명')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
});

test('안내 창은 작은 화면에서도 넘치지 않고 버튼을 누를 수 있다', async ({ page }) => {
  await visit(page, 'place.dock', 'test=1&guide=1');
  await page.getByTestId('fishing-start').click();
  const start = page.getByTestId('guide-start');
  await start.scrollIntoViewIfNeeded();
  await expect(start).toBeInViewport();
  const box = await start.boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
