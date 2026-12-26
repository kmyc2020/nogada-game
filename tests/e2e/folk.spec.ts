/** M9-91: 저녁에 담 위에서 부르는 소리를 따라가 곶감 서리를 하고, 가져온 것과 집 곁의 싹이 남는다 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

const { wall } = JSON.parse(readFileSync('src/data/folk.json', 'utf8')) as {
  wall: { fromDay: number; hour: number; item: string };
};

test('미루면 이튿날 다시 부르고, 다녀오면 곶감과 감나무가 남는다', async ({ page }) => {
  await openGame(page);
  const evening = (day: number) =>
    page.evaluate(
      ([d, h]) => {
        const api = window.__nogadaTest!;
        const s = structuredClone(api.getState());
        s.clock.day = d!;
        s.clock.hour = h!;
        s.happening.id = null;
        api.replaceState(s);
      },
      [day, wall.hour],
    );
  await evening(wall.fromDay);
  const todo = page.getByTestId('todo');
  await expect(todo).toContainText('누가 부르는 소리');
  await todo.click();
  await page.getByTestId('folk-later').click({ timeout: 15_000 });
  await expect(todo).not.toContainText('누가 부르는 소리');

  // 이튿날은 집 창에서도 들린다
  await evening(wall.fromDay + 1);
  await visit(page, 'place.home');
  await page.getByTestId('folk-out').click();
  await page.getByTestId('folk-go').click({ timeout: 15_000 });
  await waitForMinigame(page, 'wall');
  // 도중에 그만두면 없던 일이다
  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(todo).toContainText('누가 부르는 소리');
  expect((await gameState(page)).folk.tree).toBeNull();

  await page.getByTestId('act-use').click();
  await page.getByTestId('folk-go').click();
  await waitForMinigame(page, 'wall');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 1000, got: 6, left: 5, most: 20, done: true }),
  );
  await expect(page.getByTestId('folk-result')).toContainText('곶감 5줄');
  await page.getByTestId('folk-close').click();
  const s = await gameState(page);
  expect(s.folk.tree).toBe(wall.fromDay + 1);
  expect(s.inventory.find((l) => l.itemId === wall.item)?.qty).toBe(5);
  await expect(todo).not.toContainText('누가 부르는 소리');
});
