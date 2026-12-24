import { expect, test } from '@playwright/test';
import { backToVillage, setup, visit } from './helpers';

test('대장간에서 꽂으면 마을 구석에 모자란 것이 보이고, 마을 밖에서도 보인다', async ({ page }) => {
  await visit(page, 'place.smith');
  await setup(page, { gradeId: 'grade.g3', money: 100 });
  await expect(page.getByTestId('smith-rack')).toBeVisible();
  await page.locator('[data-testid^="gear-tool.weapon"]').nth(1).click();
  await page.getByTestId('pin-tool').click();
  await expect(page.getByTestId('pin-tool')).toHaveAttribute('aria-pressed', 'true');
  await backToVillage(page);
  const note = page.getByTestId('pin-note');
  await expect(note).toContainText('/');
  await setup(page, { money: 5_000_000 });
  await note.click();
  await expect(page.getByTestId('pin-dialog')).toBeVisible();
  await expect(page.getByTestId('pin-need').first()).toContainText('✅');
  // 읽는 동안 마을은 멈춘다: 걷는 키를 눌러도 제자리다
  const spot = () => page.evaluate(() => window.__nogadaTest!.world.position());
  const before = await spot();
  await page.keyboard.press('KeyS', { delay: 300 });
  expect(await spot()).toEqual(before);
  await page.getByRole('button', { name: '닫기' }).click();

  // 마을 밖에서도 보이고, 거기서도 뺄 수 있다
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.tools.owned.push('tool.weapon.sword1');
    s.tools.equipped['slot.weapon'] = 'tool.weapon.sword1';
    api.replaceState(s);
  });
  await page.evaluate(() =>
    window.__nogadaTest!.dispatch({
      type: 'field/enter',
      to: 'field.bamboo',
      foods: [],
      bombs: 0,
    }),
  );
  await page.getByTestId('field-pin').click();
  await expect(page.getByTestId('pin-dialog')).toBeVisible();
  await page.getByTestId('pin-out').click();
  await expect(page.getByTestId('field-pin')).toHaveCount(0);
});

test('꽂아 둔 것은 다시 켜도 남고, 쪽지에서 뺀다', async ({ page }) => {
  await visit(page, 'place.smith');
  await setup(page, { gradeId: 'grade.g3', money: 100 });
  await page.locator('[data-testid^="gear-tool.weapon"]').nth(1).click();
  await page.getByTestId('pin-tool').click();
  await backToVillage(page);
  const note = page.getByTestId('pin-note');
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await expect(note).toBeVisible();
  await note.click();
  await page.getByTestId('pin-out').click();
  await expect(note).toHaveCount(0);
});

test('벼린 장비는 바로 이어서 다음 강화를 꽂을 수 있다', async ({ page }) => {
  await visit(page, 'place.smith');
  await setup(page, { gradeId: 'grade.g3', money: 100_000 });
  await page.locator('[data-testid^="gear-tool.weapon"]').nth(1).click();
  await expect(page.getByTestId('pin-tool')).toBeVisible();
  await page.getByTestId('gear-buy').click();
  await expect(page.getByTestId('pin-plus')).toBeVisible();
});
