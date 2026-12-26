import { expect, test, type Page } from '@playwright/test';
import {
  backToVillage,
  closeReport,
  fishWithInjectedResult,
  gameState,
  goToBed,
  openPanel,
  setup,
  visit,
  openGame,
} from './helpers';

test('하루: 낚시 → 할 일 안내로 장터 → 집에서 잠자기 확인 → 정산 리포트 → 다음 날', async ({
  page,
}) => {
  await visit(page, 'place.home');
  await expect(page.getByTestId('today-hours')).toHaveText('12 / 12시간');
  await expect(page.getByTestId('last-report')).toHaveCount(0);

  await fishWithInjectedResult(page, 3);
  await backToVillage(page);
  await expect(page.getByTestId('status-clock')).toContainText('11시간 남음');

  // 할 일 안내가 장터로 데려간다
  const todo = page.getByTestId('todo');
  await expect(todo).toHaveAttribute('data-kind', /sell|spoil/);
  await todo.click();
  await expect(page.getByTestId('place-market')).toBeVisible({ timeout: 15_000 });
  await page.locator('[data-testid^="lot-"]:enabled').first().click();
  await page.getByTestId('sell-confirm').click();
  await expect.poll(async () => (await gameState(page)).today.earned).toBeGreaterThan(0);
  const earned = (await gameState(page)).today.earned;

  await visit(page, 'place.home');
  await expect(page.getByTestId('today-earned')).toContainText(earned.toLocaleString('ko-KR'));

  // 남은 시간이 있으면 한 번 더 묻는다: 더 일하기 → 그대로
  await page.getByTestId('sleep').click();
  await expect(page.getByTestId('sleep-confirm')).toContainText('아직 11시간 남았습니다');
  await page.getByRole('button', { name: '더 일하기' }).click();
  await expect(page.getByTestId('sleep-confirm')).toHaveCount(0);
  expect((await gameState(page)).clock.day).toBe(1);

  await goToBed(page);
  const report = page.getByTestId('day-report');
  await expect(report).toContainText('1일차 정산');
  const s = await gameState(page);
  expect(s.clock.day).toBe(2);
  expect(s.lastReport!.earned).toBe(earned);
  await expect(report.getByTestId('report-earned')).toContainText(earned.toLocaleString('ko-KR'));
  await expect(report.getByTestId('report-next')).toContainText('2일차');
  await expect(page.getByTestId('report-close')).toBeFocused();
  await closeReport(page);

  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  await visit(page, 'place.home');
  await expect(page.getByTestId('today-hours')).toHaveText('12 / 12시간');
  await expect(page.getByTestId('today-earned')).toHaveText('0냥');

  // 어제 정산 다시 보기, Esc로 닫기(뒤의 집 창은 그대로)
  await page.getByTestId('last-report').click();
  await expect(report).toContainText('1일차 정산');
  await page.keyboard.press('Escape');
  await expect(report).toHaveCount(0);
  await expect(page.getByTestId('place-home')).toBeVisible();
});

/** 새 게임의 첫 5분(M9-72)이 떠서 움직이는지 */
const inStory = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => window.__nogadaTest?.minigame.inspect() ?? null), {
      timeout: 15_000,
    })
    .not.toBeNull();

test('새 게임은 첫 5분부터 하고, 마치면 강아지와 주막 앞에 선다. 도중에 닫으면 다시, 마치면 안 나온다', async ({
  page,
}) => {
  await page.goto('./?test=1&intro=1');
  await inStory(page);
  // 마치기 전에 닫았다 열면 처음부터 다시
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await inStory(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ ms: 60_000, name: '두부' }));
  await expect(page.getByTestId('intro-skip')).toHaveCount(0);
  await expect(page.getByTestId('enter')).toHaveAttribute('aria-label', /주막/);
  const state = await page.evaluate(() => window.__nogadaTest!.getState());
  expect(state.pets.owned).toMatchObject([{ kind: 'pet.puppy', name: '두부' }]);
  expect(state.pets.with).toHaveLength(1);
  // 달래가 시킨 고기부터 낚으러 간다
  await expect(page.getByTestId('todo')).toHaveAttribute('data-kind', 'first-favor');

  await page.reload();
  await expect(page.getByTestId('world')).toBeVisible();
  await expect(page.getByTestId('todo')).toBeVisible();
  await expect(page.getByTestId('intro-skip')).toHaveCount(0);

  // 설정에서는 놀이 방법 전체를 볼 수 있다
  await openPanel(page, 'menu');
  await page.getByTestId('intro-again').click();
  await expect(page.getByTestId('intro-step')).toHaveText('1 / 4');
  await page.getByTestId('intro-skip').click();
  await expect(page.getByTestId('intro')).toHaveCount(0);
});

