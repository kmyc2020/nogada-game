import { expect, test } from '@playwright/test';
import { weatherOn } from '../../src/core/world';
import { e2eData } from './gameData';
import { gameState, visit, waitForMinigame, openGame } from './helpers';

const lord = e2eData.jobs.fishing.lords[0]!;

test('소문대로 미끼와 하늘을 맞추면 물의 주인이 올라오고, 이기면 크기와 힘이 남는다(M9-20a)', async ({
  page,
}) => {
  await openGame(page);
  const { meta } = await gameState(page);
  let day = 2;
  while (!lord.skies.includes(weatherOn(e2eData, meta, day).id)) day++;
  await page.evaluate(
    ([bait, day]) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.clock.day = day as number;
      s.inventory.push({ itemId: bait as string, qty: 3, quality: 0, age: 0 });
      api.replaceState(s);
    },
    [lord.bait, day] as const,
  );
  await visit(page, 'place.dock');
  const call = page.getByTestId('lord-call');
  await expect(call).toBeDisabled();
  await page.getByTestId(`bait-${lord.bait}`).click();
  await call.click();
  await waitForMinigame(page, 'fishing.lord');
  // 하다가 나가도 이어서 한다
  await page.reload();
  await visit(page, 'place.dock');
  await page.getByTestId('lord-resume').click();
  await waitForMinigame(page, 'fishing.lord');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  await expect(page.getByTestId('lord-power')).toBeVisible();
  await page.getByTestId('lord-close').click();
  await expect(page.getByTestId('lord')).toContainText(lord.name);
  await expect(page.getByTestId('lord-best')).toBeVisible();
  await expect(page.getByTestId('lord-resting')).toBeVisible();
});

test('맛보기: 버티기를 지켜보고 막는다(M9-20a)', async ({ page }) => {
  await page.goto('?try=lord');
  await page.getByTestId('lord-1').click();
  // 판이 붙은 뒤에야 Esc를 듣는다
  await expect(page.locator('.stage__canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('play-finish').click();
  await expect(page.getByRole('status')).toBeVisible();
});
