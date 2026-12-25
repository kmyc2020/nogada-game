import { expect, test, type Page } from '@playwright/test';
import { gameState, openGame, standIn, visit, waitForMinigame } from './helpers';

/** data/sand.json */
const SAND = { region: 'region.soljae', hours: 2, well: 3 };

interface Look {
  sand: { water: number };
  spots: { id: string; x: number; y: number }[];
  choices: { label: string; x: number; y: number }[] | null;
  size: { w: number };
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Look>;

test('상회 주인이 되면 낙타 행렬을 따라가고, 우물에서 물을 긷는다(M9-60c)', async ({ page }) => {
  await openGame(page, { lands: true });
  await standIn(page, SAND.region);
  const grade = (id: string) =>
    page.evaluate((to) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = to;
      api.replaceState(s);
    }, id);
  await grade('grade.g3');
  await visit(page, 'place.sol_road');
  await expect(page.getByTestId('sand')).toBeVisible();
  await expect(page.getByTestId('sand-go')).toHaveCount(0);
  await grade('grade.g4');
  const { hour } = (await gameState(page)).clock;
  await page.getByTestId('sand-go').click();
  await waitForMinigame(page, 'sand');
  expect((await gameState(page)).clock.hour).toBe(hour + SAND.hours);

  const stage = page.getByTestId('minigame-stage').locator('canvas');
  const at = (await stage.boundingBox())!;
  const tap = async (p: { x: number; y: number }) => {
    const scale = at.width / (await look(page)).size.w;
    await page.mouse.click(at.x + p.x * scale, at.y + p.y * scale);
  };
  // 화면 밖이면 오른쪽으로 걸어가고, 보이면 물지기를 누른다
  await expect
    .poll(
      async () => {
        const { spots, size, choices } = await look(page);
        if (choices) return choices[0]!.label;
        const well = spots.find((o) => o.id === 'well')!;
        await tap(well.x > size.w - 60 ? { x: size.w - 30, y: well.y + 30 } : well);
        return null;
      },
      { timeout: 20_000, intervals: [900] },
    )
    .toBe('물 긷기');
  await page.waitForTimeout(300);
  await tap((await look(page)).choices![0]!);
  await expect.poll(async () => (await gameState(page)).sand.water).toBe(SAND.well);
  await page.getByTestId('sand-out').click();
  await expect(page.getByTestId('sand-count')).toContainText(`${SAND.well}`);
});
