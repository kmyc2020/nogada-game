/** M8-08a: 마을 문을 걸어 나가 대숲을 돌아다니고 돌아온다 */
import { expect, test, type Page } from '@playwright/test';
import { readyToExplore } from './exploreDriver';
import { calm, FIELD, fieldView as view, tapGround, walkNear } from './fieldDriver';
import { closeReport, gameState, setup, visit, waitForMinigame } from './helpers';

async function goOut(page: Page) {
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, FIELD);
}

/** 아래 길목으로 걸어 나가 마을로 돌아온다 */
async function walkHome(page: Page) {
  await walkNear(page, { x: 480, y: 1440 }, 85);
  await page.keyboard.down('ArrowDown');
  await expect(page.getByTestId('round-summary')).toBeVisible();
  await page.keyboard.up('ArrowDown');
}

test('마을 문을 나서 줍고, 새로고침해도 이어지고, 걸어서 돌아온다', async ({ page }) => {
  await readyToExplore(page);
  await expect(page.getByTestId('trail-weapon')).toContainText('무딘 칼');
  await goOut(page);
  expect((await gameState(page)).fields.out?.belt).toHaveLength(4);
  await calm(page);
  const { me, nodes } = await view(page);
  const far = (n: { x: number; y: number }) => Math.hypot(n.x - me.x, n.y - me.y);
  // 지도 맨 아래 것은 작은 화면에서 공격 단추 밑에 깔려 눌리지 않는다
  const node = nodes.filter((n) => n.y < 1270).sort((a, b) => far(a) - far(b))[0]!;
  await walkNear(page, node, 120);
  // 덤불을 누르면 다가가서 알아서 줍는다
  const got = async () => Object.keys((await gameState(page)).fields.out!.bag).length;
  await expect(async () => {
    if ((await got()) === 0) await tapGround(page, node);
    expect(await got()).toBeGreaterThan(0);
  }).toPass({ intervals: [900], timeout: 15_000 });
  const { bag } = (await gameState(page)).fields.out!;
  await walkHome(page);
  await expect(page.getByTestId('round-items').locator('li').first()).toBeVisible();
  await page.getByTestId('round-close').click();
  const s = await gameState(page);
  expect(s.fields.out).toBeNull();
  expect(s.explore['trail.backhill']).toMatchObject({ trips: 1 });
  for (const [id, qty] of Object.entries(bag))
    expect(
      s.inventory.filter((l) => l.itemId === id).reduce((n, l) => n + l.qty, 0),
    ).toBeGreaterThanOrEqual(qty);
});

test('돌문 우두머리를 이기고 돌아오면 고갯길이 뚫린다', async ({ page }) => {
  await readyToExplore(page);
  await goOut(page);
  // 아직 못 이긴 우두머리는 문을 두드리면 버릇부터 알려 준다
  await calm(page);
  await walkNear(page, { x: 172, y: 650 }, 45);
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('boss-tips').locator('li')).toHaveCount(3);
  await page.getByTestId('peek-back').click();
  expect((await view(page)).phase).toBe('walk');
  // 창이 닫히고 장면이 다시 움직인 뒤라야 글쇠를 받는다
  await expect(async () => {
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('peek-go')).toBeVisible({ timeout: 300 });
  }).toPass({ timeout: 5_000 });
  await page.getByTestId('peek-go').click();
  await expect.poll(async () => (await view(page)).phase).toBe('fight');
  await calm(page);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const { hp } = api.getState().fields.out!;
    const result = { outcome: 'won', hp: hp - 10, ate: 1, bombs: 0 } as const;
    api.dispatch({ type: 'field/door', door: 'door.boar', result });
  });
  await calm(page);
  await walkHome(page);
  await expect(page.getByTestId('round-cheer').first()).toContainText('고갯길');
  await expect(page.getByTestId('round-items')).toContainText('엄니 조각');
  await page.getByTestId('round-close').click();
  // 숲에서 다시 연 뒤에도 마을 문 앞에 돌아와 선다
  await expect(page.getByTestId('enter')).toHaveAttribute('aria-label', /뒷산 샛길/);
  // 다시 오는 날이 마을 문에 적혀 있다
  await visit(page, 'place.trail');
  await expect(page.getByTestId('door-door.boar')).toBeVisible();
  expect((await gameState(page)).explore['trail.backhill']).toMatchObject({ wins: 1 });
});

test('대숲에서 강아지에게 먹이를 줘서 친해지면 따라온다', async ({ page }) => {
  await readyToExplore(page);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.pets.gifts = { 'pet.puppy': 1 };
    api.replaceState(s);
  });
  await expect(page.getByTestId('trail-meets').locator('[data-ready="true"]')).toHaveCount(1);
  await goOut(page);
  await calm(page);
  await walkNear(page, { x: 590, y: 1150 }, 50);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await view(page)).pet).toBe('pet.puppy');
  await walkHome(page);
  await expect(page.getByTestId('round-cheer').first()).toContainText('친구');
  await page.getByTestId('round-close').click();
  expect((await gameState(page)).pets).toMatchObject({
    with: [1],
    owned: [{ no: 1, kind: 'pet.puppy' }],
    gifts: { 'pet.puppy': 2 },
  });
});

