import { expect, test, type Page } from '@playwright/test';
import { gameState } from './helpers';

async function openArena(page: Page) {
  await page.goto('./?test=1#/more');
  await page.getByTestId('arena-link').click();
  await expect(page.getByTestId('screen-arena')).toBeVisible();
}

/** 끝날 때까지 싸운다. 읽기: 큰 공격은 막고, 웅크리면 힘을 모으고, 나머지는 친다 */
async function fight(page: Page, read: boolean) {
  const result = page.getByTestId('battle-result');
  for (let i = 0; i < 60 && (await result.count()) === 0; i++) {
    const intent = page.getByTestId('battle-intent');
    const facts = (await intent.textContent()) ?? '';
    const want = !read ? 'strike' : facts.includes('큰 공격') ? 'block' : 'strike';
    await page.getByTestId(`act-${want}`).click();
  }
  await expect(result).toBeVisible();
}

test('더보기에서 열어 너구리를 이기고 한 판 더 한다. 저장된 게임은 그대로다', async ({ page }) => {
  await openArena(page);
  const before = await gameState(page);
  await page.getByTestId('arena-gear-gear.fine').check();
  await page.getByTestId('arena-start').click();
  await expect(page.getByTestId('battle')).toBeVisible();
  await fight(page, true);
  await expect(page.getByTestId('battle-result')).toHaveAttribute('data-outcome', 'won');
  await page.getByTestId('battle-again').click();
  await expect(page.getByTestId('battle-result')).toHaveCount(0);
  await expect(page.getByTestId('battle')).toContainText('1번째 차례');
  await page.getByTestId('battle-quit').click();
  await expect(page.getByTestId('battle')).toHaveCount(0);
  expect(await gameState(page)).toEqual(before);
});

test('멧돼지에게 치기만 하면 지고, 도움말이 나온다', async ({ page }) => {
  await openArena(page);
  await page.getByTestId('arena-foe-foe.boar').check();
  await page.getByTestId('arena-weapon-style.spear').check();
  await page.getByTestId('arena-start').click();
  await fight(page, false);
  const result = page.getByTestId('battle-result');
  await expect(result).toHaveAttribute('data-outcome', 'lost');
  await expect(result.locator('.notice')).toBeVisible();
  await page.getByTestId('battle-back').click();
  await expect(page.getByTestId('arena-start')).toBeVisible();
});

test('숫자 키로도 고를 수 있고, 버튼이 모두 화면 안에 44px 이상으로 보인다', async ({ page }) => {
  await openArena(page);
  await page.getByTestId('arena-start').click();
  await page.keyboard.press('2');
  await expect(page.getByTestId('battle')).toContainText('2번째 차례');
  await expect(page.getByRole('img', { name: '모은 힘 1 / 3' })).toBeVisible();
  const vp = page.viewportSize()!;
  for (const b of await page.locator('.act').all()) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  }
  // 적 행동·기록이 잘리지 않는다
  const field = page.locator('.battle__field');
  expect(await field.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
});
