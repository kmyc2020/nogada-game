import { expect, test, type Page } from '@playwright/test';
import type { CarryPlan } from '../../src/core/jobs/carry';
import { gameState, waitForMinigame } from './helpers';

interface View {
  phase: string;
  t: number;
  support: number;
  off: number;
  boxes: number;
}

const inspect = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<View | null>;

async function startCarry(page: Page) {
  await page.goto('./?test=1#/work');
  await expect(page.getByTestId('job-carry')).toBeVisible();
  const before = await gameState(page);
  await page.getByTestId('carry-start').click();
  await waitForMinigame(page, 'job.carry');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as CarryPlan;
  const box = await page.locator('.stage__canvas').boundingBox();
  if (!box) throw new Error('스테이지가 없습니다');
  return { plan, box, before, scale: box.width / 360 };
}

/**
 * 받치는 사람 흉내: 짐이 기운 만큼 반대쪽으로 민다(M2-13).
 * move(dxPx)로 실제 포인터를 움직이고, 길 끝에 닿을 때까지 되풀이한다.
 */
async function balanceUntilDone(
  page: Page,
  plan: CarryPlan,
  scale: number,
  move: (dxPx: number) => Promise<void>,
) {
  for (let k = 0; k < 5000; k++) {
    const v = await inspect(page);
    if (!v || v.phase === 'over') break;
    if (v.phase !== 'walking') {
      await page.waitForTimeout(30);
      continue;
    }
    // 기운 만큼 반대쪽으로 민다(rad → 논리 px → 화면 px)
    const px = (-v.off / plan.physics.pointerSensitivity) * scale;
    await move(Math.max(-30, Math.min(30, px)));
  }
}

async function expectPaid(page: Page, before: { player: { money: number } }) {
  await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId('round-summary')).toBeVisible();
  await expect(page.getByTestId('round-delivered')).toBeVisible();
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.stats['rounds.job.carry']).toBe(1);
  expect(s.stats['carried.boxes']).toBeGreaterThan(0);
  expect(s.player.money).toBeGreaterThan(before.player.money);
  expect(s.player.money - before.player.money).toBe(s.stats['earned.job.carry']);
}

test('마우스: 클릭으로 출발하고 마우스를 기운 반대쪽으로 움직여 민다 → 품삯을 받는다', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '마우스는 desktop');
  test.setTimeout(90_000);
  const { plan, box, before, scale } = await startCarry(page);
  let x = box.x + box.width / 2;
  const y = box.y + box.height * 0.6;
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await expect.poll(async () => (await inspect(page))?.phase).toBe('walking');
  await balanceUntilDone(page, plan, scale, async (dx) => {
    // 판 밖으로 나가지 않게: 가장자리에 닿으면 판 밖을 거쳐 가운데로 돌아온다(그 사이는 세지 않는다)
    const next = x + dx;
    if (next < box.x + 10 || next > box.x + box.width - 10) {
      await page.mouse.move(box.x - 20, y);
      x = box.x + box.width / 2;
      await page.mouse.move(x, y);
      return;
    }
    x = next;
    await page.mouse.move(x, y);
  });
  await expectPaid(page, before);
});

test('키보드: Space로 출발, ←·→로 그쪽으로 밀고, 중간에 끝내면 품삯이 없다', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '키보드는 desktop');
  const { before } = await startCarry(page);
  await page.keyboard.press(' ');
  await expect.poll(async () => (await inspect(page))?.phase).toBe('walking');
  // → 를 누르면 짐을 오른쪽으로 민다 = 받침은 왼쪽으로(물리 내부 값)
  const s0 = (await inspect(page))!.support;
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(250);
  await page.keyboard.up('ArrowRight');
  await expect.poll(async () => (await inspect(page))!.support).toBeLessThan(s0 - 0.05);
  const s1 = (await inspect(page))!.support;
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(250);
  await page.keyboard.up('ArrowLeft');
  await expect.poll(async () => (await inspect(page))!.support).toBeGreaterThan(s1 + 0.05);
  // Esc → 일시정지 → 지금 끝내기
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '지금 끝내기' }).click();
  await expect(page.getByTestId('play')).toHaveCount(0);
  await expect(page.getByTestId('round-delivered')).toContainText('0 /');
  const s = await gameState(page);
  expect(s.player.money).toBe(before.player.money);
  expect(s.clock.hour).toBe(before.clock.hour + 1);
});

test('터치: 화면을 누르면 출발하고, 아무 곳에서 기운 반대쪽으로 끌어 민다 → 품삯을 받는다', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'desktop', '터치는 mobile·small');
  test.skip(info.project.name === 'small', '긴 판은 mobile 하나로 확인');
  test.setTimeout(90_000);
  const { plan, box, before, scale } = await startCarry(page);
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + box.height * 0.6;
  let x = box.x + box.width / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await expect.poll(async () => (await inspect(page))?.phase).toBe('walking');
  await balanceUntilDone(page, plan, scale, async (dx) => {
    const next = x + dx;
    if (next < box.x + 10 || next > box.x + box.width - 10) {
      // 손가락을 떼고 가운데에서 다시 끈다(상대 이동이라 받침은 그대로)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      x = box.x + box.width / 2;
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      return;
    }
    x = next;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expectPaid(page, before);
});
