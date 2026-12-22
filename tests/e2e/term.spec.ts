import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState, goToBed, openPanel, setup, skipDays, visit } from './helpers';

const week = data.bank.term.products.find((p) => p.id === 'term.week')!;

async function openTermTab(page: Page) {
  await visit(page, 'place.bank');
  await page.getByTestId('tab-term').click();
}

test('뜨내기는 정기예금이 잠겨 있고, 좌판상이 되면 가입 → 만기 밤에 원금+이자를 현금으로 받는다', async ({
  page,
}) => {
  await openTermTab(page);
  await expect(page.getByTestId('term-locked')).toBeVisible();
  await setup(page, { gradeId: 'grade.g2', money: 5000 });
  await page.getByTestId('term-product-term.week').click();
  await page.getByTestId('term-amount').fill('2000');
  const interest = Math.floor(2000 * week.dailyRate * week.days);
  await expect(page.getByTestId('term-preview')).toContainText(`${week.days}일째 밤 만기`);
  await expect(page.getByTestId('term-preview')).toContainText(`${interest}냥`);
  await page.getByTestId('term-open').click();
  await expect(page.getByTestId('say')).toContainText('7일 정기예금');
  await expect(page.getByTestId('term-1')).toContainText('2,000냥');
  expect((await gameState(page)).player.money).toBe(3000);

  // 순자산에는 원금이 그대로 들어간다
  await openPanel(page, 'book');
  await expect(page.getByTestId('assets-terms')).toContainText('2,000냥');

  await skipDays(page, week.days - 1);
  await openTermTab(page);
  await expect(page.getByTestId('term-1')).toContainText('오늘 밤 만기');

  await goToBed(page);
  const report = page.getByTestId('day-report');
  await expect(report.getByTestId('report-terms')).toContainText(`이자 ${interest}냥`);
  await expect(report.getByTestId('report-interest')).toContainText(`${interest}냥`);
  const s = await gameState(page);
  expect(s.player.money).toBe(3000 + 2000 + interest);
  expect(s.bank.terms).toHaveLength(0);
});

test('중도 해지는 한 번 더 묻고, 원금만 돌려준다', async ({ page }) => {
  await openTermTab(page);
  await setup(page, { gradeId: 'grade.g2', money: 5000 });
  await page.getByTestId('term-amount').fill('3000');
  await page.getByTestId('term-open').click();
  const term = page.getByTestId('term-1');
  await expect(term).toBeVisible();
  await skipDays(page, 3);

  await page.getByTestId('term-cancel-1').click();
  await expect(page.getByTestId('term-cancel-confirm-1')).toBeVisible();
  await page.getByRole('button', { name: '그대로 두기' }).click();
  await expect(term).toBeVisible();

  const before = (await gameState(page)).player.money;
  await page.getByTestId('term-cancel-1').click();
  await page.getByTestId('term-cancel-confirm-1').click();
  await expect(page.getByTestId('say')).toContainText('이자는 없습니다');
  await expect(term).toHaveCount(0);
  expect((await gameState(page)).player.money).toBe(before + 3000);
});