test('첫 5분은 물어보고 건너뛴다. 강아지는 그대로 오고, 저장 불러오기로도 갈 수 있다', async ({
  page,
}) => {
  await page.goto('./?test=1&intro=1');
  await inStory(page);
  await page.getByTestId('intro-skip').click();
  await page.getByTestId('first-stay').click();
  await expect(page.getByTestId('first-skip')).toHaveCount(0);
  await inStory(page);
  await page.getByTestId('intro-skip').click();
  await page.getByTestId('intro-load').click();
  await expect(page.getByTestId('panel-menu')).toBeVisible();
  await expect(page.getByTestId('import-code')).toBeVisible();
  const pets = await page.evaluate(() => window.__nogadaTest!.getState().pets.owned);
  expect(pets).toMatchObject([{ kind: 'pet.puppy' }]);
});

test('저장을 못 쓰는 브라우저에서 새 게임을 눌러도 첫 5분부터 한다', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('막힘');
    };
  });
  await openGame(page);
  await fishWithInjectedResult(page, 3);
  await backToVillage(page);
  await openPanel(page, 'menu');
  await page.getByRole('button', { name: '새 게임', exact: false }).first().click();
  await page.locator('.confirm-box .button--danger').click();
  await inStory(page);
  await page.getByTestId('intro-skip').click();
  await page.getByTestId('first-go').click();
  await expect(page.getByTestId('todo')).toHaveAttribute('data-kind', 'first-favor');
});

test('처음 온 사람은 할 일만 따라가도 첫날을 마친다(M7-02)', async ({ page }) => {
  const todo = page.getByTestId('todo');
  const kind = (k: string) => expect(todo).toHaveAttribute('data-kind', k);
  await openGame(page);
  await kind('first-job');
  // 세 마리가 모두 같은 물고기인 날(열에 하나쯤)에는 첫 판에 레벨이 안 오르므로 씨앗을 정해 둔다
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.meta.seed = 'first-day';
    api.replaceState(s);
  });
  await fishWithInjectedResult(page, 3);
  await backToVillage(page);
  await page.evaluate(() => window.__nogadaTest!.world.warp('place.home'));
  await kind('sell');
  // 할 일을 누르면 걸어가서 들어간다. 처음 간 곳은 한 줄로 알려 주고, 두 번째부터는 나오지 않는다
  await todo.click();
  await expect(page.getByTestId('place-market')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('first-tip')).toBeVisible();
  await setup(page, { inventory: [] });
  await page.getByTestId('place-close').click();
  // 첫 판으로 레벨이 올랐다: 집 거울에서 한 점 찍고 나온다(M8-07b)
  await kind('points');
  await todo.click();
  await expect(page.getByTestId('place-home')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('tab', { name: /거울/ }).click();
  await page.getByTestId('spend-1').click();
  await expect(page.getByTestId('points-left')).toContainText('남은 점수 없음');
  await page.getByTestId('place-close').click();
  await kind('second-job');
  await page.goto('./?test=1#/at/place.market');
  await expect(page.getByTestId('place-market')).toBeVisible();
  await expect(page.getByTestId('first-tip')).toHaveCount(0);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.hour = 20;
    api.replaceState(s);
  });
  await backToVillage(page);
  await kind('day-over');
});
