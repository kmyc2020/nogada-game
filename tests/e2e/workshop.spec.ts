import { expect, test } from '@playwright/test';
import { gameState } from './helpers';

// 공방(M3-04·05): 설비를 사고 재료를 갖춰 한 판 — 실제 마우스·터치로 손질 버튼을 눌러 가공품을 받는다

interface View {
  phase: string;
  turn: number;
  turns: number;
  layout: { buttons: { x: number; y: number; w: number; h: number }[] };
}

test('설비가 없으면 레시피가 잠겨 있고, 사서 재료가 있으면 한 판으로 가공품을 만든다', async ({
  page,
}, info) => {
  await page.goto('./?test=1#/work');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g3';
    s.player.money = 50_000;
    s.inventory.push({ itemId: 'fish.mackerel', qty: 4, age: 0, quality: 0 });
    api.replaceState(s);
  });
  const card = page.getByTestId('job-workshop');
  await expect(card).toBeVisible();
  await expect(page.getByTestId('recipe-recipe.dried_mackerel')).toBeDisabled();
  await expect(card).toContainText('건조대 설비가 없습니다');
  await page.evaluate(() =>
    window.__nogadaTest!.dispatch({ type: 'tool/buy', toolId: 'tool.rack.bamboo', equip: true }),
  );
  await expect(page.getByTestId('recipe-recipe.dried_mackerel')).toBeEnabled();
  await page.getByTestId('recipe-recipe.dried_mackerel').check();
  await page.getByTestId('workshop-start').click();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active()))
    .toBe('job.workshop');
  const inspect = () =>
    page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as Promise<View | null>;
  const box = (await page.locator('.stage__canvas').boundingBox())!;
  const cdp = info.project.name !== 'desktop' ? await page.context().newCDPSession(page) : null;
  const v0 = (await inspect())!;
  for (let k = 0; k < v0.turns; k++) {
    const r = v0.layout.buttons[k % 3]!;
    const p = {
      x: box.x + ((r.x + r.w / 2) * box.width) / 360,
      y: box.y + ((r.y + r.h / 2) * box.height) / 640,
    };
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else await page.mouse.click(p.x, p.y);
    await expect.poll(async () => (await inspect())?.turn ?? 99).toBe(k + 1);
  }
  await expect(page.getByTestId('play')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('round-quality')).toBeVisible();
  const s = await gameState(page);
  expect(s.jobs.active).toBeNull();
  expect(s.inventory.find((l) => l.itemId === 'fish.mackerel')).toBeUndefined();
  expect(
    s.inventory.filter((l) => l.itemId === 'craft.dried_mackerel').reduce((n, l) => n + l.qty, 0),
  ).toBe(2);
});
