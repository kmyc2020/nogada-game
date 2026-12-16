import { expect, test, type Page } from '@playwright/test';
import { gameState } from './helpers';
import { e2eData as data } from './gameData';

const week = data.bank.term.products.find((p) => p.id === 'term.week')!;

async function becomeG2(page: Page, money: number) {
  await page.evaluate((m) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g2';
    s.player.money = m;
    api.replaceState(s);
  }, money);
}

/** 정산 리포트를 열지 않고 하루를 넘긴다(준비용) */
async function skipDays(page: Page, n: number) {
  await page.evaluate((k) => {
    const api = window.__nogadaTest!;
    for (let i = 0; i < k; i++) api.dispatch({ type: 'day/sleep' });
  }, n);
}

test('행상은 정기예금이 잠겨 있고, 좌판상이 되면 가입 → 만기 밤에 원금+이자를 현금으로 받는다', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  await expect(page.getByTestId('term-locked')).toBeVisible();
  await becomeG2(page, 5000);
  const card = page.getByTestId('term-card');
  await card.getByTestId('term-product-term.week').check();
  await card.getByTestId('term-amount').fill('2000');
  const interest = Math.floor(2000 * week.dailyRate * week.days);
  await expect(card.getByTestId('term-preview')).toContainText(`${week.days}일째 밤 만기`);
  await expect(card.getByTestId('term-preview')).toContainText(`${interest}냥`);
  await card.getByTestId('term-open').click();
  await expect(page.getByTestId('town-notice')).toContainText('7일 정기예금');
  await expect(card.getByTestId('term-1')).toContainText('2,000냥');
  expect((await gameState(page)).player.money).toBe(3000);

  // 순자산에는 원금이 그대로 들어간다
  await page.getByTestId('nav-assets').click();
  await expect(page.getByTestId('assets-terms')).toContainText('2,000냥');

  await skipDays(page, week.days - 1);
  await page.getByTestId('nav-town').click();
  await expect(card.getByTestId('term-1')).toContainText('오늘 밤 만기');

  await page.getByTestId('nav-work').click();
  await page.getByTestId('sleep').click();
  await page.getByTestId('sleep-yes').click();
  const report = page.getByTestId('day-report');
  await expect(report.getByTestId('report-terms')).toContainText(`이자 ${interest}냥`);
  await expect(report.getByTestId('report-interest')).toContainText(`${interest}냥`);
  const s = await gameState(page);
  expect(s.player.money).toBe(3000 + 2000 + interest);
  expect(s.bank.terms).toHaveLength(0);
});

test('중도 해지는 한 번 더 묻고, 원금만 돌려준다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await becomeG2(page, 5000);
  const card = page.getByTestId('term-card');
  await card.getByTestId('term-amount').fill('3000');
  await card.getByTestId('term-open').click();
  await expect(card.getByTestId('term-1')).toBeVisible();
  await skipDays(page, 3);

  await card.getByTestId('term-cancel-1').click();
  await expect(card.getByTestId('term-cancel-confirm-1')).toBeVisible();
  await card.getByRole('button', { name: '그대로 두기' }).click();
  await expect(card.getByTestId('term-1')).toBeVisible();

  const before = (await gameState(page)).player.money;
  await card.getByTestId('term-cancel-1').click();
  await card.getByTestId('term-cancel-confirm-1').click();
  await expect(page.getByTestId('town-notice')).toContainText('이자는 없습니다');
  await expect(card.getByTestId('term-1')).toHaveCount(0);
  expect((await gameState(page)).player.money).toBe(before + 3000);
});
