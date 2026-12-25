import { expect, test } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState, setup, visit } from './helpers';

test('주막의 저녁상: 손님 말이 미리 보이고, 손으로 음식을 골라 내면 값을 받는다(M9-30b)', async ({
  page,
}) => {
  await visit(page, 'place.inn');
  await setup(page, {
    hour: data.tavern.fromHour,
    inventory: data.cooking.dishes.map((d) => ({ itemId: d.item, qty: 1, age: 0, quality: 1 })),
  });
  await page.getByTestId('tab-tavern').click();
  await expect(page.getByTestId('tavern-today')).toContainText('“');
  const { money } = (await gameState(page)).player;
  await page.getByTestId('tavern-go').click();
  type Seen = { buttons: { id: string; x: number; y: number; w: number; h: number }[] };
  const press = async (id: string) => {
    const find = () =>
      page.evaluate(
        (want) =>
          (window.__nogadaTest!.minigame.inspect() as Seen | null)?.buttons.find(
            (b) => b.id === want,
          ),
        id,
      );
    await expect.poll(find).toBeTruthy();
    const b = (await find())!;
    const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
    const k = box.width / 360;
    await page.mouse.click(box.x + (b.x + b.w / 2) * k, box.y + (b.y + b.h / 2) * k);
  };
  const board = () => page.evaluate(() => window.__nogadaTest!.minigame.inspect());
  /** 누르고, 그 누름이 먹힌 것을 본 뒤에 다음으로 간다 */
  const steps: [string, Record<string, unknown>][] = [
    ['seat-0', { at: 0 }],
    ['ask', { asks: data.tavern.asks - 1 }],
    ['food-2', { food: 2 }],
    ['serve', { food: null }],
    ['page', { page: 1 }],
    ['end', { sure: true }],
    ['end', { phase: 'over' }],
  ];
  for (const [id, after] of steps) {
    await press(id);
    await expect.poll(board).toMatchObject(after);
  }
  // 끝난 화면을 눌러 닫는다
  await expect(async () => {
    await page.getByTestId('minigame-stage').locator('canvas').click({ timeout: 500 });
    await expect(page.getByTestId('tavern-end')).toBeVisible({ timeout: 300 });
  }).toPass();
  await page.getByTestId('tavern-close').click();
  const s = await gameState(page);
  expect(s.tavern).toMatchObject({ at: 0, done: s.clock.day });
  expect(s.inventory.filter((l) => l.itemId.startsWith('meal.')).length).toBe(
    data.cooking.dishes.length - 1,
  );
  expect(s.player.money).toBeGreaterThanOrEqual(money);
  await expect(page.getByTestId('tavern-book')).toBeVisible();
});
