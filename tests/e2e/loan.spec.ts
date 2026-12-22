import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { closeReport, gameState, goToBed, setup, visit } from './helpers';

// 대출(M3-08): 한도 안에서 빌리기 → 밤에 이자 → 다 갚으면 신용 오름

async function openLoanTab(page: Page) {
  await visit(page, 'place.bank');
  await page.getByTestId('tab-loan').click();
}

test('G3 전에는 대출이 잠겨 있다', async ({ page }) => {
  await openLoanTab(page);
  await expect(page.getByTestId('loan-locked')).toContainText('가게 주인');
  await expect(page.getByTestId('loan-borrow')).toHaveCount(0);
});

test('빌리면 현금이 늘고 순자산은 그대로이며, 하룻밤 뒤 다 갚으면 신용이 오른다', async ({
  page,
}) => {
  await openLoanTab(page);
  await setup(page, { gradeId: 'grade.g3', money: 20_000 });
  await expect(page.getByTestId('loan-credit')).toHaveText(
    data.bank.loan.credit.tiers[data.bank.loan.credit.start]!.name,
  );
  await page.getByTestId('loan-amount').fill('5000');
  await page.getByTestId('loan-borrow').click();
  await expect(page.getByTestId('say')).toContainText('빌렸습니다');
  await expect(page.getByTestId('loan-owed')).toContainText('5,000');
  expect((await gameState(page)).player.money).toBe(25_000);

  await goToBed(page);
  const daily = Math.floor(5000 * data.bank.loan.dailyRate);
  await expect(page.getByTestId('report-loan-interest')).toContainText(String(daily));
  await closeReport(page);

  await openLoanTab(page);
  await expect(page.getByTestId('loan-owed')).toContainText((5000 + daily).toLocaleString('ko-KR'));
  await page.getByTestId('loan-fill-repay').click();
  await page.getByTestId('loan-repay').click();
  await expect(page.getByTestId('say')).toContainText('신용이');
  const s = await gameState(page);
  expect(s.bank.loan).toBeNull();
  expect(s.bank.credit).toBe(data.bank.loan.credit.start + 1);
  await expect(page.getByTestId('loan-credit')).toHaveText(
    data.bank.loan.credit.tiers[data.bank.loan.credit.start + 1]!.name,
  );
});
