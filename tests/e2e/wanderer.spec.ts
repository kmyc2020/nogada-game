import { expect, test, type Page } from '@playwright/test';
import { wandererNow } from '../../src/core/wanderers';
import { readyToExplore } from './exploreDriver';
import { calm, FIELD, walkNear } from './fieldDriver';
import { e2eData } from './gameData';
import { gameState, setup, visit, waitForMinigame } from './helpers';

const { people, spots } = e2eData.wanderers;

/** 숲 위에 칼 맞대기 판이 하나 더 열린다 */
const bout = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active())).toBe('fair');

test('숲의 떠돌이 고수에게 말을 걸어 칼을 맞대고 한 수를 배운다(M9-20c)', async ({ page }) => {
  await readyToExplore(page);
  await setup(page, { gradeId: 'grade.g2' });
  const spot = spots.find((s) => s.field === 'field.bamboo')!;
  // 고수가 뒷산에 머무는 날로 옮긴다
  const now = structuredClone(await gameState(page));
  while (wandererNow(now, e2eData)?.field !== spot.field) now.clock.day++;
  await page.evaluate((day) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.day = day;
    api.replaceState(s);
  }, now.clock.day);
  await visit(page, 'place.trail');
  await expect(page.getByTestId('wanderer-where')).toContainText(people[0]!.name);
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, FIELD);
  await calm(page);
  await walkNear(page, { x: spot.at[0], y: spot.at[1] + 30 }, 40);
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('wanderer')).toContainText(people[0]!.says);
  await page.getByTestId('wanderer-go').click();
  await bout(page);
  // 지면 귀띔과 수첩이 남고, 그 자리에서 다시 겨룬다
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: false, known: 1 }));
  await expect(page.getByTestId('wanderer-result')).toContainText(people[0]!.tips[0]);
  await page.getByTestId('wanderer-close').click();
  await expect(page.getByTestId('wanderer-result')).toBeHidden();
  // 창이 닫히고 숲이 다시 움직인 뒤라야 글쇠를 받는다
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.isPaused()))
    .toBe(false);
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('wanderer-ready')).toContainText('1/3');
  await page.getByTestId('wanderer-go').click();
  await bout(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true, known: 7 }));
  await expect(page.getByTestId('wanderer-art')).toContainText(people[0]!.art.name);
  await page.getByTestId('wanderer-close').click();
  const { wanderers, fields } = await gameState(page);
  expect(wanderers.wins[people[0]!.id]).toBe(1);
  expect(fields.out!.at).toBe('field.bamboo');
});
