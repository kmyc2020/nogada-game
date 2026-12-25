import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { gameState, setup, visit } from './helpers';

const { war, auction } = data.feud;
type Btn = { id: string; x: number; y: number; w: number; h: number; off: boolean };
const board = (page: Page) =>
  page.evaluate(
    () =>
      window.__nogadaTest!.minigame.inspect() as unknown as
        ({ buttons: { id: string }[]; phase: string } & Record<string, unknown>) | null,
  );
/** 판의 단추를 누른다. 켜질 때까지 기다린다 */
async function press(page: Page, id: string) {
  const find = async () =>
    ((await board(page))?.buttons as Btn[] | undefined)?.find((b) => b.id === id && !b.off);
  await expect.poll(find).toBeTruthy();
  const b = (await find())!;
  const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
  const k = box.width / 360;
  await page.mouse.click(box.x + (b.x + b.w / 2) * k, box.y + (b.y + b.h / 2) * k);
}
/** 끝난 화면을 눌러 닫는다 */
async function leave(page: Page, end: string) {
  await expect.poll(async () => (await board(page))?.phase).toBe('over');
  await expect(async () => {
    await page.getByTestId('minigame-stage').locator('canvas').click({ timeout: 500 });
    await expect(page.getByTestId(end)).toBeVisible({ timeout: 300 });
  }).toPass();
}

test('넉살과 장사 겨루기: 값표를 붙이고 다섯 차례를 열면 번 돈과 점수가 남는다(M9-30c)', async ({
  page,
}) => {
  await visit(page, 'place.fair');
  await setup(page, { day: war.firstDay, hour: 9 });
  await page.getByTestId('tab-war').click();
  await page.getByTestId('feud-go').click();
  await press(page, 'tag-0-3');
  await expect.poll(async () => (await board(page))?.tags).toEqual([3, 4, 4]);
  for (let turn = 1; turn <= 5; turn++) {
    await press(page, 'open');
    await expect.poll(async () => (await board(page))?.turn).toBe(turn);
  }
  await leave(page, 'feud-end');
  await page.getByTestId('feud-close').click();
  const { feud, clock } = await gameState(page);
  expect(feud).toMatchObject({ at: 0, done: clock.day });
  expect(feud.wins + feud.losses).toBe(1);
  await expect(page.getByTestId('feud-score')).toContainText('1일');
});

test('궤짝 경매: 값을 부르고 손을 떼며 세 궤짝을 지나면 산 것이 들어온다(M9-30d)', async ({
  page,
}) => {
  await visit(page, 'place.fair');
  await setup(page, { day: auction.days[0]!, hour: 9, money: 100_000 });
  await page.getByTestId('tab-auction').click();
  await page.getByTestId('auction-go').click();
  await press(page, 'peek');
  await expect.poll(async () => (await board(page))?.peeked).toBe(true);
  // 첫 궤짝은 끝까지 불러 산다
  await expect(async () => {
    const b = await board(page);
    if (!b?.open) await press(page, 'leap');
    expect((await board(page))?.sold).toBe('me');
  }).toPass();
  for (let no = 1; no <= 3; no++) {
    await press(page, 'next');
    if (no === 3) break;
    await expect.poll(async () => (await board(page))?.no).toBe(no);
    await press(page, 'fold');
    await expect.poll(async () => (await board(page))?.open).toBe(true);
  }
  await leave(page, 'auction-end');
  await page.getByTestId('auction-close').click();
  const s = await gameState(page);
  expect(s.player.money).toBeLessThan(100_000);
  expect(s.feud.auction).toMatchObject({ at: 0, done: s.clock.day });
  expect(s.inventory.some((l) => auction.pool.includes(l.itemId) && l.qty > 1)).toBe(true);
});
