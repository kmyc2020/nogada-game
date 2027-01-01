/** M9-76: 달래 주막에서 저녁마다 하나씩, 넷을 마치면 주막과 달래의 말이 달라진다 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

interface Eve {
  id: string;
  needs: { items: string[]; qty: number } | null;
}
const { eves, hour, fromDay } = JSON.parse(readFileSync('src/data/together.json', 'utf8')) as {
  eves: Eve[];
  hour: number;
  fromDay: number;
};
/** 그날 그 시각으로. 쓸 것도 창고에 넣는다 */
const evening = (page: Page, day: number, at: number, eve?: Eve) =>
  page.evaluate(
    ([d, h, needs]) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.clock.day = d;
      s.clock.hour = h;
      s.happening.id = null;
      s.neighbors['neighbor.dallae'] = { step: 1, heard: 2, day: 1, bond: 0, told: 0, shown: [] };
      if (needs)
        s.inventory.push({ itemId: needs.items[0]!, quality: 1, qty: needs.qty, age: 0 } as never);
      api.replaceState(s);
    },
    [day, at, eve?.needs ?? null] as const,
  );
const finish = (page: Page, result: object) =>
  page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), result);

test('네 저녁을 지나면 국과 도시락이 생기고 달래가 말을 놓는다', async ({ page }) => {
  await openGame(page);
  await evening(page, fromDay, hour - 2);
  await visit(page, 'place.inn');
  const go = page.getByTestId('eve-go');
  await expect(go).toBeDisabled();
  const say = page.getByTestId('eve-say');
  await expect(say).toContainText('요');

  // 지면 잃는 것 없이 진 자리부터, 이기면 다음 날로
  const [fire, salt, chair, brawl] = eves as [Eve, Eve, Eve, Eve];
  await evening(page, fromDay, hour);
  await go.click();
  await waitForMinigame(page, 'fire');
  await finish(page, { ms: 60_000, spills: 1, won: true });
  await expect(page.getByTestId('eve-end')).toContainText('저녁 손님 둘');
  await page.getByTestId('eve-close').click();
  await expect(go).toBeDisabled();
  // 내일 쓸 것을 미리 부탁한다
  await expect(say).toContainText('도라지');
  await page.getByTestId('eve-soup').click();
  await expect(page.getByTestId('eve-soup')).toHaveCount(0);

  await evening(page, fromDay + 1, hour);
  await expect(go).toBeDisabled();
  await evening(page, fromDay + 1, hour, salt);
  await go.click();
  await waitForMinigame(page, 'salt');
  await finish(page, { ms: 50_000, stage: 2, caught: 3, scooped: 4, saved: 0, won: false });
  await expect(page.getByTestId('eve-retry')).toContainText('단지');
  expect((await gameState(page)).inventory.some((l) => l.itemId === salt.needs!.items[0])).toBe(
    true,
  );
  await page.getByTestId('eve-retry').click();
  await waitForMinigame(page, 'salt');
  await finish(page, { ms: 50_000, stage: 3, caught: 0, scooped: 9, saved: 2, won: true });
  await page.getByTestId('eve-close').click();
  expect((await gameState(page)).inventory.some((l) => l.itemId === salt.needs!.items[0])).toBe(
    false,
  );

  await evening(page, fromDay + 2, hour, chair);
  await go.click();
  await waitForMinigame(page, 'chair');
  await finish(page, { ms: 1, who: 4, falls: 0, closes: 1, perfect: 9, won: true });
  await page.getByTestId('eve-close').click();

  await evening(page, fromDay + 3, hour, brawl);
  await go.click();
  await waitForMinigame(page, 'brawl');
  await finish(page, { ms: 1, best: 3, falls: 0, soups: 1, wave: 2, won: true });
  await expect(page.getByTestId('eve-end')).toContainText('말을 놓았어요');
  await page.getByTestId('eve-close').click();
  await expect(go).toHaveCount(0);
  await expect(say).not.toContainText(/요[.!?]/);
  expect(Object.keys((await gameState(page)).together.done)).toEqual([
    fire.id,
    salt.id,
    chair.id,
    brawl.id,
  ]);

  // 지난 저녁은 다시 해 볼 수 있고, 아무것도 바뀌지 않는다
  const before = (await gameState(page)).together;
  await page.getByText('지난 저녁 다시 해 보기').click();
  await page.getByTestId('eve-again-chair').click();
  await waitForMinigame(page, 'chair');
  await finish(page, { ms: 1, who: 1, falls: 3, closes: 0, perfect: 0, won: false });
  await page.getByTestId('eve-close').click();
  expect((await gameState(page)).together).toEqual(before);
});

