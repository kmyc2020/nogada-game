/** M5-05: 마당에서 동료를 키우고, 데리고 다닌다 */
import { expect, test } from '@playwright/test';
import { freshPet } from '../../src/core/pets';
import { readyToExplore } from './exploreDriver';
import { gameState, visit } from './helpers';

/** 강아지 한 마리를 데리고 있는 상태의 `pets` */
const withPuppy = (exp: number) => ({
  owned: [{ ...freshPet(1, 'pet.puppy', 'light', 1), exp, locked: true }],
  nextNo: 2,
  gifts: { 'pet.puppy': 2 },
  misses: {},
  with: [1],
  extra: {},
  yard: 0,
  essence: {},
  posts: {},
  orders: {},
  tip: null,
  gear: [],
  nest: null,
  showed: 0,
  spa: 0,
  favor: { day: 0, done: [], flights: 0, door: null },
  sky: { day: 0, got: [], seen: [] },
});

test('마당에서 먹이를 줘 키우고, 쉬게 하고, 동료 집을 짓는다', async ({ page }) => {
  await readyToExplore(page, { items: [['supply.riceball', 40]] });
  await visit(page, 'place.yard');
  await expect(page.getByTestId('say')).toContainText('산길');
  await expect(page.getByTestId('yard-upgrade')).toBeDisabled();
  await page.evaluate((pets) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.pets = pets;
    api.replaceState(s);
  }, withPuppy(60));
  await page.getByTestId('pet-pet.otter').click();
  await expect(page.getByTestId('pet-stranger')).toContainText('너럭바위');
  await page.getByTestId('pet-pet.puppy').click();
  await expect(page.getByTestId('pet-level')).toHaveText('Lv.1 / 10');
  await page.getByTestId('feed-qty').fill('30');
  await page.getByTestId('pet-feed').click();
  await expect(page.getByTestId('say')).toContainText('Lv.2');
  await expect(page.getByTestId('pet-level')).toHaveText('Lv.2 / 10');
  // 효과는 함께하는 펫만 낸다(M8-10e)
  await expect(page.getByTestId('pet-panel')).not.toContainText('함께할 때만 도와요');
  await page.getByTestId('pet-leave').click();
  await expect(page.getByTestId('pet-panel')).toContainText('함께할 때만 도와요');
  await page.getByTestId('yard-upgrade').click();
  const s = await gameState(page);
  expect(s.pets).toMatchObject({ with: [], yard: 1, owned: [{ kind: 'pet.puppy', exp: 90 }] });
});

test('귀한 음식을 먹이면 동료가 자라는 방향이 정해진다', async ({ page }) => {
  await visit(page, 'place.yard');
  await page.evaluate((pets) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g2';
    s.pets = pets;
    s.inventory = [
      { itemId: 'meal.herb_rice', age: 0, quality: 1, qty: 1 },
      { itemId: 'meal.lunch_box', age: 0, quality: 2, qty: 2 },
    ];
    api.replaceState(s);
  }, withPuppy(340));
  await page.getByTestId('pet-pet.puppy').click();
  await expect(page.getByTestId('pet-help')).toContainText('7%');
  // 흔한 음식은 별식이 아니다
  await expect(page.getByTestId('treat-meal.herb_rice')).toHaveCount(0);
  await page.getByTestId('treat-meal.lunch_box').click();
  await expect(page.getByTestId('say')).toContainText('일손');
  await expect(page.getByTestId('pet-way')).toContainText('일손');
  await expect(page.getByTestId('pet-help')).toContainText('9%');
  await expect(page.getByTestId('treat-meal.lunch_box')).toBeDisabled();
});

