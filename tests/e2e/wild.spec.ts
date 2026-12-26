/** M9-96: 숲의 주인 첫 판. 대나무를 당겨 물을 건너고, 세 장면이 저마다 바로 열린다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  act: number;
  part: string;
  me: { x: number; y: number };
  move: { mode: string };
  use: string | null;
  leaps: number;
  swing: { at: number; dir: number } | null;
  lord: { mode: string } | null;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('굵은 대나무를 당겼다 놓으면 물을 건너고 숲의 주인이 나온다', async ({ page }) => {
  await page.goto('./?test=1&try=wild');
  await expect.poll(async () => (await look(page))?.use ?? null).toBe('pull');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await look(page))?.move.mode).toBe('hug');
  // 뒤로 당기며 1초를 버틴다
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1100);
  await page.keyboard.up('KeyE');
  await page.keyboard.up('ArrowDown');
  await expect.poll(async () => (await look(page))?.leaps).toBe(1);
  await expect.poll(async () => (await look(page))?.move.mode).toBe('walk');
  const s = (await look(page))!;
  expect(s.me.y).toBeLessThan(1000);
  expect(s.lord).not.toBeNull();
});

test('셋째 장면에서는 멧돼지가 나를 보고 달아나고, 끝나면 세 장이 나란히 나온다', async ({
  page,
}) => {
  await page.goto('./?test=1&try=wild.2');
  await expect.poll(async () => (await look(page))?.act).toBe(2);
  await page.goto('./?test=1&try=wild.3');
  await expect.poll(async () => (await look(page))?.act).toBe(3);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await look(page))?.lord?.mode, { timeout: 15_000 }).toBe('bolt');
  await page.keyboard.up('ArrowUp');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 60_000, best: 4, bowled: 9, from: 3 }),
  );
  const result = page.getByTestId('try-result');
  await expect(result).toContainText('한 번에 이어 난 수 4');
  await page.getByTestId('try-only-2').click();
  await expect.poll(async () => (await look(page))?.act).toBe(2);
});

test('PC에서는 마우스가 가리킨 쪽을 클릭으로 벤다', async ({ page, isMobile }) => {
  test.skip(isMobile, '마우스가 있을 때만');
  await page.goto('./?test=1&try=wild.2');
  await expect.poll(async () => (await look(page))?.act).toBe(2);
  const box = (await page.locator('canvas').first().boundingBox())!;
  let last = -1;
  for (const [x, dir] of [
    [0.15, Math.PI],
    [0.7, 0],
  ] as const) {
    // 내가 꼭 가운데에 있지는 않으므로 방향은 넉넉히 본다
    await page.mouse.move(box.x + box.width * x, box.y + box.height * 0.5);
    await page.mouse.down();
    await expect.poll(async () => (await look(page))?.swing?.at ?? -1).toBeGreaterThan(last);
    await page.mouse.up();
    const cut = (await look(page))!.swing!;
    expect(Math.cos(cut.dir - dir)).toBeGreaterThan(0.5);
    last = cut.at;
    await page.waitForTimeout(500);
  }
});

test('진짜 대숲: 어귀의 산삼을 뽑아 지고 장터로 들어가면 넉살이 값을 치른다(M9-98)', async ({
  page,
}) => {
  await page.goto('./?test=1&try=boar.5');
  const field = () =>
    page.evaluate(() => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown) as Promise<{
      phase: string;
      me: { y: number };
      big: number[];
      lair: { use: string | null } | null;
    } | null>;
  await expect.poll(async () => (await field())?.lair?.use !== undefined).toBe(true);
  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => (await field())?.lair?.use, { intervals: [30], timeout: 10_000 })
    .toBe('pick');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('KeyE');
  await expect.poll(async () => (await field())?.big.length).toBe(1);
  await page.keyboard.up('KeyE');
  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await field())?.phase, { timeout: 15_000 }).toBe('gate');
  await page.keyboard.up('ArrowDown');
  await page.waitForTimeout(3000);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('try-result')).toContainText('산삼 값');
});
