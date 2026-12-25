/** M9-40g: 이웃의 하루 — 지도와 장부에서 찾아가고, 둘이 나누는 말을 엿듣고, 때가 바뀌면 자리를 옮긴다 */
import { expect, test, type Page } from '@playwright/test';
import { whereabouts } from '../../src/core/whereabouts';
import { e2eData } from './gameData';
import { weatherOn } from '../../src/core/world';
import { gameState, openGame } from './helpers';

/** 부탁을 다 들어준 일곱 이웃이 나와 있는 맑은 저녁. 평상에 둘이 앉아 있다 */
async function evening(page: Page) {
  await openGame(page);
  const s = await gameState(page);
  s.player.gradeId = 'grade.g4';
  s.player.money = 500;
  Object.assign(s.stats, {
    'money.earned': 60_000,
    'rounds.job.fishing': 9,
    'rounds.job.haggle': 9,
    'rounds.job.workshop': 9,
  });
  s.happening = { ...s.happening, id: null };
  const { people } = e2eData.neighbors;
  for (const { id, favors } of people)
    s.neighbors[id] = { step: 3, heard: favors.length, day: 0, bond: 0, told: 0, shown: [] };
  s.clock = { day: 6, hour: 17, minute: 0 };
  while (
    weatherOn(e2eData, s.meta, s.clock.day).id !== 'weather.clear' ||
    whereabouts(s, e2eData).filter((w) => w.spot.id === 'spot.bench').length < 2
  )
    s.clock.day += 1;
  await page.evaluate((x) => window.__nogadaTest!.replaceState(x), s);
  const list = whereabouts(await gameState(page), e2eData);
  expect(list).toHaveLength(7);
  return list;
}
const chats = async (page: Page) => (await gameState(page)).stats['odd.chat'] ?? 0;
const said = async (page: Page) => Object.keys((await gameState(page)).talk.said).length;

test('지도에서 이웃을 눌러 지금 있는 자리로 걸어가 말을 건다', async ({ page }) => {
  const list = await evening(page);
  const far = list.find((w) => !w.mate)!;
  await page.getByTestId('open-map').click();
  const tile = page.getByTestId(`find-${far.id}`);
  await expect(tile).toContainText(far.name);
  await tile.click();
  await expect(page.getByTestId('panel-map')).toHaveCount(0);
  await expect.poll(() => chats(page), { timeout: 20_000 }).toBe(1);
  const me = await page.evaluate(() => window.__nogadaTest!.world.position()!);
  expect(Math.hypot(me.x - far.at[0], me.y - far.at[1])).toBeLessThan(45);

  // 이튿날 아침이면 장부에 적힌 자리도 바뀐다
  const s = await gameState(page);
  s.clock = { day: s.clock.day + 1, hour: 8, minute: 0 };
  await page.evaluate((x) => window.__nogadaTest!.replaceState(x), s);
  await page.getByTestId('open-book').click();
  for (const w of whereabouts(s, e2eData))
    await expect(page.getByTestId(`where-${w.id}`)).toContainText(w.name);
  const body = page.getByTestId('panel-book').locator('.window__body');
  expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  // 장부의 '걸어가기'도 새 자리로 간다
  const next = whereabouts(s, e2eData).find((w) => w.spot.id !== far.spot.id && w.id !== far.id)!;
  await page.getByTestId(`walk-${next.id}`).click();
  await expect.poll(() => chats(page), { timeout: 25_000 }).toBe(2);
});

test('평상의 두 이웃에게 다가가면 나누는 말이 들린다', async ({ page }) => {
  const pair = (await evening(page)).filter((w) => w.spot.id === 'spot.bench');
  expect(pair).toHaveLength(2);
  expect(await said(page)).toBe(0);
  await page.waitForLoadState('networkidle');
  await page.evaluate((id) => window.__nogadaTest!.world.warp(`@${id}`), pair[0]!.id);
  await expect.poll(() => said(page)).toBe(1);
  // 말을 건 것으로 세지 않는다
  expect(await chats(page)).toBe(0);
});
