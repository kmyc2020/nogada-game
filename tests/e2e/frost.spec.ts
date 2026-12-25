import { expect, test, type Page } from '@playwright/test';
import { gameState, openGame, standIn, visit, waitForMinigame } from './helpers';

interface Look {
  stage: number;
  spots: { id: string; x: number; y: number }[];
  size: { w: number; h: number };
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Look>;

test('눈 고개에 가 본 뒤 얼음 고장에 가서 화롯불에 장작을 넣는다(M9-60d)', async ({ page }) => {
  await openGame(page, { lands: true });
  await standIn(page, 'region.soljae');
  await visit(page, 'place.sol_road');
  await expect(page.getByTestId('sand')).toBeVisible();
  await expect(page.getByTestId('frost')).toHaveCount(0);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.fields.days['field.snowpass'] = {
      day: 1,
      foes: [],
      nodes: [],
      rested: false,
      fed: false,
    };
    api.replaceState(s);
  });
  await page.getByTestId('frost-go').click();
  await waitForMinigame(page, 'frost');
  const stage = page.getByTestId('minigame-stage').locator('canvas');
  const at = (await stage.boundingBox())!;
  // 불을 누르면 걸어가서 던져 넣는다
  await expect
    .poll(
      async () => {
        const { spots, size, stage: warm } = await look(page);
        if (warm) return warm;
        const fire = spots.find((o) => o.id === 'fire')!;
        const scale = at.width / size.w;
        await page.mouse.click(at.x + fire.x * scale, at.y + Math.max(70, fire.y) * scale);
        return 0;
      },
      { timeout: 20_000, intervals: [900] },
    )
    .toBe(1);
  expect((await gameState(page)).frost.logs).toBe(1);
  await page.getByTestId('frost-out').click();
  await expect(page.getByTestId('frost-stage')).toContainText('기지개');
});
