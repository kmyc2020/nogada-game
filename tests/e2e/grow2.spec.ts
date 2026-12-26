/** M9-71: 자라는 강아지 첫 판. 그림자로 걸어가 고르고, 자라는 장면을 넘기고, 결과에서 다른 갈래로 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  mode: string;
  chapter: string;
  form: string;
  near: string | null;
  bloomMs: number;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('솥 옆 그림자를 고르면 눈앞에서 자라고, 끝나면 다른 갈래로도 해 볼 수 있다', async ({
  page,
}) => {
  await page.goto('./?test=1&try=grow2.2');
  await expect.poll(async () => (await look(page))?.chapter).toBe('pick');
  // 판은 가로 360으로 그린다
  const canvas = page.locator('canvas');
  const press = async (x: number, y: number) => {
    const box = (await canvas.boundingBox())!;
    const k = box.width / 360;
    await page.mouse.click(box.x + x * k, box.y + y * k);
  };
  await press(268, 296);
  await expect.poll(async () => (await look(page))!.near).toBe('sled');
  await press(306, 584);
  await expect.poll(async () => (await look(page))!.mode).toBe('bloom');
  await expect.poll(async () => (await look(page))!.bloomMs).toBeGreaterThan(600);
  // 누르면 빛이 터지는 데로 건너뛴다
  await press(180, 300);
  await expect.poll(async () => (await look(page))!.bloomMs).toBeGreaterThanOrEqual(8300);
  await expect.poll(async () => (await look(page))!.form, { timeout: 15_000 }).toBe('sled');
  await expect.poll(async () => (await look(page))!.mode, { timeout: 15_000 }).toBe('fight');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ forms: ['friend', 'sled'], ms: 60_000 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('길동무개 → 눈썰매개');
  await page.getByTestId('try-other').click();
  await expect.poll(async () => (await look(page))?.chapter).toBe('pick');
});
