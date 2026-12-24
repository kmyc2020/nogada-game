import { expect, test } from '@playwright/test';
import { e2eData as gameData } from './gameData';
import { backToVillage, gameState, openPanel, setup, visit } from './helpers';

// 도구점·장터 조합·은행

test('낚싯대를 사서 장착하면 돈이 빠지고 나루터에 새 낚싯대가 보인다', async ({ page }) => {
  await visit(page, 'place.tools');
  await setup(page, { money: 1500 });
  await expect(page.getByTestId('tool-tool.rod.carbon')).toHaveAttribute(
    'data-locked',
    /'좌판상' 등급부터/,
  );
  await page.getByTestId('tool-tool.rod.fiberglass').click();
  await page.getByTestId('tool-buy').click();
  await expect(page.getByTestId('say')).toContainText('유리섬유 낚싯대');
  await expect(page.getByTestId('tool-equipped')).toBeVisible();
  const s = await gameState(page);
  expect(s.player.money).toBe(700);
  expect(s.tools.equipped['slot.rod']).toBe('tool.rod.fiberglass');

  // 예전 낚싯대로 되돌려 장착할 수 있다
  await page.getByTestId('tool-tool.rod.bamboo').click();
  await page.getByTestId('tool-equip').click();
  expect((await gameState(page)).tools.equipped['slot.rod']).toBe('tool.rod.bamboo');

  await visit(page, 'place.dock');
  await expect(page.getByTestId('equipped-rod')).toContainText('대나무 낚싯대');
});

test('조건을 채우면 승급 심사를 받고, 방파제 끝·카본 낚싯대·예금 한도가 열린다', async ({
  page,
}) => {
  await visit(page, 'place.hall');
  await expect(page.getByTestId('grade-now')).toContainText('뜨내기');
  await expect(page.getByTestId('promote')).toBeDisabled();
  await expect(page.getByTestId('promote-blocked')).toBeVisible();

  await setup(page, { money: 5000 });
  await expect(page.getByTestId('requirements')).toContainText('5,000');
  await expect(page.getByTestId('requirements')).toContainText('4,000');
  await expect(page.getByTestId('next-unlocks')).toContainText('방파제 끝');
  // 마을에서도 심사받으라고 알려 준다
  await visit(page, 'place.home');
  await backToVillage(page);
  await expect(page.getByTestId('todo')).toHaveAttribute('data-kind', 'promote');
  await visit(page, 'place.hall');
  await page.getByTestId('promote').click();

  await expect(page.getByTestId('say')).toContainText("'좌판상'(으)로 올랐습니다!");
  const list = page.getByTestId('unlock-list');
  await expect(list).toContainText('새 낚시 자리: 방파제 끝');
  await expect(list).toContainText('새 도구: 카본 낚싯대');
  await expect(list).toContainText('예금 한도 5,000냥 → 3만냥');
  await expect(page.getByTestId('grade-now')).toContainText('좌판상');
  await expect(page.getByTestId('status-grade')).toContainText('좌판상');
  expect((await gameState(page)).player.money).toBe(4500);

  await visit(page, 'place.bank');
  await expect(page.getByTestId('bank-cap')).toHaveText('3만냥');
  // 카본 낚싯대를 살 수 있게 된다(돈은 모자람)
  await visit(page, 'place.tools');
  await page.getByTestId('tool-tool.rod.carbon').click();
  await expect(page.getByTestId('tool-buy')).toBeDisabled();
  // 방파제 끝에 갈 수 있다
  await visit(page, 'place.breakwater');
  await expect(page.getByTestId('fishing-start')).toBeEnabled();
});

test('가게 주인 심사는 완료한 의뢰 수도 보고, 오르면 대출·가게가 열린다(M3-09)', async ({
  page,
}) => {
  await visit(page, 'place.hall');
  await setup(page, { gradeId: 'grade.g2', money: 50_000, questsDone: 5 });
  await expect(page.getByTestId('requirements')).toContainText('완료한 의뢰');
  await expect(page.getByTestId('requirements')).toContainText('5 / 8');
  await expect(page.getByTestId('promote')).toBeDisabled();
  await expect(page.getByTestId('next-unlocks')).toContainText('새 기능: 가게 빌리기');

  await setup(page, { questsDone: 8 });
  await page.getByTestId('promote').click();
  const list = page.getByTestId('unlock-list');
  await expect(list).toContainText('새 기능: 대출');
  await expect(list).toContainText('새 기능: 가게 빌리기');
  await expect(page.getByTestId('grade-now')).toContainText('가게 주인');
});

