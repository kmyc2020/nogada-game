import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState, waitForMinigame } from './helpers';

// 가게(M3-06): 자리 빌리기 → 진열(물건·값) → 점원 → 밤 정산 판매 → 판매 보고서

async function shopkeeperWithFish(page: Page) {
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g3';
    s.player.money = 50_000;
    s.inventory.push({ itemId: 'fish.mackerel', qty: 60, age: 0, quality: 0 });
    api.replaceState(s);
  });
}

test('G3 전에는 가게가 잠겨 있다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await expect(page.getByTestId('shop-card')).toContainText('가게 주인(G3)');
  await expect(page.getByTestId('shop-rent-spot.naru_alley')).toHaveCount(0);
});

test('가게를 빌려 진열하고 점원을 두면 밤에 팔리고 판매 보고서가 나온다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await shopkeeperWithFish(page);
  const alley = data.shop.spots.find((s) => s.id === 'spot.naru_alley')!;
  await page.getByTestId('shop-rent-spot.naru_alley').click();
  await expect(page.getByTestId('town-notice')).toContainText('빌렸습니다');
  await expect(page.getByTestId('shop-slot-0')).toContainText('빈 칸');

  await page.getByTestId('shop-edit-0').click();
  await page.getByTestId('shop-item').selectOption({ label: '🐟 고등어' });
  await page.getByTestId('shop-price-market').click();
  const market = Number(await page.getByTestId('shop-price').inputValue());
  expect(market).toBeGreaterThan(0);
  await page.getByTestId('shop-price').fill(String(Math.round(market * 0.9)));
  await page.getByTestId('shop-put').click();
  await expect(page.getByTestId('shop-slot-info-0')).toContainText('창고에 60개');

  await page.getByTestId('shop-hire').click();
  await expect(page.getByTestId('shop-clerk')).toContainText('있음');
  await expect(page.getByTestId('shop-upkeep')).toContainText(
    (alley.rent + data.shop.clerk.wage).toLocaleString('ko-KR'),
  );

  await page.getByTestId('nav-work').click();
  await page.getByTestId('sleep').click();
  await page.getByTestId('sleep-yes').click();
  await expect(page.getByTestId('report-shop')).toContainText('팔아');
  await page.getByTestId('report-close').click();
  await page.getByTestId('nav-town').click();
  const s = await gameState(page);
  const report = s.lastReport!.shop!;
  expect(report.open).toBe(true);
  expect(report.slots[0]!.visitors + report.browsed).toBe(report.customers);
  await expect(page.getByTestId('shop-report-customers')).toContainText(
    `손님 ${report.customers}명`,
  );
  await expect(page.getByTestId('shop-report-row')).toContainText(
    `${report.slots[0]!.sold}개 팔림`,
  );
});

test("가게를 빌리면 좌판 흥정에서 '가게 보기'를 골라 가게 칸 수만큼 진열해 흥정한다", async ({
  page,
}) => {
  await page.goto('./?test=1#/work');
  await shopkeeperWithFish(page);
  const card = page.getByTestId('job-haggle');
  const shopStall = card.locator('input[value="stall.shop_alley"]');
  await expect(shopStall).toBeDisabled();
  await expect(card).toContainText('가게를 빌리면');

  await page.evaluate(() =>
    window.__nogadaTest!.dispatch({ type: 'shop/rent', spotId: 'spot.naru_alley' }),
  );
  await expect(shopStall).toBeEnabled();
  await shopStall.check();
  const alley = data.shop.spots.find((s) => s.id === 'spot.naru_alley')!;
  await expect(page.getByTestId('haggle-slots')).toContainText(`진열 칸 ${alley.slots}개`);
  await page.getByTestId('haggle-start').click();
  await waitForMinigame(page, 'job.haggle');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as {
    plan: { stallId: string; slots: number };
  };
  expect(plan.plan.stallId).toBe('stall.shop_alley');
  expect(plan.plan.slots).toBe(alley.slots);
});
