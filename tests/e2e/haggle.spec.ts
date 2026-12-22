import { expect, test, type Page } from '@playwright/test';
import type { HaggleSetup } from '../../src/minigames/haggle';
import { gameState, visit, waitForMinigame } from './helpers';

interface View {
  phase: string;
  moves: number;
  shown: number;
  price: number;
  money: number;
  status: string | null;
  counter: number | null;
  marketPrice: number;
}

type Point = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };

/** 장면 배치(src/minigames/haggle HAGGLE_LAYOUT과 같다) */
const L = {
  slider: { x: 62, y: 446, w: 236, h: 44 },
  minus: { x: 8, y: 446, w: 48, h: 44 },
  plus: { x: 304, y: 446, w: 48, h: 44 },
  offer: { x: 12, y: 508, w: 164, h: 52 },
  accept: { x: 184, y: 508, w: 164, h: 52 },
  pass: { x: 12, y: 572, w: 120, h: 44 },
  next: { x: 60, y: 508, w: 240, h: 52 },
};

const inspect = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<View | null>;

/** 흥정 기록이 n개가 될 때까지 기다린 뒤 장면 상태(입력은 다음 프레임에 처리된다) */
async function afterMoves(page: Page, n: number): Promise<View> {
  await expect.poll(async () => (await inspect(page))?.moves).toBe(n);
  return (await inspect(page))!;
}

async function setupG2(page: Page) {
  await visit(page, 'place.stall');
  await page.evaluate(() => {
    const t = window.__nogadaTest!;
    t.dispatch({ type: 'debug/set-grade', gradeId: 'grade.g2' });
    t.dispatch({
      type: 'debug/grant',
      items: [
        { itemId: 'fish.rockfish', qty: 6 },
        { itemId: 'ore.iron', qty: 8 },
        { itemId: 'gem.amethyst', qty: 2 },
        { itemId: 'fish.goby', qty: 5 },
      ],
    });
  });
  await expect(page.getByTestId('job-haggle')).toBeVisible();
}

async function startHaggle(page: Page) {
  await page.getByTestId('haggle-start').click();
  await waitForMinigame(page, 'job.haggle');
  const setup = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as HaggleSetup;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const sx = box.width / 360;
  const sy = box.height / 640;
  const at = (r: Rect): Point => ({
    x: box.x + (r.x + r.w / 2) * sx,
    y: box.y + (r.y + r.h / 2) * sy,
  });
  const toPage = (x: number, y: number): Point => ({ x: box.x + x * sx, y: box.y + y * sy });
  return { setup, at, toPage };
}

async function touch(page: Page, p: Point) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  await page.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function touchDrag(page: Page, from: Point, to: Point) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let k = 1; k <= 8; k++) {
    const p = { x: from.x + ((to.x - from.x) * k) / 8, y: from.y + ((to.y - from.y) * k) / 8 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
    await page.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function expectSold(page: Page, before: { player: { money: number } }) {
  await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId('round-summary')).toBeVisible();
  await expect(page.getByTestId('round-customers')).toBeVisible();
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.stats['rounds.job.haggle']).toBe(1);
  expect(s.player.money - before.player.money).toBe(s.stats['earned.job.haggle'] ?? 0);
  return s;
}

