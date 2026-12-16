import { expect, test } from '@playwright/test';
import { fishWithInjectedResult, gameState, sleepViaUi } from './helpers';

/**
 * M1 완료 기준 2: 새 게임 → 낚시 1판 → 판매 → 예금 → 잠자기 → 다음 날 → 낚싯대 구매 → G2 승급
 * → 내보내기 → 새 게임 → 불러오기 → 상태 동일. 모든 단계를 화면 조작으로 한다.
 * 승급 조건(순자산 4,000냥)을 채우는 돈만 디버그 패널로 받는다(돈 버는 경로는 위 단계와 다른 E2E가 검증).
 */
test('M1 시나리오: 낚시 → 판매 → 예금 → 잠자기 → 낚싯대 → 승급 → 저장 왕복', async ({ page }) => {
  await page.goto('./?test=1&debug=1#/work');
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  const start = await gameState(page);

  // 낚시 1판(성과 주입 — 실제 입력은 fishing.spec.ts)
  await fishWithInjectedResult(page, 3, (id) => id.startsWith('fish.'));
  const afterFishing = await gameState(page);
  expect(afterFishing.inventory.length).toBeGreaterThan(0);

  // 장터에서 한 묶음을 전부 판다
  await page.getByTestId('nav-market').click();
  const lot = afterFishing.inventory[0]!;
  const card = page.getByTestId(`lot-${lot.itemId}-0`);
  await card.getByTestId('sell-open').click();
  await card.getByTestId('sell-confirm').click();
  await expect(page.getByTestId('market-notice')).toContainText('팔아');
  const afterSale = await gameState(page);
  expect(afterSale.player.money).toBeGreaterThan(start.player.money);

  // 은행에 200냥 맡긴다(하루 0.5% → 이자 1냥)
  await page.getByTestId('nav-town').click();
  const bank = page.getByTestId('bank-card');
  await bank.getByTestId('bank-amount').fill('200');
  await bank.getByTestId('bank-deposit').click();
  await expect(bank.getByTestId('bank-deposit-balance')).toHaveText('200냥');

  // 잠자기 → 정산 리포트 → 다음 날(이자가 붙는다)
  await sleepViaUi(page);
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  expect((await gameState(page)).bank.deposit).toBe(201);

  // 승급에 필요한 돈을 디버그 패널로 받는다
  await page.getByTestId('debug-open').click();
  await page.getByTestId('debug-money-10000').click();
  await page.getByRole('button', { name: '닫기' }).click();
  await expect(page.getByTestId('debug-panel')).toHaveCount(0);

  // 마을: 유리섬유 낚싯대를 사서 장착하고, 좌판상으로 승급한다
  await page.getByTestId('nav-town').click();
  const shop = page.getByTestId('tool-shop');
  await shop.getByTestId('tool-tool.rod.fiberglass').getByTestId('tool-buy').click();
  await expect(
    shop.getByTestId('tool-tool.rod.fiberglass').getByTestId('tool-equipped'),
  ).toBeVisible();
  const grade = page.getByTestId('grade-card');
  await grade.getByTestId('promote').click();
  await expect(grade.getByTestId('grade-now')).toHaveText('좌판상');
  await expect(page.getByTestId('status-grade')).toContainText('좌판상');

  // 저장 코드로 내보내기 → 새 게임 → 불러오기
  await page.getByTestId('nav-more').click();
  const before = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  await page.getByRole('button', { name: '저장 코드 복사' }).click();
  const code = await page.getByTestId('export-code').inputValue();
  expect(code).toMatch(/^NG1\./);

  await page.getByRole('button', { name: '새 게임 시작' }).click();
  await page.getByRole('button', { name: '네, 시작합니다' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  await expect(page.getByTestId('status-grade')).toContainText('뜨내기');

  await page.getByTestId('import-code').fill(code);
  await page.getByRole('button', { name: '코드 읽기' }).click();
  await expect(page.getByTestId('save-preview')).toContainText('2일차');
  await page.getByRole('button', { name: '이 저장으로 바꾸기' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  const after = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  expect(after).toBe(before);

  const s = JSON.parse(after) as Awaited<ReturnType<typeof gameState>>;
  expect(s.player.gradeId).toBe('grade.g2');
  expect(s.tools.equipped['slot.rod']).toBe('tool.rod.fiberglass');
  expect(s.meta.debugUsed).toBe(true);
});
