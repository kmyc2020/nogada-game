/** M9-61: 빙판 밀치기 첫 판. 저장 없이 바로 열리고, 밀어 빠뜨리면 줄고, 끝나면 한 바퀴 더 */
import { expect, test, type Page } from '@playwright/test';
import { gameState, openGame, standIn, visit } from './helpers';

interface Seen {
  wave: number;
  hearts: number;
  foes: number;
  done: string | null;
  hero: { x: number; y: number; mode: string };
  list: { kind: string; mode: string; x: number; y: number }[];
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('밀어서 물에 빠뜨리고, 판을 이기면 한 바퀴 더 권한다', async ({ page }) => {
  await page.goto('./?test=1&try=ice');
  await expect.poll(async () => (await look(page))?.wave).toBe(0);
  const first = (await look(page))!.foes;
  const held = new Set<string>();
  const press = async (want: string[]) => {
    for (const k of [...held]) if (!want.includes(k)) (held.delete(k), await page.keyboard.up(k));
    for (const k of want) if (!held.has(k)) (held.add(k), await page.keyboard.down(k));
  };
  // 가까운 것에게 다가가 톡톡 친다
  await expect
    .poll(
      async () => {
        const s = (await look(page))!;
        const near = s.list
          .filter((f) => f.kind !== 'block' && f.mode !== 'sink')
          .map((f) => ({ dx: f.x - s.hero.x, dy: f.y - s.hero.y }))
          .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0];
        if (near) {
          const d = Math.hypot(near.dx, near.dy);
          const want: string[] = [];
          if (Math.abs(near.dx) > d * 0.38) want.push(near.dx > 0 ? 'KeyD' : 'KeyA');
          if (Math.abs(near.dy) > d * 0.38) want.push(near.dy > 0 ? 'KeyS' : 'KeyW');
          await press(want);
          if (d < 66) await page.keyboard.press('Space');
        }
        return s.wave > 0 ? 0 : s.foes;
      },
      { timeout: 25_000, intervals: [60] },
    )
    .toBeLessThan(first);
  await press([]);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ won: true, ms: 61_000, best: 3, wet: 1, lap: 0 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('1분 1초');
  await page.getByTestId('try-again').click();
  await expect.poll(async () => (await look(page))?.wave).toBe(0);
});

test('다시 짓는 고장은 문이 닫혀 있고, 다녀온 사람에게는 까닭을 알려 준다(M9-60)', async ({
  page,
}) => {
  await openGame(page);
  const s = structuredClone(await gameState(page));
  s.player.gradeId = 'grade.g4';
  s.fields.days['field.snowpass'] = { day: 1, foes: [], nodes: [], rested: false, fed: false };
  s.frost.logs = 4;
  await page.evaluate((to) => window.__nogadaTest!.replaceState(to), s);
  await standIn(page, 'region.soljae');
  await visit(page, 'place.sol_road');
  await expect(page.getByTestId('shut-frost')).toBeVisible();
  await expect(page.getByTestId('frost-go')).toHaveCount(0);
  await expect(page.getByTestId('sand-go')).toHaveCount(0);
  expect((await gameState(page)).frost.logs).toBe(4);
});