test('진열을 바꾸고, 슬라이더·버튼으로 값을 불러 되부른 값을 받으며 끝까지 판다', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'small', '터치는 mobile로 확인');
  test.setTimeout(60_000);
  const isTouch = info.project.name !== 'desktop';
  const press = (p: Point) => (isTouch ? touch(page, p) : page.mouse.click(p.x, p.y));
  await setupG2(page);
  // 기본 진열은 값나가는 3가지: 자수정을 빼고 망둥어를 넣는다
  await expect(page.getByTestId('display-gem.amethyst-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('display-fish.goby-0')).toBeDisabled();
  await page.getByTestId('display-gem.amethyst-0').click();
  await page.getByTestId('display-fish.goby-0').click();
  await expect(page.getByTestId('display-fish.goby-0')).toHaveAttribute('aria-pressed', 'true');
  const before = await gameState(page);
  const { setup, at, toPage } = await startHaggle(page);
  expect(setup.display.map((d) => d.itemId).sort()).toEqual(
    ['fish.goby', 'fish.rockfish', 'ore.iron'].sort(),
  );

  // 첫 손님: 슬라이더를 오른쪽 끝까지 끌어 비싸게 부른다 → 되부른 값을 받는다
  const s = L.slider;
  const from = toPage(s.x + s.w / 2, s.y + s.h / 2);
  const to = toPage(s.x + s.w + 30, s.y + s.h / 2);
  const v0 = (await inspect(page))!;
  if (isTouch) await touchDrag(page, from, to);
  else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
  }
  await expect.poll(async () => (await inspect(page))!.price).toBeGreaterThan(v0.price);
  const high = (await inspect(page))!.price;
  await press(at(L.minus));
  await expect.poll(async () => (await inspect(page))!.price).toBe(high - 1);
  await press(at(L.offer));
  const v1 = await afterMoves(page, 1);
  if (v1.status === 'bargain') {
    expect(v1.counter).not.toBeNull();
    await press(at(L.accept));
    await expect.poll(async () => (await inspect(page))!.status).toBe('sold');
    expect((await inspect(page))!.money).toBe(v1.counter! * (await qtyOf(page)));
  }

  // 나머지 손님: 처음 값으로 부르고, 되부르면 받고, 끝나면 다음
  for (let k = 0; k < 60; k++) {
    const v = await inspect(page);
    if (!v) break;
    if (v.phase === 'bargain') {
      await press(at(v.counter !== null ? L.accept : L.offer));
    } else {
      await press(at(L.next));
    }
    // 눌린 것이 처리될 때까지(판이 끝나 장면이 닫혀도 된다)
    const key = (x: View | null) => (x ? `${x.moves}/${x.shown}/${x.phase}` : 'closed');
    await expect.poll(async () => key(await inspect(page))).not.toBe(key(v));
  }
  const after = await expectSold(page, before);
  const sold =
    before.inventory.reduce((n, l) => n + l.qty, 0) -
    after.inventory.reduce((n, l) => n + l.qty, 0);
  expect(sold).toBeGreaterThan(0);
  // 진열하지 않은 자수정은 그대로
  expect(after.inventory.find((l) => l.itemId === 'gem.amethyst')?.qty).toBe(2);
});

async function qtyOf(page: Page): Promise<number> {
  return ((await page.evaluate(() => window.__nogadaTest!.minigame.inspect())) as { qty: number })
    .qty;
}

test('키보드: ↑로 올려 Enter로 부르고, F로 받고, B로 보내고, Enter로 다음', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '키보드는 desktop');
  await setupG2(page);
  const before = await gameState(page);
  await startHaggle(page);
  const v0 = (await inspect(page))!;
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await inspect(page))!.price).toBeGreaterThan(v0.price + 1);
  await page.keyboard.press('Enter');
  const v1 = await afterMoves(page, 1);
  if (v1.status === 'bargain' && v1.counter !== null) {
    await page.keyboard.press('f');
    await expect.poll(async () => (await inspect(page))!.status).toBe('sold');
  }
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await inspect(page))!.shown).toBe(1);
  if ((await inspect(page))!.phase === 'bargain') {
    await page.keyboard.press('b');
    await expect.poll(async () => (await inspect(page))!.status).toBe('passed');
  }
  for (let k = 0; k < 40; k++) {
    if (!(await inspect(page))) break;
    await page.keyboard.press('Enter');
    await page.waitForTimeout(30);
  }
  const after = await expectSold(page, before);
  expect(after.stats['haggle.customers']).toBeGreaterThan(0);
});

test('새로고침으로 끊긴 흥정 판은 같은 진열로 다시 시작한다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '한 장치로 충분');
  await setupG2(page);
  await page.getByTestId('display-gem.amethyst-0').click();
  const { setup } = await startHaggle(page);
  await page.reload();
  await expect(page.getByTestId('job-pending')).toBeVisible();
  await page.getByRole('button', { name: '다시 시작' }).click();
  await waitForMinigame(page, 'job.haggle');
  const again = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as HaggleSetup;
  expect(again.display).toEqual(setup.display);
  expect(again.plan.customers).toEqual(setup.plan.customers);
});
