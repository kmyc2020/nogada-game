import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import {
  closeReport,
  closeRound,
  gameState,
  goToBed,
  setup,
  visit,
  waitForMinigame,
} from './helpers';

// 가게(M3-06): 자리 빌리기 → 진열(물건·값) → 점원 → 밤 정산 판매 → 어젯밤 장사

const alley = data.shop.spots.find((s) => s.id === 'spot.naru_alley')!;
const shopkeeperWithFish = (page: Page) =>
  setup(page, {
    gradeId: 'grade.g3',
    money: 50_000,
    inventory: [{ itemId: 'fish.mackerel', qty: 60, age: 0, quality: 0 }],
  });

test('G3 전에는 가게가 잠겨 있다', async ({ page }) => {
  await visit(page, 'place.shop_alley');
  await expect(page.getByTestId('place-locked')).toContainText("'가게 주인'");
  await expect(page.getByTestId('shop-rent-spot.naru_alley')).toHaveCount(0);
});

test('가게를 빌려 진열하고 점원을 두면 밤에 팔리고 판매 보고서가 나온다', async ({ page }) => {
  await visit(page, 'place.shop_alley');
  await shopkeeperWithFish(page);
  await page.getByTestId('shop-rent-spot.naru_alley').click();
  await expect(page.getByTestId('say')).toContainText('빌렸습니다');
  await expect(page.getByTestId('shop-slot-0')).toContainText('빈 칸');

  await page.getByTestId('shop-slot-0').click();
  await page.locator('[data-testid^="shop-pick-fish.mackerel"]').click();
  // 고르면 지금 장터 값이 먼저 적힌다
  const market = Number(await page.getByTestId('shop-price').inputValue());
  expect(market).toBeGreaterThan(0);
  await page.getByTestId('shop-price').fill(String(Math.round(market * 0.9)));
  await page.getByTestId('shop-put').click();
  await expect(page.getByTestId('shop-slot-0')).toContainText('고등어');

  await page.getByTestId('shop-hire').click();
  await expect(page.getByTestId('shop-fire')).toBeVisible();
  await expect(page.getByTestId('shop-upkeep')).toContainText(
    (alley.rent + data.shop.clerk.wage).toLocaleString('ko-KR'),
  );

  await goToBed(page);
  await expect(page.getByTestId('report-shop')).toContainText('팔아');
  await closeReport(page);
  await visit(page, 'place.shop_alley');
  await page.getByTestId('tab-report').click();
  const report = (await gameState(page)).lastReport!.shop!;
  expect(report.open).toBe(true);
  expect(report.slots[0]!.visitors + report.browsed).toBe(report.customers);
  await expect(page.getByTestId('shop-report-customers')).toContainText(
    `손님 ${report.customers}명`,
  );
  await expect(page.getByTestId('shop-report-row')).toContainText(
    `${report.slots[0]!.sold}개 팔림`,
  );
  // 한 번에 한 곳만 빌린다
  await visit(page, 'place.shop_main');
  await expect(page.getByTestId('shop-other')).toContainText('지금 빌린 곳');
});

test("빌린 가게에서 '직접 팔기'를 하면 가게 칸 수만큼 진열해 흥정한다", async ({ page }) => {
  await visit(page, 'place.shop_alley');
  await shopkeeperWithFish(page);
  await page.getByTestId('shop-rent-spot.naru_alley').click();
  await page.getByTestId('tab-tend').click();
  await expect(page.getByTestId('haggle-slots')).toContainText(`/${alley.slots}`);
  await page.getByTestId('haggle-start').click();
  await waitForMinigame(page, 'job.haggle');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as {
    plan: { stallId: string; slots: number; customers: { fussy?: { id: string } }[] };
  };
  expect(plan.plan.stallId).toBe('stall.shop_alley');
  expect(plan.plan.slots).toBe(alley.slots);

  // 하루 첫 판에는 까다로운 손님이 오고, 다녀가면 수첩에 적힌다(M9-30a)
  const { customers } = plan.plan;
  const n = customers.findIndex((c) => c.fussy);
  expect(n).toBeGreaterThanOrEqual(0);
  const moves = [
    ...Array.from({ length: n }, () => ({ kind: 'pass' })),
    { kind: 'offer', price: 1 },
  ];
  const display = [{ itemId: 'fish.mackerel', age: 0, quality: 0 }];
  await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), { display, moves });
  await closeRound(page);
  await visit(page, 'place.shop_alley');
  await page.getByTestId('tab-tend').click();
  await expect(page.getByTestId(`shop-${customers[n]!.fussy!.id}`)).toBeVisible();
});
