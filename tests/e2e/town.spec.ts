import { expect, test, type Page } from '@playwright/test';
import { e2eData as gameData } from './gameData';
import { gameState } from './helpers';

/** 테스트 훅으로 현금을 정해 둔다(돈 벌기는 market·fishing 테스트가 따로 검증한다) */
async function setMoney(page: Page, money: number) {
  await page.evaluate((m) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.money = m;
    api.replaceState(s);
  }, money);
}

test('낚싯대를 사서 장착하면 돈이 빠지고 일터에 새 낚싯대가 보인다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await setMoney(page, 1500);
  const shop = page.getByTestId('tool-shop');
  await expect(shop.getByTestId('tool-tool.rod.bamboo').getByTestId('tool-equipped')).toBeVisible();
  await expect(shop.getByTestId('tool-tool.rod.carbon').getByTestId('tool-locked')).toContainText(
    "'좌판상' 등급부터",
  );

  await shop.getByTestId('tool-tool.rod.fiberglass').getByTestId('tool-buy').click();
  await expect(page.getByTestId('town-notice')).toContainText('유리섬유 낚싯대');
  await expect(
    shop.getByTestId('tool-tool.rod.fiberglass').getByTestId('tool-equipped'),
  ).toBeVisible();
  const s = await gameState(page);
  expect(s.player.money).toBe(700);
  expect(s.tools.equipped['slot.rod']).toBe('tool.rod.fiberglass');

  // 예전 낚싯대로 되돌려 장착할 수 있다
  await shop.getByTestId('tool-tool.rod.bamboo').getByRole('button', { name: '장착' }).click();
  expect((await gameState(page)).tools.equipped['slot.rod']).toBe('tool.rod.bamboo');

  await page.getByTestId('nav-work').click();
  await expect(page.getByTestId('equipped-rod')).toHaveText('대나무 낚싯대');
});

test('조건을 채우면 승급 심사를 받고, 방파제 끝·카본 낚싯대·예금 한도가 열린다', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  const grade = page.getByTestId('grade-card');
  await expect(grade.getByTestId('grade-now')).toHaveText('뜨내기');
  await expect(grade.getByTestId('promote')).toBeDisabled();
  await expect(grade.getByTestId('promote-blocked')).toBeVisible();
  await expect(page.getByTestId('nav-town-badge')).toHaveCount(0);
  await expect(page.getByTestId('bank-cap')).toHaveText('5,000냥');

  await setMoney(page, 5000);
  await expect(grade.getByTestId('requirements')).toContainText('5,000 / 4,000냥');
  await expect(grade.getByTestId('next-unlocks')).toContainText('방파제 끝');
  await expect(page.getByTestId('nav-town-badge')).toHaveCount(1);
  await grade.getByTestId('promote').click();

  const notice = page.getByTestId('town-notice');
  await expect(notice).toContainText("'좌판상'(으)로 올랐습니다!");
  await expect(notice.getByTestId('unlock-list')).toContainText('새 낚시 자리: 방파제 끝');
  await expect(notice.getByTestId('unlock-list')).toContainText('새 도구: 카본 낚싯대');
  await expect(notice.getByTestId('unlock-list')).toContainText('예금 한도 5,000냥 → 3만냥');
  await expect(grade.getByTestId('grade-now')).toHaveText('좌판상');
  await expect(page.getByTestId('bank-cap')).toHaveText('3만냥');
  await expect(page.getByTestId('nav-town-badge')).toHaveCount(0);
  await expect(page.getByTestId('status-grade')).toContainText('좌판상');
  expect((await gameState(page)).player.money).toBe(4500);

  // 카본 낚싯대를 살 수 있게 된다(돈은 모자람)
  await expect(page.getByTestId('tool-tool.rod.carbon').getByTestId('tool-buy')).toHaveText(
    '돈이 모자랍니다',
  );

  // 일터에서 방파제 끝을 고를 수 있다
  await page.getByTestId('nav-work').click();
  await expect(page.getByRole('radio', { name: /방파제 끝/ })).toBeEnabled();
});

