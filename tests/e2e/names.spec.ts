import { expect, test } from '@playwright/test';
import { gameState, setup } from './helpers';

test('별명: 엉뚱한 기록이 있으면 알려 주고, 장부에서 달고 뗀다', async ({ page }) => {
  await page.goto('/?try=names');
  // 창 묶음을 받으면 마을에 선 채로 알림이 뜬다
  await expect(page.getByTestId('toast')).toContainText('별명');
  await page.getByTestId('open-book').click();
  await page.getByTestId('tab-names').click();
  const rain = page.getByTestId('name-nick.rain');
  await expect(rain).toHaveAttribute('aria-pressed', 'true');
  const sandal = page.getByTestId('name-nick.sandal');
  await sandal.click();
  await expect(sandal).toHaveAttribute('aria-pressed', 'true');
  await expect(rain).toHaveAttribute('aria-pressed', 'false');
  await sandal.click();
  await expect(sandal).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('names-left').locator('li').first()).toBeVisible();
  // 가로로 넘치지 않는다
  const body = page.getByTestId('panel-book').locator('.window__body');
  expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('마을 사람: 단 별명으로 부르고, 같은 말을 되풀이하지 않는다', async ({ page }) => {
  await page.goto('/?test=1');
  await setup(page, { money: 5000 });
  const state = structuredClone(await gameState(page));
  state.talk = { name: 'nick.rain', got: ['nick.rain'], said: {} };
  state.stats['money.earned'] = 5000;
  // 부탁을 다 들어준 이웃이라 창 없이 말한다
  state.neighbors['neighbor.dallae'] = {
    ...{ heard: 3, day: 0, bond: 0, told: 0, shown: [] },
    step: 3,
  };
  await page.evaluate((s) => {
    window.__nogadaTest!.replaceState(s);
    location.hash = '#/';
  }, state);
  const said = async () => Object.keys((await gameState(page)).talk.said).length;
  for (let n = 1; n <= 4; n++) {
    // 글 묶음을 받는 동안에는 늘 하던 말을 한다. 달래도 걸어 다니므로 곁에 선 그 순간에 말을 건다
    await expect
      .poll(async () => {
        if ((await said()) < n)
          await page.evaluate(() => {
            window.__nogadaTest!.world.warp('@neighbor.dallae');
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE' }));
            window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', code: 'KeyE' }));
          });
        return said();
      })
      .toBe(n);
  }
});
