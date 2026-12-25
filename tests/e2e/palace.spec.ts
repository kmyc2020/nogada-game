import { expect, test, type Page } from '@playwright/test';
import { FOLK, palaceText as t } from '../../src/ui/palaceText';
import { gameState, openGame, standIn, visit, waitForMinigame } from './helpers';

const PALACE = {
  region: 'region.meonmul',
  place: 'place.isl_deep',
  pearl: 'gem.dragon_pearl',
};

interface Look {
  x: number;
  lit: number;
  asking: { id: string; x: number }[];
  talk: string | null;
  quest: { folk: string } | null;
  cam: { x: number; y: number };
}
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Look>;

test('용궁 문에 들어가 본 뒤에야 거북이 기다리고, 산호 마을에서 부탁을 들어 밝힌다(M9-60b)', async ({
  page,
}) => {
  await openGame(page, { lands: true });
  await standIn(page, PALACE.region);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.stats['favors.neighbor.mulgyeol'] = 3;
    api.replaceState(s);
  });
  await visit(page, PALACE.place);
  await expect(page.getByTestId('dive-start')).toBeVisible();
  await expect(page.getByTestId('palace')).toHaveCount(0);
  await page.evaluate((pearl) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.stats[`caught.${pearl}`] = 1;
    api.replaceState(s);
  }, PALACE.pearl);
  await page.getByTestId('palace-go').click();
  await waitForMinigame(page, 'palace');

  // 오른쪽으로 헤엄쳐 가며 부탁이 있는 주민을 만난다
  const first = (await look(page)).asking.sort((a, b) => a.x - b.x)[0]!;
  const stage = page.getByTestId('minigame-stage').locator('canvas');
  const at = (await stage.boundingBox())!;
  const scale = Math.max(
    Math.min(at.width / 360, at.height / 640),
    Math.min(at.width / 700, at.height / 480),
  );
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1300);
  await page.keyboard.up('ArrowDown');
  await expect
    .poll(
      async () => {
        const { x, cam, quest } = await look(page);
        if (quest) return quest.folk;
        // 화면 안이면 주민을 누르고, 밖이면 그쪽 물을 누른다
        const sx = Math.max(40, Math.min(at.width / scale - 40, first.x - cam.x));
        if (Math.abs(first.x - x) > 20 || sx === first.x - cam.x)
          await page.mouse.click(at.x + sx * scale, at.y + (880 - cam.y) * scale);
        return null;
      },
      { timeout: 20_000, intervals: [900] },
    )
    .toBe(first.id);
  expect((await look(page)).talk).toContain(FOLK[first.id]!.asks[0]!);
  await page.getByTestId('palace-out').click();
  await expect(page.getByTestId('say')).toContainText(t.bye);
  await expect(page.getByTestId('palace-lit')).toHaveText(t.lit(0, 10));
  expect((await gameState(page)).palace).toEqual({ day: 0, lit: 0, helped: {} });
});
