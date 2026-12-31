/** 거울이 깨어나는 자리(M9-89 가): 레벨이 차면 들어가고, 지면 이어 싸우고, 이기면 한 번만 진화한다. 싸움의 셈은 단위 시험이 본다 */
import { expect, test, type Page } from '@playwright/test';
import { openPanel, setup } from './helpers';

const playing = (page: Page) =>
  expect.poll(() => page.evaluate(() => !!window.__nogadaTest?.minigame.inspect?.())).toBe(true);
const stat = (page: Page, key: string) =>
  page.evaluate((k) => window.__nogadaTest!.getState().stats[k] ?? null, key);
/** 거울을 여는 레벨에 넉넉히 닿는 경험치 */
const grow = (page: Page) =>
  page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.self.xp = 10_000_000;
    api.replaceState(s);
  });

test('거울: 그만두면 그대로, 지면 기억하고, 이기면 진화해 모습을 감췄다 드러낸다', async ({
  page,
}) => {
  await openPanel(page, 'map', 'test=1&how=0');
  await setup(page, { gradeId: 'grade.g2' });
  await page.getByTestId('go-place.home').click();
  await page.getByRole('tab', { name: /거울/ }).click();
  await expect(page.getByTestId('mirror')).toBeVisible();
  await expect(page.getByTestId('evolve')).toHaveCount(0);
  await grow(page);

  await page.getByTestId('evolve-go').click();
  await playing(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('evolve-whole')).toHaveCount(0);
  expect(await stat(page, 'self.shadow')).toBeNull();

  await page.getByTestId('evolve-go').click();
  await playing(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: false, left: 0.4 }));
  await expect.poll(() => stat(page, 'self.shadow')).toBe(40);
  await expect(page.getByTestId('evolve')).toContainText('60');

  // 다시 가면 대숲을 건너뛰고 그림자 앞이다
  await page.getByTestId('evolve-go').click();
  await playing(page);
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.inspect()!.part))
    .toBe('shadow');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true, left: 0 }));
  await expect.poll(() => stat(page, 'self.evo')).toBe(1);
  await expect(page.getByTestId('evolve-go')).toHaveCount(0);
  await page.getByTestId('evolve-plain').click();
  await expect.poll(() => stat(page, 'self.plain')).toBe(1);
  await page.getByTestId('evolve-plain').click();
  await expect.poll(() => stat(page, 'self.plain')).toBe(0);
});
