/** M9-117: 얼음 알까기 첫 판. 당겼다 놓으면 상대 알이 빠지고, 한 수 무르고, 알을 바꿔 시작한다 */
import { openPanel, setup } from './helpers';
import { expect, test, type Page } from '@playwright/test';

interface Spot {
  id: number | string;
  x: number;
  y: number;
}
interface Seen {
  phase: string;
  view: { width: number; height: number };
  stones: (Spot & { side: number; kind: string })[];
  buttons: Spot[];
  undone: boolean;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;
const foes = async (page: Page) => (await look(page))!.stones.filter((s) => s.side === 1).length;

async function on(page: Page, s: Spot) {
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  return { x: box.x + s.x * box.width, y: box.y + s.y * box.height, k: box.width };
}
async function press(page: Page, id: string) {
  const b = (await look(page))!.buttons.find((o) => o.id === id)!;
  const at = await on(page, b);
  await page.mouse.click(at.x, at.y);
}

test('당겼다 놓으면 맞은 알이 빠지고, 상대가 둔 뒤 한 수 무를 수 있다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=flick');
  await expect.poll(async () => (await look(page))?.phase ?? null).toBe('me');
  const s = (await look(page))!;
  const at = await on(
    page,
    s.stones.find((o) => o.id === 4)!,
  );
  const pull = (100 / s.view.width) * at.k;
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y + pull, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => foes(page)).toBe(4);
  await expect.poll(async () => (await look(page))!.phase, { timeout: 15_000 }).toBe('me');
  await press(page, 'undo');
  await expect.poll(() => foes(page)).toBe(5);
  expect((await look(page))!.undone).toBe(true);
});

test('딴 알이 있으면 자리의 알을 바꾸고 시작한다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=flick.3');
  await expect.poll(async () => (await look(page))?.phase ?? null).toBe('pick');
  const kinds = async () => (await look(page))!.stones.filter((s) => !s.side).map((s) => s.kind);
  expect([...(await kinds())].sort()).toEqual(['bouncy', 'clear', 'clear', 'clear', 'flat']);
  const back = (await look(page))!.stones.find((s) => s.id === 0)!;
  const at = await on(page, back);
  await page.mouse.click(at.x, at.y);
  await expect.poll(async () => (await kinds())[0]).toBe('flat');
  await press(page, 'start');
  await expect.poll(async () => (await look(page))!.phase).toBe('me');
});

test('온천에서 둘 중 한 명과 둔다. 그만두면 상이 없고 딴 알은 다음 상대에게 쓴다', async ({
  page,
}) => {
  await openPanel(page, 'map', 'test=1&how=0');
  await setup(page, { gradeId: 'grade.g4' });
  await page.getByTestId('go-place.road').click();
  await page.getByTestId('trip-go').click();
  await expect(page.getByTestId('world')).toHaveAttribute('data-region', 'region.soljae');
  await openPanel(page, 'map');
  await page.getByTestId('go-place.sol_spa').click();
  await expect(page.getByTestId('place-locked')).toContainText('큰상인');
  await setup(page, { gradeId: 'grade.g5' });
  await page.getByTestId('flick-open').click();
  await page.getByTestId('flick-granpa').click();
  await expect.poll(async () => (await look(page))?.phase).toBe('me');
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('flick-granpa')).toBeVisible();
  expect(
    await page.evaluate(() => window.__nogadaTest!.getState().stats['flick.granpa']),
  ).toBeUndefined();
  await page.getByTestId('flick-granpa').click();
  await expect.poll(async () => (await look(page))?.phase).toBe('me');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ victory: true, won: ['flat'] }));
  await page.getByTestId('flick-open').click();
  await expect(page.getByTestId('flick-granpa')).toContainText('도라지');
  await page.getByTestId('flick-kid').click();
  await expect.poll(async () => (await look(page))?.phase).toBe('pick');
  expect((await look(page))!.stones.filter((s) => s.kind === 'flat')).toHaveLength(1);
  await press(page, 'start');
  await expect.poll(async () => (await look(page))?.phase).toBe('me');
});