test('날이 저물면 야영하고, 다음 날 귀환 주문서로 돌아온다', async ({ page }) => {
  await readyToExplore(page, {
    items: [
      ['supply.riceball', 5],
      ['supply.homeward', 1],
    ],
  });
  await goOut(page);
  const day = (await gameState(page)).clock.day;
  await setup(page, { hour: 19 });
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.minute = 45;
    api.replaceState(s);
    api.flush();
  });
  await page.reload();
  await page.getByTestId('dusk-camp').click();
  await expect(page.getByTestId('day-report')).toBeVisible();
  await closeReport(page);
  const morning = await gameState(page);
  expect(morning.clock.day).toBe(day + 1);
  expect(morning.fields.out?.at).toBe('field.bamboo');
  await waitForMinigame(page, FIELD);
  // 적에게 다가가 싸움이 붙으면 주문서를 못 쓴다
  await expect(async () => {
    const { phase, foes } = await view(page);
    if (phase !== 'fight')
      await tapGround(
        page,
        foes.find((f) => f.mode !== 'gone')!,
      );
    expect(phase).toBe('fight');
  }).toPass({ intervals: [300], timeout: 30_000 });
  await page.getByTestId('field-map').click();
  await expect(page.getByTestId('field-scroll')).toBeDisabled();
  await calm(page);
  await page.evaluate(() => window.__nogadaTest!.dispatch({ type: 'field/pick', node: 0 }));
  await page.getByTestId('field-map').click();
  await page.getByTestId('field-scroll').click();
  await expect(page.getByTestId('round-summary')).toBeVisible();
  const home = await gameState(page);
  expect(home.fields.out).toBeNull();
  expect(home.inventory.some((l) => l.itemId === 'supply.homeward')).toBe(false);
});

test('섬에서 달그늘 숲으로 나가 달 우물까지 걷는다(M8-08c)', async ({ page }) => {
  await readyToExplore(page, { isle: true });
  // 섬의 숲은 옆 마을로 이어지지 않는다. 방법 안내는 문에서 연다
  await expect(page.getByTestId('field-gate')).not.toContainText('옆 마을');
  await page.getByTestId('guide-job.explore').click();
  await expect(page.getByTestId('guide-goal')).toContainText('숲을 걸어');
  await page.getByTestId('guide-close').click();
  await goOut(page);
  await calm(page);
  // 고갯길을 따라 올라가 왼쪽 위 길목으로 나간다
  for (const [x, y] of [
    [500, 1080],
    [490, 726],
    [226, 700],
    [226, 380],
  ] as const)
    await walkNear(page, { x, y }, 50);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => (await gameState(page)).fields.out?.at).toBe('field.well');
  await page.keyboard.up('ArrowUp');
  await calm(page);
  expect((await view(page)).phase).toBe('walk');
});

test('이끼 늪 물가에서 낚시를 하고, 끝나면 그 자리에서 숲이 이어진다(M8-08c ③)', async ({
  page,
}) => {
  await readyToExplore(page, { items: [['supply.herbtea', 4]] });
  await setup(page, { gradeId: 'grade.g4' });
  await visit(page, 'place.trail');
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, FIELD);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    for (const to of ['field.flatrock', 'field.mossbog']) {
      const s = structuredClone(api.getState());
      for (const d of Object.values(s.fields.days)) delete d.road;
      api.replaceState(s);
      api.dispatch({ type: 'field/go', to });
    }
    const s = structuredClone(api.getState());
    for (const d of Object.values(s.fields.days)) delete d.road;
    api.replaceState(s);
    api.flush();
  });
  await calm(page);
  await walkNear(page, { x: 510, y: 340 }, 40);
  const { minutes } = (await gameState(page)).fields.out!;
  await page.keyboard.press('KeyE');
  await waitForMinigame(page, 'job.fishing');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(page.getByTestId('round-summary')).toBeVisible();
  await page.getByTestId('round-close').click();
  await waitForMinigame(page, FIELD);
  const { fields, jobs } = await gameState(page);
  expect(jobs.active).toBeNull();
  expect(fields.out).toMatchObject({ at: 'field.mossbog', minutes: minutes + 60 });
  const { me } = await view(page);
  expect(Math.hypot(me.x - 510, me.y - 340)).toBeLessThan(60);
});

test('잠긴 얼음 폭포로 가려 하면 아직 못 이긴 보스를 알려 준다(M8-06b)', async ({ page }) => {
  await readyToExplore(page);
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g5';
    s.player.regionId = 'region.soljae';
    s.fields.doors['door.charcoal'] = 1;
    api.replaceState(s);
    api.dispatch({ type: 'field/enter', to: 'field.snowpass', foods: [], bombs: 0 });
  });
  await calm(page);
  await walkNear(page, { x: 900, y: 300 }, 60);
  await page.keyboard.down('ArrowRight');
  const toast = page.getByTestId('field-toast');
  await expect(toast).toContainText('안개 거미');
  await page.keyboard.up('ArrowRight');
  await expect(toast).toContainText('흰 그늘 범');
  await expect(toast).not.toContainText('숯덩이');
});
