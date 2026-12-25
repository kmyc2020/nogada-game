import { expect, test, type Page } from '@playwright/test';
import { closeRound, gameState, standIn, visit, waitForMinigame, openGame } from './helpers';

// 섬 물질(M6-04): 실제 키·손가락 입력으로 들어갔다 나온다

interface View {
  row: number;
  divesLeft: number;
  kept: number;
  bag: number;
  ready: boolean;
  over: boolean;
  dig: { x: number; y: number };
  stick: { x: number; y: number };
}
const inspect = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<View | null>;

async function begin(page: Page) {
  await openGame(page);
  await standIn(page, 'region.meonmul');
  await visit(page, 'place.isl_dive');
  await page.getByTestId('dive-start').click();
  await waitForMinigame(page, 'job.dive');
}

/** 조건이 될 때까지 글쇠를 한 번씩 누른다(헤엄치는 동안은 기다린다) */
async function pressUntil(page: Page, key: string, done: (v: View) => boolean) {
  await expect(async () => {
    const v = await inspect(page);
    if (!v || v.over || done(v)) return;
    if (v.ready) await page.keyboard.press(key);
    throw new Error('아직');
  }).toPass({ intervals: [120], timeout: 15_000 });
}

test('방향키로 세 번 들어갔다 나오면 딴 것이 창고에 들어온다', async ({ page }) => {
  await begin(page);
  for (let left = 3; left > 0; left--) {
    await pressUntil(page, 'Space', (v) => v.row >= 1);
    await pressUntil(page, 'ArrowDown', (v) => v.row >= 2);
    await pressUntil(page, 'ArrowUp', (v) => v.divesLeft < left);
  }
  await expect(page.getByTestId('round-summary')).toBeVisible();
  await expect(page.getByTestId('round-deepest')).toContainText('칸');
  await closeRound(page);
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.clock.hour).toBe(10);
  expect(s.stats['rounds.job.dive']).toBe(1);
});

test('손가락: 스틱으로 내려가고 단추로 들어간다', async ({ page, isMobile }) => {
  test.skip(!isMobile, '터치 전용');
  await begin(page);
  const v = (await inspect(page))!;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const at = (p: { x: number; y: number }) => ({
    x: box.x + (p.x * box.width) / 360,
    y: box.y + (p.y * box.height) / 640,
  });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [at(p)] : [] });
  await touch('touchStart', v.dig);
  await touch('touchEnd');
  await expect.poll(async () => (await inspect(page))?.row).toBe(1);
  await touch('touchStart', v.stick);
  await touch('touchMove', { x: v.stick.x, y: v.stick.y + 38 });
  await expect.poll(async () => (await inspect(page))!.row).toBeGreaterThanOrEqual(3);
  await touch('touchMove', { x: v.stick.x, y: v.stick.y - 60 });
  await expect.poll(async () => (await inspect(page))!.divesLeft).toBe(2);
  await touch('touchEnd');
});
