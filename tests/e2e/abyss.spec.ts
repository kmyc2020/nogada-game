/** M8-11a: 끝없는 굴에 들어가 층을 비우고 내려갔다가, 이정표에서 다시 시작한다 */
import { expect, test, type Page } from '@playwright/test';
import { readyToExplore } from './exploreDriver';
import { calm, FIELD, fieldView, walkNear } from './fieldDriver';
import { e2eData as data } from './gameData';
import { gameState, waitForMinigame } from './helpers';

const HOLE = { x: 330, y: 1266 };

/** 깊은 갱도의 구멍 앞에 선다 */
async function atHole(page: Page, won = true) {
  await readyToExplore(page, { isle: true, items: [['supply.herbtea', 4]] });
  await page.evaluate((won) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    if (won) s.fields.doors['door.charcoal'] = 1;
    api.replaceState(s);
    api.dispatch({ type: 'field/enter', to: 'field.gallery', foods: ['supply.herbtea'], bombs: 0 });
  }, won);
  await calm(page);
  await walkNear(page, HOLE, 50);
  await page.keyboard.press('KeyE');
}

/** 이 층의 적을 모두 이긴 것으로 한다 */
async function clearFloor(page: Page) {
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.fields.out!.abyss!.beaten = [0, 1, 2, 3, 4, 5];
    api.replaceState(s);
    api.flush();
  });
  await page.reload();
}
/** 무리가 몰려오는 방(M9-101) */
interface Den {
  stage: string;
  me: { x: number; y: number };
  mobs: unknown[];
  hole: { x: number; y: number } | null;
}
const den = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Partial<Den> | null>;
/** 열린 구멍까지 걸어 들어간다. at: 싸우는 동안에도 열려 있는 구멍 */
async function downHole(page: Page, at: Den['hole'] = null) {
  const pick = page.getByTestId('abyss-pick');
  await expect(async () => {
    if (await pick.isVisible()) return;
    const s = await den(page);
    const to = s?.hole ?? at;
    const [dx, dy] = to && s?.me ? [to.x - s.me.x, to.y - s.me.y] : [0, 0];
    for (const [key, on] of [
      ['KeyA', dx < -8],
      ['KeyD', dx > 8],
      ['KeyW', dy < -8],
      ['KeyS', dy > 8],
    ] as const)
      await (on ? page.keyboard.down(key) : page.keyboard.up(key));
    await expect(pick).toBeVisible({ timeout: 1 });
  }).toPass({ timeout: 15_000, intervals: [40] });
  for (const key of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) await page.keyboard.up(key);
}
const run = async (page: Page) => (await gameState(page)).fields.out!.abyss;

test('층을 비우면 구멍이 열리고, 힘을 골라 다음 층으로 내려간다', async ({ page }) => {
  await atHole(page);
  await page.getByTestId('abyss-from-1').click();
  await expect.poll(async () => (await run(page))?.floor).toBe(1);
  await expect.poll(async () => (await den(page))?.stage).toBe('fight');
  await clearFloor(page);
  await downHole(page);
  const pick = page.getByTestId('abyss-pick');
  await expect(pick.locator('.dusk__pick')).toHaveCount(3);
  await pick.locator('.dusk__pick').first().click();
  await expect.poll(async () => (await run(page))?.floor).toBe(2);
  expect((await run(page))!.boons).toHaveLength(1);

  // 새로고침해도 그 층에서 이어진다
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await expect.poll(async () => (await den(page))?.stage).toBe('fight');
  expect((await run(page))!.floor).toBe(2);
  await expect.poll(async () => (await den(page))?.mobs?.length).toBeGreaterThan(2);
  await page.getByTestId('field-map').click();
  await expect(page.getByTestId('abyss-bag').locator('li')).toHaveCount(1);
});

test('금딱지 굴: 처음부터 열린 구멍으로 그냥 내려갈 수 있다', async ({ page }) => {
  await page.goto('/?try=abyss.den.gold&test=1&how=0');
  await expect.poll(() => page.evaluate(() => !!window.__nogadaTest)).toBe(true);
  // 깊은 층에서 시작하니 힘부터 고른다
  while ((await run(page))!.picks > 0) {
    const { picks } = (await run(page))!;
    await page.getByTestId('abyss-pick').locator('.dusk__pick').first().click();
    await expect.poll(async () => (await run(page))!.picks).toBe(picks - 1);
  }
  const { floor } = (await run(page))!;
  await expect.poll(async () => (await den(page))?.stage).toBe('fight');
  await downHole(page, { x: 280, y: 110 });
  expect((await run(page))!.beaten).toEqual([0]);
  await page.getByTestId('abyss-pick').locator('.dusk__pick').first().click();
  await expect.poll(async () => (await run(page))?.floor).toBe(floor + 1);
});

test('최종 보스를 이기기 전에는 무엇을 해야 하는지 알려 준다', async ({ page }) => {
  await atHole(page, false);
  await expect(page.getByTestId('abyss-locked')).toBeVisible();
});

/** 최종 보스 다섯을 모두 이긴 사람이, 하루가 minutes분 남은 때에 구멍 앞에서 창을 열었다 */
async function atTrial(page: Page, minutes: number) {
  await atHole(page);
  await page.getByTestId('abyss-from-1').waitFor();
  const at = data.game.calendar.dayEndHour * 60 - minutes;
  const doors = data.fields.fields
    .flatMap((f) => f.doors)
    .filter((d) => d.guard?.rank === 'final')
    .map((d) => d.id);
  await page.evaluate(
    ({ at, doors }) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      for (const id of doors) s.fields.doors[id] = 1;
      s.clock.hour = Math.floor(at / 60);
      s.clock.minute = at % 60;
      api.replaceState(s);
    },
    { at, doors },
  );
  await page.getByTestId('trial-go').click();
}

test('이어 달리기: 시간이 모자라면 알려만 주고, 달리는 동안에는 저녁 창이 끼어들지 않는다', async ({
  page,
}) => {
  await atTrial(page, 45);
  await expect(page.getByTestId('field-toast')).toContainText('시간이 모자랍니다');
  await expect(page.getByTestId('field-dusk')).toBeHidden();
  expect(await run(page)).toBeNull();

  await page.keyboard.press('KeyE');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.hour -= 1;
    s.clock.minute = 60 - 45;
    api.replaceState(s);
  });
  await page.getByTestId('trial-go').click();
  await expect.poll(async () => (await run(page))?.trial).toBe(0);
  // 넷째 문 앞, 저녁이 다 된 때
  await page.evaluate((end) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    Object.assign(s.fields.out!.abyss!, { floor: 3, beaten: [0] });
    s.clock.hour = end - 1;
    s.clock.minute = 25;
    api.replaceState(s);
    api.flush();
  }, data.game.calendar.dayEndHour);
  await page.reload();
  await waitForMinigame(page, FIELD);
  await page.getByTestId('field-map').click();
  await page.getByTestId('trial-on').click();
  await expect.poll(async () => (await run(page))?.floor).toBe(4);
  await expect(page.getByTestId('field-dusk')).toBeHidden();

  // 싸우는 동안에는 그만둘 수 없다
  await page.keyboard.down('KeyW');
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('peek-go')).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 10_000 });
  await page.keyboard.up('KeyW');
  await page.getByTestId('peek-go').click();
  await expect.poll(async () => (await fieldView(page)).phase).toBe('fight');
  await page.getByTestId('field-map').click();
  await expect(page.getByTestId('trial-quit')).toBeDisabled();
});
