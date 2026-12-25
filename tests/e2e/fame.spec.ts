import { expect, test, type Page } from '@playwright/test';
import { gameState, setup, visit, waitForMinigame, openGame } from './helpers';

// 분야 명성·비법 행위 1단·이름 보고 온 의뢰·귀한 손님(M8-07d). 규칙은 단위 테스트가 보고 여기서는 화면을 본다

interface Known {
  seed?: string;
  fame?: Record<string, number>;
}

/** 맑은 9일째 아침, 상회 주인. 분야마다 명성을 정한다 */
async function morning(page: Page, known: Known = {}) {
  await openGame(page);
  await setup(page, { gradeId: 'grade.g4', money: 90_000, day: 9, hour: 8, earned: 90_000 });
  await page.evaluate((k) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.meta.seed = k.seed ?? 'shot';
    s.happening.id = null;
    s.player.reputation = 30;
    Object.assign(s.fame.points, k.fame);
    s.inventory = [
      { itemId: 'fish.goby', qty: 9, age: 0, quality: 0 },
      { itemId: 'fish.gold_rockfish', qty: 2, age: 0, quality: 0 },
    ];
    api.replaceState(s);
  }, known);
}

test('집 명패: 이름이 난 분야는 칭호가 걸리고, 비법과 다음 이름이 보인다', async ({ page }) => {
  await morning(page, { fame: { 'fame.miner': 30 } });
  await visit(page, 'place.home');
  await page.getByRole('tab', { name: /명패/ }).click();
  await expect(page.getByTestId('plate-fame.miner')).toContainText('이름난 광부');
  await expect(page.getByTestId('plate-trick-1')).toContainText('돌 소리 듣기');
  await expect(page.getByTestId('plate-next')).toContainText('광부 명인까지 25');
  await page.getByTestId('plate-fame.cook').click();
  await expect(page.getByTestId('plate-trick-1')).toContainText('소문난 요리사가 되면 배워요');
});

test('명성이 차면 이름이 나고, 그 자리에서 비법을 배운다', async ({ page }) => {
  await morning(page, { fame: { 'fame.fisher': 7 } });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.quests.active = [
      {
        id: 1,
        templateId: 'quest.goby',
        clientId: 'client.inn',
        itemId: 'fish.goby',
        qty: 2,
        reward: 50,
        acceptedDay: 9,
        dueDay: 12,
        minTier: 0,
      },
    ];
    api.replaceState(s);
  });
  await visit(page, 'place.board');
  await page.getByTestId('quest-deliver').click();
  await expect(page.getByText(/이제 소문난 어부예요! 비법을 배웠어요: 밑밥 뿌리기/)).toBeVisible();
  expect((await gameState(page)).fame.points['fame.fisher']).toBe(8);
});

test('이름을 보고 온 의뢰는 게시판에 따로 표시된다', async ({ page }) => {
  await morning(page, { fame: { 'fame.miner': 120, 'fame.cook': 120 } });
  await visit(page, 'place.board');
  // 전설의 이름이어도 날마다 오지는 않는다. 붙은 날을 찾는다
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    for (let i = 0; i < 40; i++) {
      if (document.querySelector('[data-testid=offer-named]')) return;
      const s = structuredClone(api.getState());
      s.meta.seed = `board${i}`;
      api.replaceState(s);
    }
  });
  await expect(page.getByTestId('offer-named').first()).toContainText('이름을 보고 왔어요');
});

test('부뚜막의 바꿔 넣기: 재료 하나를 다른 종류로 쳐서 끓인다', async ({ page }) => {
  await morning(page, { fame: { 'fame.cook': 8 } });
  await visit(page, 'place.kitchen');
  for (let i = 0; i < 3; i++) await page.getByTestId('ingredient-fish.goby').click();
  await page.getByTestId('swap-2').click();
  await page.getByTestId('swap-as-veg').click();
  await expect(page.getByTestId('swap-2')).toContainText('→');
  await page.getByTestId('cook-start').click();
  await expect(page.getByTestId('play')).toBeVisible();
});

test('밭의 씨 받기: 잘 자란 칸을 씨로 남기면 다음 씨앗에 단계가 붙는다', async ({ page }) => {
  await morning(page, { fame: { 'fame.farmer': 8 } });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    const care = [1, 1, 1, 1, 1, 1, 1, 1];
    s.farm.plantings = [{ id: 1, cropId: 'crop.radish', sownDay: 6, care, find: null, strain: 0 }];
    s.farm.nextId = 2;
    api.replaceState(s);
  });
  await visit(page, 'place.farm');
  await page.getByTestId('farm-seed').click();
  await expect(page.getByTestId('say')).toContainText('1단계 씨');
  await page.getByRole('tab', { name: /씨앗/ }).click();
  await page.getByTestId('crop-crop.radish').click();
  await expect(page.getByTestId('farm-strain')).toContainText('+8%');
});

test('낚시의 밑밥 단추로 그림자를 모은다', async ({ page }) => {
  await morning(page, { fame: { 'fame.fisher': 8 } });
  await visit(page, 'place.dock');
  await page.getByTestId('fishing-start').click();
  await waitForMinigame(page, 'job.fishing');
  const view = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect() as Record<string, unknown>);
  expect(await view()).toMatchObject({ phase: 'ready', chumReady: true });
  // 단추 자리(논리 좌표 270, 582)를 실제로 누른다
  const box = (await page.locator('canvas').last().boundingBox())!;
  const k = box.height / 640;
  const x = box.x + (box.width - 360 * k) / 2 + 270 * k;
  await page.mouse.click(x, box.y + 582 * k);
  await expect.poll(async () => (await view()).baitLeft).toBe(4);
  await expect.poll(async () => (await view()).phase).toBe('ready');
  expect(((await view()).shadows as number[]).length).toBeGreaterThanOrEqual(3);
});

test('귀한 것 모으는 이가 온다는 소문은 좌판을 펼 때 들린다', async ({ page }) => {
  await morning(page, { seed: 'z0' });
  await visit(page, 'place.stall');
  await expect(page.getByTestId('haggle-collector')).toContainText('귀한 물건을 진열');
});
