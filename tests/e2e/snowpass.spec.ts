/** M8-08c ④: 눈마루 — 솔재의 문에서 오늘 산의 하늘을 보고 올라가, 그림 쪽지의 바위틈에서 천 년 산삼을 캔다 */
import { expect, test } from '@playwright/test';
import { FIELD, calm, walkNear } from './fieldDriver';
import { gameState, openPanel, standIn, visit, waitForMinigame } from './helpers';

const GINSENG = 'legend.old_ginseng';

test('산의 하늘을 보고 올라가 염소와 함께 바위틈에서 산삼을 캔다', async ({ page }) => {
  test.setTimeout(60_000); // 산을 실제로 걷는다
  await openPanel(page, 'map');
  await standIn(page, 'region.soljae');
  await page.evaluate((legend) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.tools.owned.push('tool.weapon.sword5');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword5';
    s.pets.owned = [
      {
        no: 1,
        kind: 'pet.goat',
        attr: 'earth',
        exp: 0,
        cap: 0,
        way: null,
        locked: true,
        day: 1,
        up: 0,
        name: null,
        coats: [],
        coat: null,
        bond: 0,
        skills: { known: [], on: [], hearts: {}, goal: null },
        kin: null,
        hp: 1,
        form: 0,
        branch: null,
        deeds: [],
      },
    ];
    s.pets.nextNo = 2;
    s.pets.gifts['pet.goat'] = 3;
    s.pets.with = [1];
    s.legends.misses[legend] = 9;
    api.replaceState(s);
  }, GINSENG);
  await visit(page, 'place.sol_snow');
  const sky = page.getByTestId('field-sky');
  await expect(sky).toBeVisible();
  // 눈이 올 때까지 날을 보낸다
  for (let i = 0; i < 60 && !(await sky.innerText()).endsWith('눈'); i++)
    await page.evaluate(() => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.clock.day += 1;
      api.replaceState(s);
    });
  await expect(sky).toContainText('❄️');
  await page.getByTestId('field-go').click();
  await waitForMinigame(page, FIELD);
  await calm(page);
  // 산에 들어선 뒤에 눈사람 장수를 이기고 쪽지를 받아도 바로 열린다
  await page.evaluate(() =>
    window.__nogadaTest!.dispatch({
      type: 'field/door',
      door: 'door.snowman',
      result: { outcome: 'won', hp: 50, ate: 0, bombs: 0 },
    }),
  );
  expect((await gameState(page)).legends.clues[GINSENG]).toEqual([1]);
  await walkNear(page, { x: 150, y: 620 }, 44);
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('field-toast')).toContainText('천 년 산삼');
  const { fields, legends } = await gameState(page);
  expect(fields.out!.bag['herb.old_ginseng']).toBe(1);
  expect(legends.clues[GINSENG]).toHaveLength(4);
});
