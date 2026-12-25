/** M9-30i: 떠내려온 쪽지를 주워 파내기, 도깨비 야시장 */
import { expect, test, type Page } from '@playwright/test';
import { isNightOn } from '../../src/core/night';
import { e2eData as data } from './gameData';
import { readyToExplore } from './exploreDriver';
import { calm, FIELD, walkNear } from './fieldDriver';
import { gameState, openGame, setup, visit, waitForMinigame } from './helpers';

const giveNote = (page: Page, id: string, held = false) =>
  page.evaluate(
    ([note, held]) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.note = { id: note, held, day: 0, found: [] };
      s.affair.id = null;
      s.happening.id = null;
      api.replaceState(s);
    },
    [id, held] as const,
  );

test('떠내려온 병을 주워 수수께끼를 읽고, 답이 되는 곳 곁을 파면 상자가 나온다', async ({
  page,
}) => {
  await openGame(page);
  await setup(page, { day: 12 });
  await giveNote(page, 'note.riddle_waystone');
  await expect(page.getByTestId('todo')).toContainText('떠내려온 병');
  // 장면이 새 마을 모습을 받은 뒤에 옮긴다
  await expect(async () => {
    await page.evaluate(() => window.__nogadaTest!.world.warp('@note'));
    await expect(page.getByTestId('act-use')).toContainText('병 줍기', { timeout: 500 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('note-lines')).toContainText('가 본 길');
  await page.getByTestId('note-close').click();
  // 엉뚱한 곳을 파도 잃는 것이 없다
  await expect(page.getByTestId('act-use')).toContainText('파 보기');
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('toast')).toContainText('흙만');
  expect((await gameState(page)).note.held).toBe(true);
  // 다시 읽어 보고, 이정표 돌 곁으로 가서 판다
  await page.getByTestId('note-chip').click();
  await expect(page.getByTestId('note-lines')).toBeVisible();
  await page.getByTestId('note-close').click();
  await page.evaluate(() => window.__nogadaTest!.world.warp('place.waystone'));
  await expect(page.getByTestId('enter')).toBeVisible();
  // 문 앞을 막 벗어날 만큼만 조금씩 비켜선다
  await expect(async () => {
    await page.keyboard.press('ArrowLeft', { delay: 60 });
    await expect(page.getByTestId('act-use')).toContainText('파 보기', { timeout: 100 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('note-found')).toContainText('이정표 돌');
  expect((await gameState(page)).note.found).toEqual(['note.riddle_waystone']);
  await page.getByTestId('note-close').click();
  await expect(page.getByTestId('note-chip')).toHaveCount(0);
});

test('도깨비 야시장: 집에서 나서 물건끼리 바꾸고 돌아와 잔다', async ({ page }) => {
  await openGame(page);
  const { seed } = (await gameState(page)).meta;
  let day = data.night.fromDay;
  while (!isNightOn(data, seed, day)) day += 1;
  await visit(page, 'place.home');
  await setup(page, {
    day,
    inventory: data.night.wants.map((itemId) => ({ itemId, qty: 5, age: 0, quality: 0 })),
  });
  await page.getByTestId('night-go').click();
  type Seen = { buttons: { id: string; x: number; y: number; w: number; h: number }[] };
  const press = async (id: string) => {
    const find = () =>
      page.evaluate(
        (want) =>
          (window.__nogadaTest!.minigame.inspect() as Seen | null)?.buttons.find(
            (b) => b.id === want,
          ),
        id,
      );
    await expect.poll(find).toBeTruthy();
    const b = (await find())!;
    const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
    const k = box.width / 360;
    await page.mouse.click(box.x + (b.x + b.w / 2) * k, box.y + (b.y + b.h / 2) * k);
  };
  const board = () => page.evaluate(() => window.__nogadaTest!.minigame.inspect());
  await press('stall-2');
  await expect.poll(board).toMatchObject({ at: 2 });
  await press('trade');
  await expect.poll(board).toMatchObject({ deals: [{ stall: 2, asked: false }] });
  await press('leave');
  await expect(page.getByTestId('night-worth')).toBeVisible();
  const s = await gameState(page);
  expect(s.night).toMatchObject({ at: null, gone: day });
  // 아직 이른 시각이면 평소처럼 한 번 묻고 잔다
  await page.getByTestId('night-sleep').click();
  await page.getByTestId('sleep-yes').click();
  await expect.poll(async () => (await gameState(page)).clock.day).toBe(day + 1);
});

test('숲에서도 지도에서 쪽지를 펴 보고, 그림 속 자리를 파면 배낭에 든다', async ({ page }) => {
  await readyToExplore(page);
  await giveNote(page, 'note.pic_bamboo', true);
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, FIELD);
  await calm(page);
  await page.getByTestId('field-map').click();
  await page.getByTestId('field-map-dialog').getByTestId('note-chip').click();
  await expect(page.getByTestId('note')).toContainText('찢어진 풍경 그림');
  await page.getByTestId('note-close').click();
  const [x, y] = data.notes.pictures.find((p) => p.id === 'note.pic_bamboo')!.at;
  await walkNear(page, { x, y }, 50);
  await page.keyboard.press('e');
  await expect(page.getByTestId('note-found')).toBeVisible();
  const s = await gameState(page);
  expect(s.note.found).toEqual(['note.pic_bamboo']);
  expect(Object.keys(s.fields.out!.bag).length).toBeGreaterThan(0);
});
