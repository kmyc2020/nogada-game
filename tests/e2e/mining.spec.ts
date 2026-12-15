import { expect, test, type Page } from '@playwright/test';
import { hitsNeeded, type MiningPlan } from '../../src/core/jobs/mining';
import type { MiningLayout } from '../../src/minigames/mining';
import { gameState, waitForMinigame } from './helpers';

interface View {
  phase: string;
  strokesLeft: number;
  collected: number;
  kept: number;
  hits: number;
  marks: number[];
  markMode: boolean;
  cursor: number;
  rockfall: boolean;
  layout: MiningLayout;
}

const inspect = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<View | null>;

async function startMining(page: Page) {
  await page.goto('./?test=1#/work');
  await expect(page.getByTestId('job-mining')).toBeVisible();
  await page.getByTestId('mining-start').click();
  await waitForMinigame(page, 'job.mining');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as MiningPlan;
  const view = (await inspect(page))!;
  const box = await page.locator('.stage__canvas').boundingBox();
  if (!box) throw new Error('스테이지가 없습니다');
  const sx = box.width / 360;
  const sy = box.height / 640;
  /** 논리 좌표 → 화면 좌표 */
  const toPage = (x: number, y: number) => ({ x: box.x + x * sx, y: box.y + y * sy });
  const cell = (i: number) => {
    const { x0, y0, cell: size, gap } = view.layout;
    return toPage(
      x0 + (i % plan.size) * (size + gap) + size / 2,
      y0 + Math.floor(i / plan.size) * (size + gap) + size / 2,
    );
  };
  const button = (r: { x: number; y: number; w: number; h: number }) =>
    toPage(r.x + r.w / 2, r.y + r.h / 2);
  const ores = plan.cells.flatMap((c, i) => (c.ore ? [i] : []));
  const crack = plan.cells.findIndex((c) => c.cracked);
  return { plan, view, cell, button, ores, crack };
}

async function touch(page: Page, p: { x: number; y: number }, holdMs = 60) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
  await page.waitForTimeout(holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function expectRoundDone(page: Page) {
  await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('round-summary')).toBeVisible();
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.clock.hour).toBe(9);
  expect(s.stats['rounds.job.mining']).toBe(1);
  return s;
}

test('마우스: 클릭으로 파고 오른쪽 클릭으로 표시한다 → 광석을 캐서 장터에 판다', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '마우스는 desktop');
  const { plan, cell, ores, crack } = await startMining(page);
  // 금 간 돌을 오른쪽 클릭으로 표시하면, 실수로 눌러도 파지 않는다
  await page.mouse.click(cell(crack).x, cell(crack).y, { button: 'right' });
  await expect.poll(async () => (await inspect(page))?.marks).toEqual([crack]);
  await page.mouse.click(cell(crack).x, cell(crack).y);
  await expect.poll(async () => (await inspect(page))?.hits).toBe(0);
  // 광석 돌을 모두 친다(단단한 돌은 여러 번)
  let strokes = 0;
  for (const i of ores) {
    for (let k = 0; k < hitsNeeded(plan, i) && strokes < plan.strokes; k++, strokes++) {
      const v = await inspect(page);
      if (!v || v.phase !== 'digging') break;
      await page.mouse.click(cell(i).x, cell(i).y);
      await expect.poll(async () => (await inspect(page))?.hits ?? strokes + 1).toBe(strokes + 1);
    }
  }
  const s = await expectRoundDone(page);
  const mined = Object.entries(s.stats).filter(([k]) => k.startsWith('mined.'));
  expect(mined.reduce((n, [, v]) => n + v, 0)).toBeGreaterThanOrEqual(1);
  await expect(page.getByTestId('round-strokes')).toContainText(`/ ${plan.strokes}번`);
  await expect(page.getByTestId('round-rockfall')).toHaveCount(0);

  // 캔 광석은 장터에서 팔 수 있다(썩지 않음)
  const firstOre = mined[0]![0].slice('mined.'.length);
  const name = plan.ores.find((o) => o.itemId === firstOre)!.name;
  await page.getByTestId('nav-market').click();
  await expect(page.getByTestId('sell-list')).toContainText(name);
});

