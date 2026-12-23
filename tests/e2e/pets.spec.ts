/** M5-05: 산길에서 동물을 만나 친해지고, 마당에서 키우고, 데리고 다닌다 */
import { expect, test } from '@playwright/test';
import { exploreView as view, readyToExplore, walkTo } from './exploreDriver';
import { gameState, visit, waitForMinigame } from './helpers';

const befriend = (petId: string, bond: number, exp = 0) => ({ [petId]: { bond, exp } });

test('갈림길에서 강아지에게 먹이를 줘서 친해지면 따라온다', async ({ page }) => {
  await readyToExplore(page);
  await page.evaluate(
    (friends) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.pets.friends = friends;
      api.replaceState(s);
    },
    befriend('pet.puppy', 1),
  );
  await expect(page.getByTestId('trail-meets').locator('[data-ready="true"]')).toHaveCount(1);
  await page.getByTestId('trail-start').click();
  await waitForMinigame(page, 'job.explore');
  const exit = (await view(page)).exits.find((e) => e.kind === 'meet')!;
  await walkTo(page, async () => {
    const v = await view(page);
    if (v.stage > 0) return null;
    return Math.abs(v.me.x - exit.x) > 14 ? { x: exit.x, y: v.me.y } : exit;
  });
  await expect.poll(async () => (await view(page)).phase).toBe('walk');
  await walkTo(page, async () => {
    const v = await view(page);
    return Math.hypot(v.me.x - v.meet!.x, v.me.y - v.meet!.y) < 44 ? null : v.meet;
  });
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await view(page)).meet?.gave).toBe(true);
  await expect.poll(async () => (await view(page)).pet).toBe('pet.puppy');
  await walkTo(page, async () => {
    const v = await view(page);
    return Math.hypot(v.me.x - v.home.x, v.me.y - v.home.y) < 30 ? null : v.home;
  });
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('round-cheer').first()).toContainText('친구');
  await page.getByTestId('round-close').click();
  const s = await gameState(page);
  expect(s.pets).toMatchObject({ with: 'pet.puppy', friends: { 'pet.puppy': { bond: 2 } } });
  await expect(page.getByTestId('take-pet.puppy')).toHaveAttribute('aria-pressed', 'true');
});

test('마당에서 먹이를 줘 키우고, 쉬게 하고, 동료 집을 짓는다', async ({ page }) => {
  await readyToExplore(page, { items: [['supply.riceball', 40]] });
  await visit(page, 'place.yard');
  await expect(page.getByTestId('say')).toContainText('산길');
  await expect(page.getByTestId('yard-upgrade')).toBeDisabled();
  await page.evaluate(
    (friends) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.pets = { friends, with: 'pet.puppy', yard: 0, ways: {} };
      api.replaceState(s);
    },
    befriend('pet.puppy', 2),
  );
  await page.getByTestId('pet-pet.otter').click();
  await expect(page.getByTestId('pet-stranger')).toContainText('2번째 갈림길');
  await page.getByTestId('pet-pet.puppy').click();
  await expect(page.getByTestId('pet-level')).toHaveText('1단계');
  await page.getByTestId('feed-qty').fill('30');
  await page.getByTestId('pet-feed').click();
  await expect(page.getByTestId('say')).toContainText('2단계');
  await expect(page.getByTestId('pet-level')).toHaveText('2단계');
  // 쉬는 동료는 집이 있어야 돕는다
  await page.getByTestId('pet-take').click();
  await expect(page.getByTestId('pet-help')).toHaveText('쉬는 중');
  await page.getByTestId('yard-upgrade').click();
  await expect(page.getByTestId('pet-help')).toContainText('%');
  const s = await gameState(page);
  expect(s.pets).toMatchObject({ with: null, yard: 1, friends: { 'pet.puppy': { exp: 300 } } });
});

test('귀한 음식을 먹이면 동료가 자라는 방향이 정해진다', async ({ page }) => {
  await visit(page, 'place.yard');
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g2';
    s.pets.friends['pet.puppy'] = { bond: 2, exp: 1200 };
    s.pets.with = 'pet.puppy';
    s.inventory = [
      { itemId: 'meal.herb_rice', age: 0, quality: 1, qty: 1 },
      { itemId: 'meal.lunch_box', age: 0, quality: 2, qty: 2 },
    ];
    api.replaceState(s);
  });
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