test('가게 주인 심사는 완료한 의뢰 수도 보고, 오르면 대출·밭·가게가 열린다(M3-09)', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  const setup = (done: number) =>
    page.evaluate((n) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = 'grade.g2';
      s.player.money = 50_000;
      s.stats['quests.completed'] = n;
      api.replaceState(s);
    }, done);
  await setup(5);
  const grade = page.getByTestId('grade-card');
  await expect(grade.getByTestId('requirements')).toContainText('완료한 의뢰');
  await expect(grade.getByTestId('requirements')).toContainText('5 / 8');
  await expect(grade.getByTestId('promote')).toBeDisabled();
  await expect(grade.getByTestId('next-unlocks')).toContainText('새 기능: 가게 빌리기');

  await setup(8);
  await grade.getByTestId('promote').click();
  const list = page.getByTestId('town-notice').getByTestId('unlock-list');
  await expect(list).toContainText('새 기능: 대출');
  await expect(list).toContainText('새 기능: 밭 빌리기');
  await expect(grade.getByTestId('grade-now')).toHaveText('가게 주인');
  await expect(page.getByTestId('loan-card')).toBeVisible();
});

test('은행에 돈을 넣고 빼면 예금과 현금이 바뀌고, 한도를 넘게는 넣을 수 없다', async ({ page }) => {
  await page.goto('./?test=1#/town');
  await setMoney(page, 7000);
  const bank = page.getByTestId('bank-card');
  await bank.getByRole('button', { name: '넣을 수 있는 만큼' }).click();
  await expect(bank.getByTestId('bank-amount')).toHaveValue('5000');
  await bank.getByTestId('bank-amount').fill('6000');
  await bank.getByTestId('bank-deposit').click();
  await expect(page.getByTestId('town-notice')).toHaveText('예금 한도를 넘습니다.');

  await bank.getByTestId('bank-amount').fill('3000');
  await bank.getByTestId('bank-deposit').click();
  await expect(page.getByTestId('town-notice')).toContainText('3,000냥을 맡겼습니다');
  await expect(bank.getByTestId('bank-deposit-balance')).toHaveText('3,000냥');

  await bank.getByTestId('bank-amount').fill('1000');
  await bank.getByTestId('bank-withdraw').click();
  await expect(bank.getByTestId('bank-deposit-balance')).toHaveText('2,000냥');
  const s = await gameState(page);
  expect(s.player.money).toBe(5000);
  expect(s.bank.deposit).toBe(2000);

  // 재산 화면의 순자산에 예금이 들어간다
  await page.getByTestId('nav-assets').click();
  await expect(page.getByTestId('net-worth')).toContainText('2,000냥');
  await expect(page.getByTestId('net-worth-total')).toHaveText('7,000냥');
});

test('도구점·소모품·재산 화면에 도구가 어디에 쓰이고 무엇이 좋은지 설명이 보인다(M2-16)', async ({
  page,
}) => {
  await page.goto('./?test=1#/town');
  const shop = page.getByTestId('tool-shop');
  // 등불 칸: 광맥 캐기에 쓰고, 무엇을 하는지
  const lampSlot = shop.getByTestId('tool-slot-slot.lamp');
  await expect(lampSlot.getByTestId('slot-desc')).toContainText('쓰는 곳: ⛏️ 광맥 캐기');
  await expect(lampSlot.getByTestId('slot-desc')).toContainText('숫자 단서');
  const oil = gameData.toolById['tool.lamp.oil']!;
  await expect(shop.getByTestId('tool-tool.lamp.oil').getByTestId('tool-desc')).toHaveText(
    oil.desc,
  );
  // 모든 도구 카드에 설명이 있다
  for (const tool of gameData.tools.filter((x) => !x.deprecated)) {
    await expect(shop.getByTestId(`tool-${tool.id}`).getByTestId('tool-desc')).toHaveText(
      tool.desc,
    );
  }
  // 소모품: 설명과 쓰는 곳
  const worm = page.getByTestId('supply-supply.worm');
  await expect(worm.getByTestId('supply-desc')).toContainText('고등어');
  await expect(worm).toContainText('쓰는 곳: ');
  // 재산: 가진 도구의 설명
  await page.getByTestId('nav-assets').click();
  await expect(page.getByTestId('owned-tool.rod.bamboo')).toContainText(
    gameData.toolById['tool.rod.bamboo']!.desc,
  );
});