test('키보드: 방향키로 고르고 F로 표시, Space로 판다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '키보드는 desktop');
  const { plan, ores } = await startMining(page);
  const target = ores[0]!;
  const start = (await inspect(page))!.cursor;
  const dx = (target % plan.size) - (start % plan.size);
  const dy = Math.floor(target / plan.size) - Math.floor(start / plan.size);
  for (let k = 0; k < Math.abs(dx); k++)
    await page.keyboard.press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
  for (let k = 0; k < Math.abs(dy); k++)
    await page.keyboard.press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
  await expect.poll(async () => (await inspect(page))?.cursor).toBe(target);
  await page.keyboard.press('f');
  await expect.poll(async () => (await inspect(page))?.marks).toEqual([target]);
  await page.keyboard.press('f');
  await expect.poll(async () => (await inspect(page))?.marks).toEqual([]);
  for (let k = 0; k < hitsNeeded(plan, target); k++) {
    await page.keyboard.press(' ');
    await expect.poll(async () => (await inspect(page))?.hits).toBe(k + 1);
  }
  await expect.poll(async () => (await inspect(page))?.collected).toBe(1);
});

test('터치: 누르면 파고, 길게 누르기와 표시 모드로 표시한다', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', '터치는 mobile·small');
  const { plan, view, cell, button, ores, crack } = await startMining(page);
  // 길게 누르기로 표시 → 다시 길게 눌러 풀기
  await touch(page, cell(crack), 800);
  await expect.poll(async () => (await inspect(page))?.marks).toEqual([crack]);
  await touch(page, cell(crack));
  await expect.poll(async () => (await inspect(page))?.hits).toBe(0);
  // 표시 모드: 누르면 표시·해제
  await touch(page, button(view.layout.markButton));
  await expect.poll(async () => (await inspect(page))?.markMode).toBe(true);
  await touch(page, cell(crack));
  await expect.poll(async () => (await inspect(page))?.marks).toEqual([]);
  await touch(page, button(view.layout.markButton));
  await expect.poll(async () => (await inspect(page))?.markMode).toBe(false);
  // 광석 한 개를 캔다
  const target = ores[0]!;
  for (let k = 0; k < hitsNeeded(plan, target); k++) {
    await touch(page, cell(target));
    await expect.poll(async () => (await inspect(page))?.hits).toBe(k + 1);
  }
  await expect.poll(async () => (await inspect(page))?.collected).toBe(1);
  // 그만 캐기: 두 번 눌러 끝낸다
  await touch(page, button(view.layout.quitButton));
  await touch(page, button(view.layout.quitButton));
  await expectRoundDone(page);
  await expect(page.getByTestId('round-items')).toBeVisible();
});

test('금 간 돌을 치면 낙석으로 판이 끝나고 결과에 낙석이 나온다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '마우스 한 장치로 충분');
  const { plan, cell, ores, crack } = await startMining(page);
  const a = ores[0]!;
  for (let k = 0; k < hitsNeeded(plan, a); k++) {
    await page.mouse.click(cell(a).x, cell(a).y);
    await expect.poll(async () => (await inspect(page))?.hits).toBe(k + 1);
  }
  await page.mouse.click(cell(crack).x, cell(crack).y);
  await expect.poll(async () => (await inspect(page))?.rockfall).toBe(true);
  await expectRoundDone(page);
  await expect(page.getByTestId('round-rockfall')).toBeVisible();
});

test('새로고침으로 끊긴 광맥 판은 같은 판으로 다시 시작한다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '화면 크기와 무관');
  const { plan } = await startMining(page);
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await expect(page.getByTestId('job-pending')).toBeVisible();
  await expect(page.getByTestId('mining-start')).toBeDisabled();
  await page.getByRole('button', { name: '다시 시작' }).click();
  await waitForMinigame(page, 'job.mining');
  const again = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as MiningPlan;
  expect(again.cells).toEqual(plan.cells);
});
