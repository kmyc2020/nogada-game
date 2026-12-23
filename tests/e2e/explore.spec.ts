/** M5-03·04: 대장간에서 장비를 갖추고, 산길을 걸어 탐험한다 */
import { expect, test } from '@playwright/test';
import type { ExploreResult } from '../../src/core/jobs/explore';
import type { ExploreSetup } from '../../src/minigames/explore';
import { exploreView as view, readyToExplore as ready, walkTo } from './exploreDriver';
import { backToVillage, gameState, setup, visit, waitForMinigame } from './helpers';

test('마을 문은 좌판상부터 열리고, 무기가 없으면 떠날 수 없다', async ({ page }) => {
  await visit(page, 'place.trail');
  await expect(page.getByTestId('trail-locked')).toContainText('좌판상');
  await ready(page, { armed: false });
  await expect(page.getByTestId('trail-block')).toContainText('대장간');
  await expect(page.getByTestId('field-go')).toBeDisabled();
});

test('대장간에서 무기와 갑옷을 사고 두드려 강화한다', async ({ page }) => {
  await ready(page, {
    armed: false,
    items: [
      ['ore.coal', 9],
      ['loot.spine', 3],
      ['loot.fur', 3],
    ],
  });
  await visit(page, 'place.smith');
  await page.getByTestId('gear-tool.weapon.club1').click();
  await page.getByTestId('gear-buy').click();
  await expect(page.getByTestId('say')).toContainText('참나무 방망이');
  await expect(page.getByTestId('gear-plus')).toHaveText('0/5');
  await page.getByTestId('gear-upgrade').click();
  await expect(page.getByTestId('gear-plus')).toHaveText('1/5');
  await expect(page.getByTestId('gear-power')).toContainText('10.6');
  await page.getByTestId('tab-slot.armor').click();
  await page.getByTestId('gear-buy').click();
  await expect(page.getByTestId('gear-power')).toContainText('60');
  const s = await gameState(page);
  expect(s.gear.plus).toEqual({ 'tool.weapon.club1': 1 });
  expect(s.tools.equipped).toMatchObject({
    'slot.weapon': 'tool.weapon.club1',
    'slot.armor': 'tool.armor.vest1',
  });
});

test('걸어서 길목을 지나 덤불을 두드리고, 팻말로 마을에 돌아온다', async ({ page }) => {
  await ready(page, { grotto: true });
  await expect(page.getByTestId('trail-weapon')).toContainText('무딘 칼');
  // 주먹밥 넷이 저절로 담겨 있고, 누르면 뺀다
  await page.getByTestId('pack-3').click();
  await expect(page.getByTestId('pack-3')).toBeDisabled();
  await page.getByTestId('trail-start').click();
  await waitForMinigame(page, 'job.explore');
  expect((await view(page)).foods).toBe(3);

  // 이 저장의 첫 갈림길에 줍는 길이 없으면 싸우는 길로 들어가 싸움이 이어지는 것만 본다
  const first = await view(page);
  expect(first.exits.length).toBeGreaterThanOrEqual(2);
  const gather = first.exits.find((e) => e.kind === 'gather');
  const exit = gather ?? first.exits.find((e) => e.kind === 'fight')!;
  await walkTo(page, async () => {
    const v = await view(page);
    if (v.stage > 0) return null;
    // 길목 밑으로 옆걸음한 뒤 올라간다
    return Math.abs(v.me.x - exit.x) > 14 ? { x: exit.x, y: v.me.y } : exit;
  });
  if (gather) {
    await expect.poll(async () => (await view(page)).phase).toBe('walk');
    const node = async () => {
      const v = await view(page);
      if (v.nodes.some((n) => n.taken)) return null;
      const [near] = [...v.nodes].sort(
        (a, b) => Math.hypot(a.x - v.me.x, a.y - v.me.y) - Math.hypot(b.x - v.me.x, b.y - v.me.y),
      );
      if (Math.hypot(near!.x - v.me.x, near!.y - v.me.y) < 60) await page.keyboard.press('Space');
      return near!;
    };
    await walkTo(page, node);
    await walkTo(page, async () => {
      const v = await view(page);
      return Math.hypot(v.me.x - v.home.x, v.me.y - v.home.y) < 30 ? null : v.home;
    });
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('round-trip')).toContainText('무사히');
    await expect(page.getByTestId('round-items').locator('li').first()).toBeVisible();
    await page.getByTestId('round-close').click();
    const s = await gameState(page);
    expect(s.explore['trail.grotto']).toMatchObject({ trips: 1, best: 1 });
    await expect(page.getByTestId('start-deep')).toBeVisible();
  } else await expect.poll(async () => (await view(page)).phase).toBe('fight');
});

