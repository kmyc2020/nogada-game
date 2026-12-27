/** M9-61: 얼음 위의 싸움 첫 판. 판을 엎어 빠뜨리고, 돌로 걸어가면 다음 판, 방 셋이 저마다 바로 열린다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  room: number;
  stage: string;
  me: { x: number; y: number };
  mobs: { kind: string; x: number; y: number; mode: string }[];
  best: number;
  ice: {
    plates: { x: number; y: number; r: number; tilt: boolean }[];
    aim: number | null;
    warm: { x: number; y: number } | null;
    bear: { does: string } | null;
  };
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

async function walk(page: Page, s: Seen, to: { x: number; y: number }, near: number) {
  const [dx, dy] = [to.x - s.me.x, to.y - s.me.y];
  const far = Math.hypot(dx, dy) > near;
  for (const [key, on] of [
    ['KeyA', far && dx < -8],
    ['KeyD', far && dx > 8],
    ['KeyW', far && dy < -8],
    ['KeyS', far && dy > 8],
  ] as const)
    await (on ? page.keyboard.down(key) : page.keyboard.up(key));
  return Math.hypot(dx, dy);
}

test('꾹 눌렀다 놓으면 판이 기울고, 다 빠뜨린 뒤 김 나는 돌에 닿으면 판 셋이 열린다', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // 그리다가 멈추면 화면이 언다: 까닭이 바로 보이게
  const broken: string[] = [];
  page.on('pageerror', (e) => broken.push(e.message));
  await page.goto('./?test=1&how=0&try=ice');
  await expect.poll(async () => (await look(page))?.stage ?? null).toBe('fight');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await look(page))?.ice.aim ?? null).not.toBeNull();
  await page.keyboard.up('Space');
  await expect.poll(async () => (await look(page))?.ice.plates[0]?.tilt).toBe(true);
  await expect(async () => {
    if (broken.length > 0) return;
    const s = (await look(page))!;
    if (s.room === 0) {
      const far = (m: { x: number; y: number }) => Math.hypot(m.x - s.me.x, m.y - s.me.y);
      const up = s.mobs
        .filter((m) => !['flat', 'down', 'fly', 'hop'].includes(m.mode))
        .sort((a, b) => far(a) - far(b));
      if (s.ice.warm) await walk(page, s, s.ice.warm, 10);
      else if (up[0] && (await walk(page, s, up[0], 38)) < 70) await page.keyboard.press('Space');
    }
    expect(s.room).toBe(1);
  }).toPass({ timeout: 80_000, intervals: [40] });
  expect(broken).toEqual([]);
  const s = (await look(page))!;
  expect(s.ice.plates).toHaveLength(3);
  expect(s.best).toBeGreaterThan(3);
});

test('곰의 방이 바로 열리고, 끝 화면에서 판 하나만 다시 연다', async ({ page }) => {
  await page.goto('./?test=1&how=0&try=ice.3');
  await expect.poll(async () => (await look(page))?.ice.bear?.does ?? null).toBe('walk');
  await expect.poll(async () => (await look(page))?.ice.bear?.does).not.toBe('walk');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 60_000, flown: 60, best: 16, from: 2 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('한 번에 가장 많이 16');
  await page.getByTestId('try-only-2').click();
  await expect.poll(async () => (await look(page))?.room).toBe(1);
});
