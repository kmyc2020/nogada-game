/** M9-97: 무리 싸움 첫 판. 칼로 날려 방을 비우면 돌 셋이 솟고, 방 넷이 저마다 바로 열린다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  room: number;
  stage: string;
  me: { x: number; y: number };
  mobs: { kind: string; x: number; y: number; mode: string }[];
  pets: { id: string; ready: boolean; run: boolean }[];
  props: { id: string; x: number; y: number }[];
  powers: string[];
  flown: number;
  best: number;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

/** 그 점으로 걸어가며 친다. 겨누기는 판이 알아서 한다 */
async function chase(page: Page, s: Seen, to: { x: number; y: number }) {
  const [dx, dy] = [to.x - s.me.x, to.y - s.me.y];
  const far = Math.hypot(dx, dy) > 38;
  for (const [key, on] of [
    ['KeyA', far && dx < -10],
    ['KeyD', far && dx > 10],
    ['KeyW', far && dy < -10],
    ['KeyS', far && dy > 10],
  ] as const)
    await (on ? page.keyboard.down(key) : page.keyboard.up(key));
  if (Math.hypot(dx, dy) < 70) await page.keyboard.press('Space');
}

test('칼로 날려 첫 방을 비우고 돌을 때려 힘을 고르면 둘째 방이 열린다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('./?test=1&how=0&try=horde');
  await expect.poll(async () => (await look(page))?.stage ?? null).toBe('fight');
  await expect(async () => {
    const s = (await look(page))!;
    if (s.room === 0) {
      const up = s.mobs
        .filter((m) => !['flat', 'down', 'fly'].includes(m.mode))
        .sort(
          (a, b) => Math.hypot(a.x - s.me.x, a.y - s.me.y) - Math.hypot(b.x - s.me.x, b.y - s.me.y),
        );
      const to = s.props[1] ?? up[0];
      if (to) await chase(page, s, to);
    }
    expect(s.room).toBe(1);
  }).toPass({ timeout: 80_000, intervals: [40] });
  const s = (await look(page))!;
  expect(s.flown).toBeGreaterThan(5);
  expect(s.powers).toEqual(['shoulder']);
  expect(s.pets.map((p) => p.id)).toEqual(['pup', 'goat']);
});

test('펫 단추로 재주를 부르고, 끝 화면에서 방 하나만 다시 연다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=horde.4');
  await expect.poll(async () => (await look(page))?.mobs.some((m) => m.kind === 'boss')).toBe(true);
  await page.goto('./?test=1&how=0&try=horde.3');
  await expect.poll(async () => (await look(page))?.pets.every((p) => p.ready)).toBe(true);
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await look(page))?.pets.every((p) => !p.ready)).toBe(true);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 60_000, flown: 99, best: 24, from: 2 }),
  );
  const result = page.getByTestId('try-result');
  await expect(result).toContainText('한 번에 가장 많이 24');
  await expect(result).toContainText('발가락까지 썼어요.');
  await page.getByTestId('try-only-2').click();
  await expect.poll(async () => (await look(page))?.room).toBe(1);
});
