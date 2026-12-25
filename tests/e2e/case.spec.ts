/** M9-40f: 수상한 사건. 부탁을 듣고 현장을 살펴보고, 말과 자국을 맞춰 범인을 짚고, 수첩에서 다시 읽는다 */
import { expect, test, type Page } from '@playwright/test';
import { CASES, caseText as t } from '../../src/ui/caseText';
import { clashOf } from '../../src/minigames/case';
import { e2eData as data } from './gameData';
import { gameState, openGame, visit, waitForMinigame } from './helpers';

const def = data.cases.list[0]!;
const book = CASES[def.id]!;
type Seen = {
  phase: string;
  found: string[];
  caught: string[];
  lens: { x: number; y: number };
  clues: { id: string; x: number; y: number }[];
  buttons: { id: string; x: number; y: number; w: number; h: number; off: boolean }[];
};
const look = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect() as unknown) as Promise<Seen>;
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
  const k = box.width / 360;
  return [box.x + x * k, box.y + y * k];
}
async function press(page: Page, id: string) {
  const find = async () => (await look(page)).buttons.find((b) => b.id === id && !b.off);
  await expect.poll(find, id).toBeTruthy();
  const b = (await find())!;
  await page.mouse.click(...(await at(page, b.x + b.w / 2, b.y + b.h / 2)));
}
/** 돋보기를 자국 위에 댄다. 누른 채 끌어 터치와 마우스 모두 */
async function search(page: Page) {
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  for (const c of (await look(page)).clues) {
    await page.mouse.move(...(await at(page, 180, 300)));
    await page.mouse.down();
    await page.mouse.move(...(await at(page, c.x, c.y + (touch ? 62 : 0))), { steps: 4 });
    await expect.poll(async () => (await look(page)).found, c.id).toContain(c.id);
    await page.mouse.up();
  }
}

test('종이 사라진 사건을 풀어 장식을 받고, 게시판 수첩에서 다시 읽는다', async ({ page }) => {
  await openGame(page);
  await page.evaluate(
    (ids) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = 'grade.g3';
      s.happening.id = null;
      s.affair.id = null;
      for (const id of ids)
        s.neighbors[id] = { step: 0, day: 0, heard: 1, bond: 0, told: 0, shown: [] };
      api.replaceState(s);
    },
    [...def.folk],
  );
  await expect(page.getByTestId('todo')).toContainText(def.name);
  await expect(async () => {
    await page.evaluate(() => window.__nogadaTest!.world.warp('@case'));
    await expect(page.getByTestId('act-use')).toContainText('사건 듣기', { timeout: 500 });
  }).toPass();
  await page.getByTestId('act-use').click();
  await expect(page.getByTestId('case-ask')).toContainText('종');
  await page.getByTestId('case-go').click();
  await waitForMinigame(page, 'case');

  // 방향키로도 돋보기가 움직인다
  const from = (await look(page)).lens.x;
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await look(page)).lens.x).toBeLessThan(from - 10);
  await page.keyboard.up('ArrowLeft');
  await search(page);

  // 나갔다 와도 찾은 자국은 그대로다
  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(page.getByTestId('case-go')).toContainText(t.resume);
  await page.getByTestId('case-go').click();
  await waitForMinigame(page, 'case');
  await expect.poll(async () => (await look(page)).phase).toBe('talk');
  for (const p of book.folk)
    for (const [i, l] of p.lines.entries()) {
      if (!l.claim) continue;
      const clue = `clue-${clashOf(book, l.claim)[0]!.id}`;
      await press(page, `who-${p.id}`);
      await press(page, `line-${i}`);
      await press(page, clue);
      await press(page, 'go');
      await expect.poll(async () => (await look(page)).caught).toContain(`${p.id}/${i}`);
      await press(page, clue);
    }
  await press(page, 'go');
  await press(page, `who-${book.culprit}`);
  await press(page, 'why-0');
  await press(page, 'go');
  await expect.poll(async () => (await look(page)).phase).toBe('over');
  await page.waitForTimeout(700);
  await page.mouse.click(...(await at(page, 180, 300)));

  await expect(page.getByTestId('case-prize')).toContainText(def.prize.name);
  const s = await gameState(page);
  expect(s.cases.done).toEqual({ [def.id]: 3 });
  await page.getByTestId('case-close').click();
  await visit(page, 'place.board');
  await page.getByRole('tab', { name: new RegExp(t.book.title) }).click();
  await page.getByTestId(def.id).getByTestId('case-read').click();
  await expect(page.getByTestId('case-end')).toContainText('모루');
});
