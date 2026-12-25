/** M9-50b: 철에만 열리는 길. 숲의 들머리에서 들어서고, 길을 건너 풍경을 보고, 그 자리로 돌아온다 */
import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { waitForMinigame } from './helpers';

type Seen = {
  phase: string;
  took: boolean;
  moving: boolean;
  hint: string[] | null;
  me: { x: number; y: number };
  way: { x: number; y: number } | null;
};
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Seen>;
const KEYS: Record<string, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
};

test('언 강을 건너 고드름 발을 얻고 숲으로 돌아온다', async ({ page }) => {
  const way = data.ways.list.find((w) => w.id === 'way.ice')!;
  await page.goto('/?try=way.ice&test=1');
  await waitForMinigame(page, 'field.walk');
  await expect.poll(async () => (await look(page)).way).toEqual({ x: way.at[0], y: way.at[1] });
  await page.keyboard.press('KeyE');
  await page.getByTestId('way-go').click();
  await waitForMinigame(page, 'way');
  await expect(async () => {
    const s = await look(page);
    if (s.phase === 'go' && !s.moving && s.hint) await page.keyboard.press(KEYS[s.hint[0]!]!);
    expect(s.phase).toBe('view');
  }).toPass({ timeout: 60_000, intervals: [120] });
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look(page)).took).toBe(true);
  await page.keyboard.up('ArrowUp');
  await expect(async () => {
    await page.keyboard.press('Space');
    await expect(page.getByTestId('field-toast')).toContainText(way.prize.name, { timeout: 500 });
  }).toPass();
  await waitForMinigame(page, 'field.walk');
  const back = await look(page);
  expect(Math.hypot(back.me.x - way.at[0], back.me.y - way.at[1])).toBeLessThan(80);
});