test('은행에 돈을 넣고 빼면 예금과 현금이 바뀌고, 한도를 넘게는 넣을 수 없다', async ({ page }) => {
  await visit(page, 'place.bank');
  await setup(page, { money: 7000 });
  const amount = page.getByTestId('bank-amount');
  await page.getByTestId('fill-in').click();
  await expect(amount).toHaveValue('5000');
  await amount.fill('6000');
  await expect(page.getByTestId('bank-deposit')).toBeDisabled();

  await amount.fill('3000');
  await page.getByTestId('bank-deposit').click();
  await expect(page.getByTestId('say')).toContainText('3,000냥을 맡겼습니다');
  await expect(page.getByTestId('bank-deposit-balance')).toHaveText('3,000냥');

  await amount.fill('1000');
  await page.getByTestId('bank-withdraw').click();
  await expect(page.getByTestId('bank-deposit-balance')).toHaveText('2,000냥');
  const s = await gameState(page);
  expect(s.player.money).toBe(5000);
  expect(s.bank.deposit).toBe(2000);

  // 장부의 순자산에 예금이 들어간다
  await openPanel(page, 'book');
  await expect(page.getByTestId('net-worth')).toContainText('2,000냥');
  await expect(page.getByTestId('net-worth-total')).toHaveText('7,000냥');
});

test('도구점에서 도구·소모품을 고르면 어디에 쓰고 무엇이 좋은지 나온다(M2-16)', async ({
  page,
}) => {
  await visit(page, 'place.tools');
  await expect(page.getByTestId('tool-slot-slot.lamp')).toContainText('광맥 캐기');
  // 무기·갑옷·방패는 도구점이 아니라 대장간에 있다. 나머지는 누르면 설명이 나온다
  const isGear = (slotId: string) => !!gameData.slotById[slotId]?.gear || slotId === 'slot.shield';
  await expect(page.getByTestId('tool-slot-slot.shield')).toHaveCount(0);
  await expect(page.getByTestId('tool-slot-slot.weapon')).toHaveCount(0);
  for (const tool of gameData.tools.filter((x) => !x.deprecated && !isGear(x.slot))) {
    await page.getByTestId(`tool-${tool.id}`).click();
    await expect(page.getByTestId('tool-desc')).toHaveText(tool.desc);
  }
  await page.getByTestId('tab-supplies').click();
  await page.getByTestId('supply-supply.worm').click();
  await expect(page.getByTestId('supply-desc')).toContainText('고등어');
  // 대장간(솔재는 섬에서만 만드는 마지막 단계를 빼고 다 판다)
  const soljae = gameData.gear.smiths.find((x) => x.region === 'region.soljae')!;
  await backToVillage(page);
  await page.evaluate(() => {
    const s = structuredClone(window.__nogadaTest!.getState());
    s.player.regionId = 'region.soljae';
    window.__nogadaTest!.replaceState(s);
  });
  await visit(page, 'place.sol_smith');
  for (const slotId of ['slot.weapon', 'slot.armor']) {
    await page.getByTestId(`tab-${slotId}`).click();
    for (const tool of gameData.tools.filter((x) => !x.deprecated && x.slot === slotId)) {
      if (tool.tier > soljae.maxTier) {
        await expect(page.getByTestId(`gear-${tool.id}`)).toHaveCount(0);
        continue;
      }
      await page.getByTestId(`gear-${tool.id}`).click();
      await expect(page.getByTestId('gear-panel')).toContainText(tool.desc);
    }
  }
  await page.getByTestId('tab-slot.shield').click();
  for (const tool of gameData.tools.filter((x) => x.slot === 'slot.shield')) {
    await page.getByTestId(`tool-${tool.id}`).click();
    await expect(page.getByTestId('tool-desc')).toHaveText(tool.desc);
  }
  // 가방: 가진 도구
  await openPanel(page, 'bag');
  await expect(page.getByTestId('owned-tool.rod.bamboo')).toContainText('대나무 낚싯대');
});
