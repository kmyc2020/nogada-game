/** 막둥이의 배(M9-113 나): 낚시에 익으면 열리고, 그만둔 장면부터 이어지고, 낚은 것이 남는다. 판의 셈은 단위 시험이 본다 */
import { expect, test, type Page } from '@playwright/test';
import { openPanel, setup } from './helpers';

const playing = (page: Page) =>
  expect.poll(() => page.evaluate(() => !!window.__nogadaTest?.minigame.inspect?.())).toBe(true);
const stat = (page: Page, key: string) =>
  page.evaluate((k) => window.__nogadaTest!.getState().stats[k] ?? 0, key);

test('막둥이의 배: 멈춘 장면부터 이어지고, 끝까지 가면 장면을 골라 다시 한다', async ({ page }) => {
  await openPanel(page, 'map', 'test=1&how=0');
  await setup(page, {});
  await page.getByTestId('go-place.kidboat').click();
  await expect(page.getByTestId('place-locked')).toBeVisible();
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.stats['rounds.job.fishing'] = 5;
    api.replaceState(s);
  });

  await page.getByTestId('rod-go').click();
  await playing(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('rod-go')).toBeVisible();
  expect(await stat(page, 'rod.done')).toBe(0);

  const end = (at: number, ended: boolean, bag: string[]) =>
    page.evaluate(
      (r) => window.__nogadaTest!.minigame.finish({ ms: 9000, casts: 9, hats: 0, ...r }),
      {
        at,
        ended,
        bag,
      },
    );
  await page.getByTestId('rod-go').click();
  await playing(page);
  await end(2, false, ['fan']);
  await expect(page.getByTestId('rod-go')).toContainText('소굴부터');
  await page.getByTestId('rod-go').click();
  await playing(page);
  await end(4, true, ['key', 'candy']);
  await expect(page.getByTestId('rod-end')).toContainText('2가지');
  await expect(page.getByTestId('rod-count')).toContainText('3 / 13');
  await expect(page.getByTestId('rod-part-3')).toBeVisible();
  expect(await stat(page, 'rod.done')).toBe(1);
});
