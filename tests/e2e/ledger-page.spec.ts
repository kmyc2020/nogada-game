/** M9-111: 넉살이 부르면 좌판을 들고 튀고, 이틀 뒤 저녁에 그날을 우기고, 장터에서 다시 우긴다 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

const { stall } = JSON.parse(readFileSync('src/data/folk.json', 'utf8')) as {
  stall: { id: string; fromDay: number; rest: number; hour: number; pay: number };
};

test('넉살의 그날을 겪고, 장부에 적고, 다시 우긴다', async ({ page }) => {
  await openGame(page);
  const go = (day: number, hour: number) =>
    page.evaluate(
      ([d, h]) => {
        const api = window.__nogadaTest!;
        const s = structuredClone(api.getState());
        s.clock.day = d!;
        s.clock.hour = h!;
        s.happening.id = null;
        s.folk.who['folk.dolsoe'] = { step: 1, day: 1, put: 0 };
        api.replaceState(s);
      },
      [day, hour],
    );
  const finish = (r: { day: boolean | null; market: boolean | null; seen: string[] } | null) =>
    page.evaluate((x) => {
      const api = window.__nogadaTest!;
      if (!x) return api.minigame.finish();
      return api.minigame.finish({ ms: 9, road: null, boast: null, denied: 0, caught: 0, ...x });
    }, r);
  await go(stall.fromDay, 9);
  const todo = page.getByTestId('todo');
  await expect(todo).toContainText('넉살이 부르는 소리');
  await todo.click();
  await page.getByTestId('brag-go').click({ timeout: 15_000 });
  await waitForMinigame(page, 'brag');
  // 도중에 그만두면 없던 일이다
  await finish(null);
  await expect(todo).toContainText('넉살이 부르는 소리');
  const { money } = (await gameState(page)).player;

  await page.getByTestId('act-use').click();
  await page.getByTestId('brag-go').click();
  await waitForMinigame(page, 'brag');
  await finish({ day: true, market: null, seen: [] });
  await page.getByTestId('brag-close').click();
  const after = await gameState(page);
  expect(after.player.money).toBe(money + stall.pay);
  expect(after.folk.tales.stall).toEqual({ day: stall.fromDay, won: true });

  await go(stall.fromDay + stall.rest, stall.hour);
  await expect(todo).toContainText('넉살이 부르는 소리');
  await todo.click();
  await page.getByTestId('brag-go').click({ timeout: 15_000 });
  await waitForMinigame(page, 'brag');
  await finish({ day: null, market: false, seen: ['tiny'] });
  await expect(page.getByTestId('brag-page')).toContainText('넉살의 말대로');
  await page.getByTestId('brag-close').click();

  await visit(page, 'place.market');
  await page.getByRole('tab', { name: /소식/ }).click();
  await page.getByTestId('brag-retry').click();
  await waitForMinigame(page, 'brag');
  await finish({ day: null, market: true, seen: ['flew'] });
  await expect(page.getByTestId('brag-page')).toContainText('내 말대로');
  await page.getByTestId('brag-close').click();
  expect((await gameState(page)).folk.pages['1']).toMatchObject({
    mine: true,
    seen: ['tiny', 'flew'],
  });
});