test('우두머리를 이기면 길이 뚫리고, 지면 그날이 끝나지만 잃는 것은 없다', async ({ page }) => {
  await ready(page, { grotto: true });
  const trip = async (make: (plan: ExploreSetup['plan']) => ExploreResult) => {
    await page.getByTestId('trail-start').click();
    await waitForMinigame(page, 'job.explore');
    const { plan } = (await page.evaluate(() =>
      window.__nogadaTest!.minigame.plan(),
    )) as ExploreSetup;
    await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), make(plan));
    await expect(page.getByTestId('round-summary')).toBeVisible();
  };
  await trip((plan) => ({
    start: 0,
    path: plan.stages.map(() => 0),
    done: plan.stages.map(([p]) =>
      p!.kind === 'gather' ? p!.nodes.map((_, i) => i) : p!.kind === 'meet' ? [] : [0],
    ),
    used: [{ itemId: 'supply.riceball', qty: 2 }],
    gifts: [],
    outcome: 'won',
  }));
  await expect(page.getByTestId('round-cheer').first()).toContainText('섬으로 가는 물길');
  await expect(page.getByTestId('round-items')).toContainText('이무기 비늘');
  await page.getByTestId('round-close').click();
  await expect(page.getByTestId('trail-boss')).toContainText('1번');
  const before = await gameState(page);
  await trip((plan) => {
    const at = plan.stages[0]!.findIndex((p) => p.kind === 'fight');
    return {
      start: 0,
      path: [Math.max(0, at)],
      done: [[]],
      used: [],
      gifts: [],
      outcome: at < 0 ? 'home' : 'lost',
    };
  });
  await page.getByTestId('round-close').click();
  const after = await gameState(page);
  expect(after.tools).toEqual(before.tools);
  expect(after.inventory).toEqual(before.inventory);
  expect(after.player.money).toBe(before.player.money);
  await backToVillage(page);
});

test('우두머리에게 지면 다음번에는 지쳐 있다고 알려 준다', async ({ page }) => {
  await ready(page, { grotto: true });
  await expect(page.getByTestId('trail-tired')).toHaveCount(0);
  await page.getByTestId('trail-start').click();
  await waitForMinigame(page, 'job.explore');
  await page.evaluate(() => {
    const { plan } = window.__nogadaTest!.minigame.plan() as unknown as ExploreSetup;
    window.__nogadaTest!.minigame.finish({
      start: 0,
      path: plan.stages.map(() => 0),
      done: plan.stages.map(([p]) => (p!.kind === 'fight' ? [0] : [])),
      used: [],
      gifts: [],
      outcome: 'lost',
    });
  });
  await expect(page.getByTestId('round-summary')).toContainText('우두머리도 지쳤습니다');
  await page.getByTestId('round-close').click();
  expect((await gameState(page)).explore['trail.grotto']).toMatchObject({ tired: 1, wins: 0 });
  await expect(page.getByTestId('trail-tired')).toContainText('6% 약합니다');
});

test('판 도중 새로고침해도 같은 산길을 이어 할 수 있다', async ({ page }) => {
  await ready(page, { grotto: true });
  await page.getByTestId('trail-start').click();
  await waitForMinigame(page, 'job.explore');
  const plan = () => page.evaluate(() => window.__nogadaTest!.minigame.plan());
  const before = await plan();
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await page.getByTestId('job-pending').getByRole('button').first().click();
  await waitForMinigame(page, 'job.explore');
  expect(await plan()).toEqual(before);
});

test('물길 바위굴은 큰상인부터 들어가고, 이무기를 이기면 물길이 열린다', async ({ page }) => {
  await ready(page, { items: [['supply.herbtea', 4]] });
  await visit(page, 'place.hall');
  await setup(page, { gradeId: 'grade.g4' });
  await expect(page.getByTestId('requirements')).toContainText("'안개 두꺼비' 쫓아내기");
  await expect(page.getByTestId('next-unlocks')).toContainText('물길 바위굴');
  await visit(page, 'place.grotto');
  await expect(page.getByTestId('trail-locked')).toContainText('큰상인');
  await setup(page, { gradeId: 'grade.g5' });
  await expect(page.getByTestId('trail-boss')).toContainText('여울 이무기');
  await page.getByTestId('trail-start').click();
  await waitForMinigame(page, 'job.explore');
  await page.evaluate(() => {
    const { plan } = window.__nogadaTest!.minigame.plan() as unknown as ExploreSetup;
    window.__nogadaTest!.minigame.finish({
      start: 0,
      path: plan.stages.map(() => 0),
      done: plan.stages.map(([p]) => (p!.kind === 'gather' ? p!.nodes.map((_, i) => i) : [0])),
      used: [],
      gifts: [],
      outcome: 'won',
    });
  });
  await expect(page.getByTestId('round-items')).toContainText('이무기 비늘');
  await expect(page.getByTestId('round-cheer').first()).toContainText('섬으로 가는 물길');
});
