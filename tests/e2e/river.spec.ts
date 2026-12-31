/** 언 강(M9-61b): 큰상인이 되면 솔재에서 열리고, 이긴 판만 다음을 연다. 싸움의 셈은 단위 시험이 본다 */
import { expect, test, type Page } from '@playwright/test';
import { openPanel, setup } from './helpers';

const playing = (page: Page) =>
  expect.poll(() => page.evaluate(() => !!window.__nogadaTest?.minigame.inspect?.())).toBe(true);
const stat = (page: Page, key: string) =>
  page.evaluate((k) => window.__nogadaTest!.getState().stats[k] ?? 0, key);

test('언 강: 그만두면 안 열리고, 이기면 다음 판이, 곰을 이기면 물고기가 생긴다', async ({
  page,
}) => {
  await openPanel(page, 'map', 'test=1&how=0');
  await setup(page, { gradeId: 'grade.g4' });
  await page.getByTestId('go-place.road').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.soljae');
  await openPanel(page, 'map');
  await page.getByTestId('go-place.sol_river').click();
  await expect(page.getByTestId('place-locked')).toContainText('큰상인');
  await setup(page, { gradeId: 'grade.g5' });
  await expect(page.getByTestId('river-1')).toBeDisabled();

  // 무기가 있어야 한다
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.tools.owned.push('tool.weapon.sword1');
    s.tools.equipped = { ...s.tools.equipped, 'slot.weapon': 'tool.weapon.sword1' };
    api.replaceState(s);
  });
  await expect(page.getByTestId('river-2')).toBeDisabled();
  await page.getByTestId('river-1').click();
  await playing(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('river-2')).toBeDisabled();
  expect(await stat(page, 'river.0')).toBe(0);

  for (const n of [1, 2, 3]) {
    await page.getByTestId(`river-${n}`).click();
    await playing(page);
    await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
    await expect.poll(() => stat(page, `river.${n - 1}`)).toBe(1);
  }
  await expect(page.getByTestId('river')).toContainText('낚싯줄');

  // 동굴의 박쥐까지 이겨야 강 밑의 큰 빙어가 나온다
  await expect(page.getByTestId('smelt-1')).toBeDisabled();
  await openPanel(page, 'map');
  await page.getByTestId('go-place.sol_icecave').click();
  for (const n of [1, 2, 3]) {
    await page.getByTestId(`cave-${n}`).click();
    await playing(page);
    await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
    await expect.poll(() => stat(page, `cave.${n - 1}`)).toBe(1);
  }
  await openPanel(page, 'map');
  await page.getByTestId('go-place.sol_river').click();
  await page.getByTestId('smelt-1').click();
  await playing(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  // 삼켜져 뱃속으로 이어진다. 그만두면 그 방부터 다시
  await expect.poll(() => stat(page, 'smelt.in')).toBe(1);
  await playing(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: false, passed: 1 }));
  await expect.poll(() => stat(page, 'smelt.in')).toBe(2);
  await expect(page.getByTestId('smelt-1')).toContainText('뱃속');
  await page.getByTestId('smelt-1').click();
  await playing(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true, passed: 2 }));
  await expect.poll(() => stat(page, 'smelt.0')).toBe(1);
  const kits = () =>
    page.evaluate(
      () =>
        window.__nogadaTest!.getState().pets.owned.filter((p) => p.kind === 'pet.white_weasel')
          .length,
    );
  expect(await kits()).toBe(1);
});
