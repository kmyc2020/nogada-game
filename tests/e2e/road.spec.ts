/** M8-08b: 숲길로 옆 마을까지 — 갯벌에서 바위굴을 지나 섬에 걸어서 닿는다 */
import { expect, test } from '@playwright/test';
import type { Action } from '../../src/core/actions';
import { readyToExplore } from './exploreDriver';
import { calm, walkNear } from './fieldDriver';
import { backToVillage, gameState, setup, visit, waitForMinigame } from './helpers';

test('바위굴 이무기를 쫓아내면 물길이 열려 섬까지 걸어서 간다', async ({ page }) => {
  test.setTimeout(60_000); // 갱도 끝까지 실제로 걷는 데만 20초가 넘는다
  await readyToExplore(page, { items: [['supply.herbtea', 4]] });
  await visit(page, 'place.hall');
  await setup(page, { gradeId: 'grade.g4' });
  await expect(page.getByTestId('requirements')).toContainText("'안개 두꺼비' 쫓아내기");
  await expect(page.getByTestId('next-unlocks')).toContainText('물길 바위굴');

  // 갯벌은 일찍 열리지만 굴 안쪽과 섬은 가려져 있다
  await visit(page, 'place.grotto');
  await expect(page.getByTestId('field-go')).toBeEnabled();
  await setup(page, { gradeId: 'grade.g5' });
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, 'field.walk');
  const act = (...actions: Action[]) =>
    page.evaluate((list) => {
      const api = window.__nogadaTest!;
      for (const a of list) api.dispatch(a);
      api.flush();
    }, actions);
  await act({ type: 'field/go', to: 'field.pools' });
  const { hp } = (await gameState(page)).fields.out!;
  await act(
    {
      type: 'field/door',
      door: 'door.imugi',
      result: { outcome: 'won', hp: hp - 10, ate: 1, bombs: 0 },
    },
    { type: 'field/go', to: 'field.gallery' },
  );
  await calm(page);
  expect((await gameState(page)).fields.out?.at).toBe('field.gallery');
  // 마지막 한 칸은 걸어서: 동쪽 물길로 나가면 섬이다
  await walkNear(page, { x: 1040, y: 330 }, 60);
  await page.keyboard.down('ArrowRight');
  await expect(page.getByTestId('round-items')).toContainText('이무기 비늘');
  await page.keyboard.up('ArrowRight');
  // 이무기 문에서 아기 물범이 따라오는 날에는 그 알림이 먼저 나온다
  await expect(
    page.getByTestId('round-cheer').filter({ hasText: '섬으로 가는 물길' }),
  ).toBeVisible();
  await page.getByTestId('round-close').click();
  // 섬의 바위굴 앞에 서 있고, 그 문에서 길 전체가 보인다
  expect((await gameState(page)).player.regionId).toBe('region.meonmul');
  await expect(page.getByTestId('enter')).toHaveAttribute('aria-label', /바위굴/);
  await visit(page, 'place.isl_cave');
  await expect(page.locator('[data-road]')).toHaveCount(5);
  await expect(page.getByTestId('door-door.imugi')).toBeVisible();
  // 마을을 옮긴 뒤에도 문 쪽으로 걸으면 창 없이 나선다
  await backToVillage(page);
  // 창이 닫히고 마을이 다시 움직인 뒤라야 글쇠를 받는다
  await expect(async () => {
    await page.keyboard.up('ArrowDown');
    await page.keyboard.down('ArrowDown');
    await expect
      .poll(async () => (await gameState(page)).fields.out?.at, { timeout: 900 })
      .toBe('field.gallery');
  }).toPass({ timeout: 8_000 });
  await page.keyboard.up('ArrowDown');
});

test('짐을 지고 걸으면 길에서 일을 만나고, 풀고 나면 솔재에 짐이 닿는다(M8-08b ②)', async ({
  page,
}) => {
  await readyToExplore(page, {
    items: [
      ['fish.mackerel', 12],
      ['wood.pine', 4],
    ],
  });
  await visit(page, 'place.road');
  await setup(page, { gradeId: 'grade.g4' });
  await page.getByTestId('cargo-fish.mackerel').click();
  await page.getByTestId('cargo-wood.pine').click();
  await expect(page.getByTestId('trip-walk')).toContainText('4시간');
  await page.getByTestId('trip-walk').click();
  await waitForMinigame(page, 'field.walk');
  expect((await gameState(page)).fields.out!.load).toHaveLength(2);

  // 끊어진 다리를 눈앞에 놓는다
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.fields.days['field.bamboo']!.road = { id: 'bridge' };
    api.replaceState(s);
    api.flush();
  });
  await calm(page);
  await walkNear(page, { x: 517, y: 857 }, 84);
  await expect(page.getByTestId('field-road-event')).toBeVisible();
  // 나중에 하겠다고 닫아도 사용 단추로 다시 열린다
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-road-event')).toBeHidden();
  // 창이 닫히고 숲이 다시 움직인 뒤라야 글쇠를 받는다
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('field-road-event')).toBeVisible({ timeout: 400 });
  }).toPass({ timeout: 8_000 });
  // 누르고 있던 공격 글쇠를 떼도 저절로 골라지지 않는다
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await expect(page.getByTestId('field-road-event')).toBeVisible();
  await page.getByTestId('road-fix').click();
  await expect(page.getByTestId('field-toast')).toContainText('다리를 고쳤습니다');
  const { fields } = await gameState(page);
  expect(fields.bridges).toEqual(['field.bamboo']);
  expect(fields.out!.load.map((l) => l.itemId)).toEqual(['fish.mackerel']);

  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    for (const to of ['field.flatrock', 'field.mossbog', 'region.soljae']) {
      const s = structuredClone(api.getState());
      for (const d of Object.values(s.fields.days)) delete d.road;
      api.replaceState(s);
      api.dispatch({ type: 'field/go', to });
    }
  });
  const end = await gameState(page);
  expect(end.player.regionId).toBe('region.soljae');
  expect(end.inventory).toMatchObject([{ itemId: 'fish.mackerel', qty: 12 }]);
});
