import { expect, test, type Page } from '@playwright/test';
import { skipDays } from './helpers';

const day = (page: Page) => page.getByTestId('status-day');

/** 저장 1을 4일차까지 해 두고 다시 켠다 */
async function playThenReopen(page: Page) {
  await page.goto('./?test=1&title=1');
  // 저장이 하나도 없으면 시작 화면 없이 바로 새 게임이다
  await expect(day(page)).toHaveText('1일차');
  await skipDays(page, 3);
  await expect(day(page)).toHaveText('4일차');
  await page.reload();
  await expect(page.getByTestId('title')).toBeVisible();
}

test('다시 켜면 시작 화면에서 이어 하고, 새로 해도 하던 저장이 남아 골라 연다', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await playThenReopen(page);
  await expect(page.getByTestId('title-continue')).toContainText('4일차');
  await page.getByTestId('title-continue').click();
  await expect(day(page)).toHaveText('4일차');

  await page.reload();
  await page.getByTestId('title-new').click();
  await expect(day(page)).toHaveText('1일차');
  await skipDays(page, 1);
  await page.reload();
  // 마지막에 하던 것은 새 저장이다
  await expect(page.getByTestId('title-continue')).toContainText('2일차');
  await page.getByTestId('title-load').click();
  await page.getByTestId('slot-1').getByRole('button', { name: /4일차/ }).click();
  await expect(day(page)).toHaveText('4일차');
  expect(errors).toEqual([]);
});

test('불러오기에서 이름을 바꾸고, 복사하고, 확인을 거쳐 지운다', async ({ page }) => {
  await playThenReopen(page);
  await page.getByTestId('title-load').click();
  const first = page.getByTestId('slot-1');
  const more = first.getByRole('button', { name: /더 보기/ });
  await more.click();
  await first.getByRole('button', { name: '이름 바꾸기' }).click();
  await first.getByLabel('저장 이름').fill('범 키우는 판');
  await first.getByRole('button', { name: '바꾸기', exact: true }).click();
  await expect(first).toContainText('범 키우는 판');

  await more.click();
  await first.getByRole('button', { name: '복사' }).click();
  await expect(page.getByTestId('slot-2')).toContainText('4일차');

  if ((await first.getByRole('button', { name: '지우기' }).count()) === 0) await more.click();
  await first.getByRole('button', { name: '지우기' }).click();
  await first.getByRole('button', { name: '취소' }).click();
  await expect(first).toBeVisible();
  await more.click();
  await first.getByRole('button', { name: '지우기' }).click();
  await first.getByRole('button', { name: '네, 지웁니다' }).click();
  await expect(first).toHaveCount(0);
  await expect(page.getByTestId('slot-2')).toBeVisible();

  const box = await page.getByTestId('slot-list').evaluate((el) => ({
    wide: el.scrollWidth - el.clientWidth,
    low: [...el.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 43.5)
      .length,
  }));
  expect(box).toEqual({ wide: 0, low: 0 });
});