test('숲의 주인을 이긴 날 저녁, 흉내 싸움에서 건배로 이어지고 엄니가 걸린다', async ({ page }) => {
  await openGame(page);
  const day = fromDay + 6;
  await evening(page, day, hour);
  await page.evaluate((d) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.together.done = { fire: d - 5, salt: d - 4, chair: d - 3, brawl: d - 2 };
    s.fields.doors['door.boar'] = d;
    api.replaceState(s);
  }, day);
  await visit(page, 'place.inn');
  await page.getByTestId('eve-go').click();
  await waitForMinigame(page, 'tusk');
  const fight = { ms: 1, guests: 0, hurts: 3, nears: 0, bangs: 1, won: false, act: 1 };
  await finish(page, fight);
  await expect(page.getByTestId('eve-retry')).toContainText('두 번 들이받기');
  await page.getByTestId('eve-retry').click();
  await waitForMinigame(page, 'tusk');
  await finish(page, { ...fight, won: true });
  // 건배를 그만둬도 싸움은 다시 하지 않는다
  await waitForMinigame(page, 'toast');
  const cups = { ms: 1, clinks: 2, great: 2, best: 2, bills: 1, again: 0 };
  await finish(page, { ...cups, won: false });
  expect((await gameState(page)).together.done).not.toHaveProperty('tusk');
  await page.getByTestId('eve-retry').click();
  await waitForMinigame(page, 'toast');
  await finish(page, { ...cups, won: true });
  await expect(page.getByTestId('eve-end')).toContainText('손님이 여섯');
  expect((await gameState(page)).together.done.tusk).toBe(day);
  await page.getByTestId('eve-close').click();
  await expect(page.getByTestId('eve-go')).toHaveCount(0);
});

test('자란 강아지의 이튿날 염소를 얻고, 간판을 달고, 비 새는 밤을 난다', async ({ page }) => {
  await openGame(page);
  const day = fromDay + 7;
  await evening(page, day, 9);
  await page.evaluate((d) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.together.done = { fire: 2, salt: 3, chair: 4, brawl: 5, tusk: 6 };
    s.together.grown = d;
    api.replaceState(s);
  }, day);
  await visit(page, 'place.inn');
  const yard = page.getByTestId('eve-yard');
  await expect(page.getByTestId('eve-wait')).toContainText('내일 낮에');
  await expect(yard).toHaveCount(0);

  await evening(page, day + 1, 9);
  await yard.click();
  await waitForMinigame(page, 'laundry');
  const wash = { ms: 1, tears: 0, rides: 1, blocks: 1 };
  await finish(page, { ...wash, saved: 3, spare: 0, won: false });
  await expect(page.getByTestId('eve-retry')).toContainText('이불');
  await page.getByTestId('eve-retry').click();
  await waitForMinigame(page, 'laundry');
  await finish(page, { ...wash, saved: 5, spare: 2, won: true });
  await expect(page.getByTestId('eve-end')).toContainText('염소');
  expect((await gameState(page)).pets.owned.map((p) => p.kind)).toContain('pet.goat');
  await page.getByTestId('eve-close').click();
  await expect(yard).toHaveCount(0);

  // 간판: 진 못부터 다시 해도 고른 이름이 남는다
  await evening(page, day + 1, hour);
  await page.getByTestId('eve-go').click();
  await waitForMinigame(page, 'sign');
  await finish(page, { ms: 1, sign: 3, nail: 1, falls: 3, won: false });
  expect((await gameState(page)).together.sign).toBe(0);
  await expect(page.getByTestId('eve-retry')).toContainText('둘째 못');
  await page.getByTestId('eve-retry').click();
  await waitForMinigame(page, 'sign');
  const look = await page.evaluate(
    () => window.__nogadaTest!.minigame.inspect() as unknown as { sign: number; phase: string },
  );
  expect(look).toMatchObject({ sign: 3 });
  expect(look.phase).not.toBe('pick');
  await finish(page, { ms: 1, sign: 3, nail: 2, falls: 0, won: true });
  await page.getByTestId('eve-close').click();
  expect((await gameState(page)).together.sign).toBe(3);

  await evening(page, day + 4, hour);
  await page.getByTestId('eve-go').click();
  await waitForMinigame(page, 'leak');
  await finish(page, { ms: 30_000, caught: 40, missed: 9, best: 12, won: true });
  await page.getByTestId('eve-close').click();
  await page.getByTestId('eve-shelf').click();
  await expect(page.getByTestId('eve-say')).toContainText('내일이라니까');
});

test('도시락을 들고 숲에 나가면 꺼내 먹을 수 있다', async ({ page }) => {
  await openGame(page);
  await evening(page, fromDay + 3, 9);
  const state = await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.together.done = { fire: 2, salt: 3 };
    s.player.gradeId = 'grade.g2';
    s.tools.owned.push('tool.weapon.sword1');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    api.replaceState(s);
    api.dispatch({ type: 'field/enter', to: 'field.bamboo', foods: [], bombs: 0 });
    const out = structuredClone(api.getState());
    out.fields.out!.hp = 20;
    api.replaceState(out);
    return out;
  });
  expect(state.fields.out?.belt).toEqual(['box']);
  await waitForMinigame(page, 'field.walk');
  await page.waitForTimeout(800);
  // 모닥불에서 몇 걸음 떨어져 먹는다
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(900);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('e');
  await expect.poll(async () => (await gameState(page)).together.box).toBe(fromDay + 3);
  expect((await gameState(page)).fields.out!.hp).toBeGreaterThanOrEqual(40);
});