test('둘을 데리고 다니고, 맨 앞을 바꾸고, 하나만 쉬게 한다(M8-08e)', async ({ page }) => {
  await readyToExplore(page);
  const puppy = withPuppy(60);
  const crow = { ...puppy.owned[0]!, no: 2, kind: 'pet.crow', attr: 'wind' as const };
  await page.evaluate(
    (pets) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.pets = pets;
      api.replaceState(s);
    },
    { ...puppy, owned: [puppy.owned[0]!, crow], nextNo: 3 },
  );
  await visit(page, 'place.yard');
  await page.getByTestId('pet-pet.crow').click();
  await page.getByTestId('pet-take').click();
  expect((await gameState(page)).pets.with).toEqual([2, 1]);
  await page.getByTestId('pet-pet.puppy').click();
  await page.getByTestId('pet-take').click();
  expect((await gameState(page)).pets.with).toEqual([1, 2]);
  await page.getByTestId('pet-pet.crow').click();
  await page.getByTestId('pet-leave').click();
  expect((await gameState(page)).pets.with).toEqual([1]);
});

test('함께할 자리: 알아서 채우고, 물약으로 늘리고, 정수 단추가 바로 보인다(M8-10e)', async ({
  page,
}) => {
  await page.goto('/?try=team');
  const count = page.getByTestId('team-count');
  await expect(count).toContainText('2/4');
  await page.getByTestId('team-fill').click();
  await expect(count).toContainText('4/4');
  await page.getByTestId('team-tonic').click();
  await expect(count).toContainText('4/6');
  await page.getByTestId('team-fill').click();
  await expect(count).toContainText('6/6');
  // 자리가 차면 맨 앞에 세우는 것만 된다
  await page.getByTestId('pet-bag').getByTestId('pet-pet.goat').first().click();
  await expect(page.getByTestId('pet-full')).toBeVisible();
  await expect(page.getByTestId('pet-join')).toHaveCount(0);
  // 잠근 펫은 까닭과 푸는 단추를 보여 준다
  await page.getByTestId('pet-part').click();
  await page.getByTestId('part-fix').click();
  await expect(page.getByTestId('send-essence')).toBeVisible();
  await page.getByTestId('send-essence').click();
  await expect(page.getByTestId('essence-common')).toContainText('1');
});

test('펫 가방: 초성으로 찾고, 여럿을 정수로 바꾸고, 합쳐서 상한을 올린다(M8-08f)', async ({
  page,
}) => {
  await page.goto('/?try=bag');
  await expect(page.getByTestId('pet-bag')).toBeVisible();
  const bag = page.getByTestId('pet-bag');
  await expect(bag.locator('.tile')).toHaveCount(28);
  await page.getByTestId('bag-search').fill('ㄷㄷㅈ');
  await expect(bag.locator('.tile')).toHaveCount(3);
  // 하나는 잠겨 있어 둘만 고를 수 있다
  await page.getByTestId('bag-choose').click();
  await page.getByTestId('bag-plain').click();
  await expect(page.getByTestId('pet-send')).toContainText('2마리');
  await page.getByTestId('send-essence').click();
  await expect(page.getByTestId('say')).toContainText('숲으로');
  await expect(page.getByTestId('essence-rare')).toContainText('4');
  await page.getByTestId('fuse-rare').click();
  await expect(page.getByTestId('essence-epic')).toContainText('2');
  // 남은 두더지는 레어 정수 하나로 상한이 오른다
  await bag.getByTestId('pet-pet.mole').click();
  await expect(page.getByTestId('pet-level')).toHaveText('Lv.20 / 20');
  await page.getByTestId('pet-raise').click();
  await expect(page.getByTestId('pet-level')).toHaveText('Lv.20 / 24');
});

