import { expect, test } from '@playwright/test';
import { museumText as t } from '../../src/ui/museumText';
import { e2eData } from './gameData';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

const { fame, rooms } = e2eData.museum;

test('전시관에 걸어 들어가 전시품을 눌러 그 앞에 서고, 문으로 나온다(M9-40e)', async ({ page }) => {
  await openGame(page);
  const before = (await gameState(page)).player.reputation;
  // 둘째 방이 막 열리는 만큼
  await page.evaluate(
    (ids) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      for (const id of ids) s.stats[`caught.${id}`] = 3;
      api.replaceState(s);
    },
    e2eData.items
      .filter((i) => i.category === 'fish')
      .slice(0, rooms[1]!.opens)
      .map((i) => i.id),
  );
  await visit(page, 'place.museum');
  const steps = Math.floor(rooms[1]!.opens / fame.every);
  await expect(page.getByTestId('say')).toContainText(
    t.fame(steps * fame.add, before + steps * fame.add),
  );
  expect((await gameState(page)).player.reputation).toBe(before + steps * fame.add);
  await page.getByTestId('museum-go').click();
  await waitForMinigame(page, 'museum');

  type Seen = {
    x: number;
    y: number;
    near: string | null;
    rooms: number;
    guests: number;
    cam: { x: number; y: number };
    slots: { id: string; x: number; y: number }[];
  };
  const look = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Seen>;
  const seen = await look();
  expect(seen.rooms).toBe(2);
  expect(seen.guests).toBeGreaterThan(0);
  // 화면에 보이는 가장 가까운 전시품을 누른다
  const slot = [...seen.slots].sort(
    (a, b) => Math.hypot(a.x - seen.x, a.y - seen.y) - Math.hypot(b.x - seen.x, b.y - seen.y),
  )[0]!;
  const canvas = page.getByTestId('minigame-stage').locator('canvas');
  const at = (await canvas.boundingBox())!;
  // 좁은 화면은 세로 배치(논리 폭 360), 넓은 화면은 가로 배치
  const scale = Math.max(
    Math.min(at.width / 360, at.height / 640),
    Math.min(at.width / 700, at.height / 480),
  );
  await page.mouse.click(
    at.x + (slot.x - seen.cam.x) * scale,
    at.y + (slot.y - 60 - seen.cam.y) * scale,
  );
  await expect.poll(async () => (await look()).near).toBe(slot.id);
  // 들어온 문으로 걸어 나간다
  await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await look()).y).toBeGreaterThan(seen.y);
  await page.keyboard.up('ArrowDown');
  await page.getByTestId('museum-out').click();
  await expect(page.getByTestId('say')).toContainText(t.bye);
  await expect(page.getByTestId('museum-count')).toBeVisible();
});
