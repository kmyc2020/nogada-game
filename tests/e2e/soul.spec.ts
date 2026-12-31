/** M9-104: 넋 무기 첫 판. 대장간이 열리고, 빈터에서 바꿔 든 무기를 들고 멧돼지에게 간다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  step: number;
  mode?: string;
  pick: string;
  me: { x: number; y: number };
  soul?: { id: string; stage: string | null; racks: { soul: string; x: number; y: number }[] };
  foe?: { hp: number };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('넋 무기는 대장간에서 시작한다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=soul');
  await expect.poll(async () => (await look(page))?.mode ?? null).toBe('forge');
});

test('빈터에서 창으로 바꿔 들고 넋의 짓을 쓴 뒤, 그 창을 들고 멧돼지와 싸운다', async ({
  page,
}) => {
  await page.goto('./?test=1&how=0&try=soul.3');
  await expect.poll(async () => (await look(page))?.soul?.id ?? null).toBe('tusk');
  await expect
    .poll(
      async () => {
        const v = (await look(page))!;
        const r = v.soul!.racks.find((o) => o.soul === 'tongue')!;
        const keys = [
          Math.abs(r.x - v.me.x) > 6 ? (r.x > v.me.x ? 'KeyD' : 'KeyA') : '',
          Math.abs(r.y - v.me.y) > 6 ? (r.y > v.me.y ? 'KeyS' : 'KeyW') : '',
        ].filter(Boolean);
        for (const k of keys) await page.keyboard.down(k);
        await page.waitForTimeout(60);
        for (const k of keys) await page.keyboard.up(k);
        return (await look(page))!.soul!.id;
      },
      { intervals: [0], timeout: 15_000 },
    )
    .toBe('tongue');
  await page.keyboard.down('Space');
  await page.waitForTimeout(800);
  await page.keyboard.up('Space');
  await expect
    .poll(async () => (await look(page))!.soul!.stage, { intervals: [30] })
    .not.toBeNull();
  // 부르는 단추는 잠깐 뒤에 나온다
  await expect
    .poll(
      async () => {
        await page.keyboard.press('KeyE');
        return (await look(page))?.foe?.hp ?? 0;
      },
      { timeout: 10_000 },
    )
    .toBe(520);
  expect((await look(page))!.pick).toBe('tongue');
});

test('대장간에서 넋을 이기면 무기에 들고 이름이 바뀐다. 다른 무기로 옮기고 뺀다(M9-105)', async ({
  page,
}) => {
  const sword = 'tool.weapon.sword2';
  const spear = 'tool.weapon.spear2';
  const soulOf = () => page.evaluate(() => window.__nogadaTest!.getState().gear.soulOf);
  const fight = async (won: boolean) => {
    await page.getByTestId('fight-soul.tusk').click();
    await expect.poll(async () => (await look(page))?.mode ?? null).toBe('forge');
    await page.evaluate(
      (won) => window.__nogadaTest!.minigame.finish({ losses: won ? 0 : 1, won }),
      won,
    );
  };
  await page.goto('./?test=1&how=0&try=smithy');
  await page.getByTestId(`gear-${sword}`).click();
  await page.getByTestId('souls-restless').click();
  await expect(page.getByTestId('souls')).toBeInViewport();
  // 이기지 못하고 나오면 잃는 것도 얻는 것도 없다
  await fight(false);
  expect(await soulOf()).toEqual({});
  await fight(true);
  await expect.poll(soulOf).toEqual({ [sword]: 'soul.tusk' });
  await expect(page.getByTestId('gear-panel')).toContainText('심술 난');
  await expect(page.getByTestId('soul-swing')).toBeVisible();

  await page.getByTestId(`gear-${spear}`).click();
  await page.getByTestId('put-soul.tusk').click();
  await expect.poll(soulOf).toEqual({ [spear]: 'soul.tusk' });
  await page.getByTestId('put-soul.tusk').click();
  await expect.poll(soulOf).toEqual({});
  await expect(page.getByTestId('gear-panel')).not.toContainText('심술 난');
});
