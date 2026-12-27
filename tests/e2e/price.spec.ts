/** M9-82: 값 싸움 첫 판. 당기면 차례가 넘어가고, 놓으면 그 자리에서 팔려 다음 손님이 온다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  phase: string;
  at: number;
  x: number;
  mine: number;
  holds: 'me' | 'him' | null;
  buttons: { id: string; x: number; y: number }[];
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;
const press = async (page: Page, id: string) => {
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const k = box.width / 360;
  const b = (await look(page))!.buttons.find((o) => o.id === id)!;
  await page.mouse.click(box.x + b.x * k, box.y + b.y * k);
};

test('손님을 당기고, 놓으면 팔리고, 다음 손님이 온다', async ({ page }) => {
  await page.goto('./?test=1&try=price');
  const phase = async () => (await look(page))?.phase ?? null;
  const mine = () => expect.poll(phase, { timeout: 15_000 }).toBe('me');
  // 배우는 손님: 시킨 것만 눌린다. 하나 해 보고 건너뛴다
  await mine();
  await press(page, 'cut');
  expect((await look(page))!.mine).toBe(45);
  await press(page, 'gift');
  await expect.poll(async () => (await look(page))!.mine).toBe(25);
  await press(page, 'skip');
  await mine();
  expect((await look(page))!.mine).toBe(45);
  // 첫 수에는 놓을 수 없다
  await press(page, 'stop');
  expect((await look(page))!.phase).toBe('me');
  await press(page, 'gift');
  await expect.poll(async () => (await look(page))!.mine).toBe(25);
  // 넉살이 제 차례를 마치면 다시 내 차례거나, 넉살이 놓아서 벌써 팔렸다
  await expect
    .poll(
      async () => {
        const v = (await look(page))!;
        if (v.phase === 'me' && v.at === 0) await press(page, 'stop');
        return v.at;
      },
      { timeout: 25_000 },
    )
    .toBe(1);
});
