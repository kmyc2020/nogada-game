import { expect, test } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState } from './helpers';

// 대출(M3-08): 한도 안에서 빌리기 → 밤에 이자 → 다 갚으면 신용 오름

test('G3 전에는 대출이 잠겨 있다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await expect(page.getByTestId('loan-card')).toContainText('가게 주인(G3)');
  await expect(page.getByTestId('loan-borrow')).toHaveCount(0);
});

test('빌리면 현금이 늘고 순자산은 그대로이며, 하룻밤 뒤 다 갚으면 신용이 오른다', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g3';
    s.player.money = 20_000;
    api.replaceState(s);
  });
  const card = page.getByTestId('loan-card');
  await expect(page.getByTestId('loan-credit')).toHaveText(
    data.bank.loan.credit.tiers[data.bank.loan.credit.start]!.name,
  );
  await page.getByTestId('loan-amount').fill('5000');
  await page.getByTestId('loan-borrow').click();
  await expect(page.getByTestId('town-notice')).toContainText('빌렸습니다');
  await expect(page.getByTestId('loan-owed')).toContainText('5,000');
  expect((await gameState(page)).player.money).toBe(25_000);

  await page.getByTestId('nav-work').click();
  await page.getByTestId('sleep').click();
  await page.getByTestId('sleep-yes').click();
  const daily = Math.floor(5000 * data.bank.loan.dailyRate);
  await expect(page.getByTestId('report-loan-interest')).toContainText(String(daily));
  await page.getByTestId('report-close').click();

  await page.getByTestId('nav-town').click();
  await expect(page.getByTestId('loan-owed')).toContainText((5000 + daily).toLocaleString('ko-KR'));
  await card.getByRole('button', { name: '다 갚기' }).click();
  await page.getByTestId('loan-repay').click();
  await expect(page.getByTestId('town-notice')).toContainText('신용이');
  const s = await gameState(page);
  expect(s.bank.loan).toBeNull();
  expect(s.bank.credit).toBe(data.bank.loan.credit.start + 1);
  await expect(page.getByTestId('loan-credit')).toHaveText(
    data.bank.loan.credit.tiers[data.bank.loan.credit.start + 1]!.name,
  );
});
