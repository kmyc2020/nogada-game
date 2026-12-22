import { expect, test, type Page } from '@playwright/test';
import { backToVillage, openPanel, setup } from './helpers';

// 2D 마을(MV): 걷기 → 문 앞 → 들어가기, 지도, 할 일 안내, 걷는 데 시간이 들지 않음

const pos = (page: Page) =>
  page.evaluate(() => {
    const p = window.__nogadaTest!.world.position();
    if (!p) throw new Error('마을이 없습니다');
    return p;
  });

async function openVillage(page: Page) {
  await page.goto('./?test=1');
  await expect(page.getByTestId('world')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.world.position() !== null))
    .toBe(true);
}

test('방향키로 걸으면 캐릭터가 움직이고, 벽은 지나가지 못한다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '키보드는 desktop');
  await openVillage(page);
  const start = await pos(page);
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await pos(page)).x).toBeLessThan(start.x - 40);
  await page.keyboard.up('ArrowLeft');
  await expect.poll(async () => (await pos(page)).moving).toBe(false);
  await page.evaluate(() => window.__nogadaTest!.world.warp('place.home'));
  const door = await pos(page);
  // 집 벽으로 계속 걸어도 지붕 위로 올라가지 않는다
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  expect((await pos(page)).y).toBeGreaterThan(door.y - 30);
});

test('문 앞에서 Enter(또는 Space)를 누르면 들어가고 Esc로 나온다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '키보드는 desktop');
  await openVillage(page);
  await page.evaluate(() => window.__nogadaTest!.world.warp('place.home'));
  await expect(page.getByTestId('enter')).toContainText('우리 집');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('place-home')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('place-home')).toHaveCount(0);
  await expect(page.getByTestId('enter')).toBeVisible();
});

test('땅을 누르면 그리로 걸어간다', async ({ page }, info) => {
  await openVillage(page);
  const start = await pos(page);
  const vp = page.viewportSize()!;
  // 캐릭터(집 앞) 왼쪽 길을 누른다
  const world = page.getByTestId('world');
  const at = { x: vp.width / 2 - 100, y: vp.height / 2 };
  if (info.project.name === 'desktop') await world.click({ position: at });
  else await world.tap({ position: at });
  await expect
    .poll(async () => {
      const p = await pos(page);
      return Math.hypot(p.x - start.x, p.y - start.y);
    })
    .toBeGreaterThan(30);
});

test('할 일 안내를 누르면 나루터까지 저절로 걸어가 창이 열린다. 걷는 데 시간은 들지 않는다', async ({
  page,
}) => {
  await openVillage(page);
  await expect(page.getByTestId('todo')).toContainText('나루터');
  await page.getByTestId('todo').click();
  await expect.poll(async () => (await pos(page)).moving).toBe(true);
  await expect(page.getByTestId('place-fishing')).toBeVisible({ timeout: 15_000 });
  expect((await pos(page)).near).toBe('place.dock');
  await expect(page.getByTestId('status-clock')).toContainText('8시');
});

test('지도에서 누르면 바로 그 앞으로 가서 창이 열린다', async ({ page }) => {
  await openVillage(page);
  await page.getByTestId('open-map').click();
  await page.getByTestId('go-place.bank').click();
  await expect(page.getByTestId('place-bank')).toBeVisible();
  expect((await pos(page)).near).toBe('place.bank');
  await page.getByTestId('place-close').click();
  await expect(page.getByTestId('enter')).toContainText('은행');
});

test('아직 못 가는 곳은 창에 여는 조건이 나오고, 지도에도 잠김이 보인다', async ({ page }) => {
  await openVillage(page);
  await openPanel(page, 'map');
  await expect(page.getByTestId('go-place.workshop')).toHaveAttribute('data-locked', /등급/);
  await page.getByTestId('go-place.workshop').click();
  await expect(page.getByTestId('place-locked')).toContainText('등급');
});

test('솔재로 떠나면 솔재 마을에 서 있고, 그곳 지도가 나온다', async ({ page }) => {
  await openVillage(page);
  await setup(page, { gradeId: 'grade.g4', money: 5000 });
  await openPanel(page, 'map');
  await page.getByTestId('go-place.road').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.soljae');
  await expect.poll(async () => (await pos(page)).near).toBe('place.sol_road');
  await openPanel(page, 'map');
  await expect(page.getByTestId('go-place.sol_pit')).toBeVisible();
  await expect(page.getByTestId('go-place.dock')).toHaveCount(0);
  await backToVillage(page);
  await expect(page.getByTestId('toast').or(page.getByTestId('enter')).first()).toBeVisible();
});
