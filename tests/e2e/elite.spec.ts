/** M8-08d ②: 정예의 문은 처음이면 버릇을 보여 주고, 두드리면 그 정예와 싸운다 */
import { expect, test } from '@playwright/test';
import { readyToExplore } from './exploreDriver';
import { FIELD, fieldView } from './fieldDriver';
import { gameState, setup, visit, waitForMinigame } from './helpers';

test('이정표 돌로 벼슬 대장의 문 앞에 가서 엿보고 들어가면 싸움이 붙는다', async ({ page }) => {
  await readyToExplore(page);
  await setup(page, { money: 500 });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.fields.doors['door.rooster_chief'] = 0;
    s.self.points = { ...s.self.points, might: 100, body: 100 };
    s.fame.points['fame.hunter'] = 7;
    s.inventory.push({ itemId: 'supply.homeward', qty: 1, age: 0, quality: 0 });
    api.replaceState(s);
  });
  await visit(page, 'place.waystone');
  await page.getByTestId('warp-door.rooster_chief').click();
  await waitForMinigame(page, FIELD);
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('peek-go')).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 8_000 });
  await expect(page.getByTestId('field-peek')).toContainText('벼슬 대장');
  await expect(page.getByTestId('boss-tips').locator('li')).toHaveCount(3);
  await page.getByTestId('peek-go').click();
  await expect.poll(async () => (await fieldView(page)).phase).toBe('fight');
  // 이긴 자리에서 이름이 나고, 그때 오른 명성이 돌아온 창에도 나온다
  await expect(async () => {
    const { me, duel, origin, phase } = await fieldView(page);
    if (phase === 'fight') {
      const dx = duel!.foe.x + origin!.x - me.x;
      const dy = duel!.foe.y + origin!.y - me.y;
      const go = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Right' : 'Left') : dy > 0 ? 'Down' : 'Up';
      await page.keyboard.press(`Arrow${go}`, { delay: 60 });
      await page.keyboard.press('Space');
    }
    expect(phase).toBe('walk');
  }).toPass({ timeout: 40_000, intervals: [40] });
  await expect(page.getByTestId('field-toast')).toContainText('사냥꾼');
  await page.getByTestId('field-map').click();
  await page.getByTestId('field-scroll').click();
  await expect(page.getByTestId('round-summary')).toBeVisible();
  // 레어·에픽이 나온 판이면 그 자랑까지 더해지므로, 실제로 오른 만큼과 견준다
  const now = (await gameState(page)).fame.points['fame.hunter']!;
  expect(now).toBeGreaterThanOrEqual(11);
  await expect(page.getByTestId('round-summary')).toContainText(`사냥꾼 명성 +${now - 7}`);
});