test('펫 일터: 알아서 배치하고, 한 마리를 옮기고, 자고 나면 가져온 것이 보인다(M8-08f)', async ({
  page,
}) => {
  await readyToExplore(page);
  const puppy = withPuppy(60);
  const kinds = ['pet.otter', 'pet.goat'];
  await page.evaluate(
    (pets) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.pets = pets;
      api.replaceState(s);
    },
    {
      ...puppy,
      yard: 1,
      owned: [
        puppy.owned[0]!,
        ...kinds.map((kind, i) => ({ ...puppy.owned[0]!, no: i + 2, kind })),
      ],
      nextNo: 4,
    },
  );
  await visit(page, 'place.yard');
  await page.getByTestId('post-arrange').click();
  expect((await gameState(page)).pets.posts).toEqual({ 'post.fishery': [2], 'post.field': [3] });
  // 어장의 수달을 불러오고 염소를 보낸다
  const posts = page.getByTestId('pet-posts');
  await posts.getByTestId('post.fishery').click();
  await page.getByTestId('post-crew').getByTestId('worker-2').click();
  await page.getByTestId('post-spare').getByTestId('worker-3').click();
  expect((await gameState(page)).pets.posts).toEqual({ 'post.fishery': [3] });
  // 펫 자세히에서 보내고 부른다
  await page.getByTestId('pet-bag').getByTestId('pet-pet.otter').click();
  await page.getByTestId('pet-work').click();
  await page.getByTestId('send-post.field').click();
  await expect(page.getByTestId('pet-at')).toContainText('너른 들');
  await page.evaluate(() => window.__nogadaTest!.dispatch({ type: 'day/sleep' }));
  expect((await gameState(page)).lastReport!.pets!.posts.map((p) => p.postId)).toEqual([
    'post.fishery',
    'post.field',
  ]);
});

test('천마를 타고 하늘을 날아 섬 셋에 내려 보물을 싣고 온다(M9-05)', async ({ page }) => {
  test.setTimeout(90_000);
  await visit(page, 'place.yard');
  await page.evaluate(
    (pets) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = 'grade.g2';
      s.pets = pets;
      api.replaceState(s);
    },
    { ...withPuppy(0), owned: [freshPet(1, 'pet.sky_horse', 'wind', 1)] },
  );
  const before = await gameState(page);
  await page.getByTestId('sky-go').click();
  await expect(page.getByTestId('minigame-stage')).toBeVisible();
  // 판이 다 떠야 '날아다니는 중'을 볼 수 있다. 그 전의 빈 값은 끝난 것이 아니다
  await page.waitForFunction(() => window.__nogadaTest!.minigame.inspect() !== null);
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;
  let held: string[] = [];
  const hold = async (want: string[]) => {
    for (const k of keys) {
      if (want.includes(k) === held.includes(k)) continue;
      await page.keyboard[want.includes(k) ? 'down' : 'up'](k);
    }
    held = want;
  };
  await expect(async () => {
    const s = (await page.evaluate(() => window.__nogadaTest!.minigame.inspect())) as {
      x: number;
      y: number;
      landing: boolean;
      isles: { x: number; y: number; open: boolean }[];
    } | null;
    if (!s) return;
    const next = s.isles.find((i) => !i.open);
    if (s.landing || !next) await hold([]);
    else {
      const [dx, dy] = [next.x - s.x, next.y - s.y];
      if (Math.hypot(dx, dy) < 85) {
        await hold([]);
        await page.keyboard.press('Space');
      } else
        await hold([
          ...(Math.abs(dx) > 30 ? [dx > 0 ? 'ArrowRight' : 'ArrowLeft'] : []),
          ...(Math.abs(dy) > 30 ? [dy > 0 ? 'ArrowDown' : 'ArrowUp'] : []),
        ]);
    }
    throw new Error('아직 나는 중');
  }).toPass({ intervals: [60], timeout: 70_000 });
  await expect(page.getByTestId('say')).toContainText('섬 3곳');
  const after = await gameState(page);
  expect(after.clock.hour).toBe(before.clock.hour + 1);
  expect(after.pets.sky.seen).toHaveLength(3);
  expect(after.inventory.length).toBeGreaterThan(before.inventory.length);
  await expect(page.getByTestId('sky-go')).toHaveCount(0);
});
