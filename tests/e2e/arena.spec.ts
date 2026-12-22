import { expect, test, type Page } from '@playwright/test';
import type { DuelResult, DuelState } from '../../src/core/duel';
import { gameState, visit, waitForMinigame } from './helpers';

type View = Pick<DuelState, 't' | 'me' | 'foe'> & { phase: string };
const view = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as unknown as Promise<View>;

async function openArena(page: Page) {
  await visit(page, 'place.trail');
  await page.getByTestId('tab-practice').click();
}

async function start(page: Page) {
  await page.getByTestId('arena-start').click();
  await waitForMinigame(page, 'duel.arena');
}

const finish = (page: Page, result: DuelResult) =>
  page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), result);

test('키보드로 움직이고 때리고 구른다', async ({ page }) => {
  await openArena(page);
  await start(page);
  expect((await view(page)).phase).toBe('ready');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await view(page)).phase).toBe('fight');
  const { x, y } = (await view(page)).me;
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await view(page)).me.x).toBeGreaterThan(x + 20);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Shift');
  await expect.poll(async () => (await view(page)).me.dashReadyAt).toBeGreaterThan(0);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await view(page)).me.y).toBeLessThan(y - 30);
  await page.keyboard.up('KeyW');
  // 적은 돌아다니므로 사람처럼 쫓아가며 친다
  const held = new Set<string>();
  const hold = async (key: string, on: boolean) => {
    if (on === held.has(key)) return;
    if (on) held.add(key);
    else held.delete(key);
    await (on ? page.keyboard.down(key) : page.keyboard.up(key));
  };
  await expect(async () => {
    const { me, foe } = await view(page);
    await hold('KeyA', foe.x < me.x - 10);
    await hold('KeyD', foe.x > me.x + 10);
    await hold('KeyW', foe.y < me.y - 10);
    await hold('KeyS', foe.y > me.y + 10);
    await page.keyboard.press('Space');
    expect(foe.hp).toBeLessThan(foe.maxHp);
  }).toPass({ intervals: [60], timeout: 12_000 });
});

test('두 손가락: 왼쪽을 끌어 움직이는 동안 오른쪽 단추로 공격한다', async ({ page }) => {
  await openArena(page);
  await start(page);
  await page.evaluate(() => {
    const host = document.querySelector('[data-testid="minigame-stage"]')!;
    const box = document.querySelector('.stage__canvas')!.getBoundingClientRect();
    const send = (type: string, id: number, x: number, y: number) =>
      host.dispatchEvent(
        new PointerEvent(type, {
          pointerId: id,
          pointerType: 'touch',
          isPrimary: id === 11,
          bubbles: true,
          clientX: box.left + (x / 360) * box.width,
          clientY: box.top + (y / 640) * box.height,
        }),
      );
    send('pointerdown', 11, 80, 560);
    send('pointermove', 11, 120, 560);
    setTimeout(() => send('pointerdown', 13, 236, 538), 150);
    setTimeout(() => send('pointerdown', 12, 306, 582), 250);
  });
  await expect.poll(async () => (await view(page)).me.x).toBeGreaterThan(200);
  // 던지기도 함께 눌렸다(누르는 때가 이동 확인보다 늦을 수 있어 기다린다)
  await expect.poll(async () => (await view(page)).me.throwReadyAt).toBeGreaterThan(0);
  // 공격을 누르고 있으면 힘이 모인다. 그동안에도 이동은 이어진다
  await expect.poll(async () => (await view(page)).me.chargeAt).not.toBeNull();
  expect((await view(page)).me.moving).toBe(true);
});

test('결과를 보여 주고 한 판 더 한다. 저장된 게임은 그대로다', async ({ page }) => {
  await openArena(page);
  const before = await gameState(page);
  await page.getByTestId('arena-foe-foe.boar').click();
  await start(page);
  await finish(page, { outcome: 'lost', ms: 21_000, hp: 0, foeHp: 200, hitsTaken: 6 });
  await expect(page.getByTestId('arena-outcome')).toHaveAttribute('data-outcome', 'lost');
  await expect(page.getByTestId('arena-result')).toContainText('21초');
  await expect(page.getByTestId('arena-result').locator('.notice')).toBeVisible();
  await page.getByTestId('arena-again').click();
  await waitForMinigame(page, 'duel.arena');
  await finish(page, { outcome: 'won', ms: 40_000, hp: 30, foeHp: 0, hitsTaken: 2 });
  await expect(page.getByTestId('arena-outcome')).toHaveAttribute('data-outcome', 'won');
  await page.getByTestId('arena-back').click();
  await expect(page.getByTestId('arena-result')).toHaveCount(0);
  await expect(page.getByTestId('arena-foe-foe.boar')).toHaveAttribute('aria-pressed', 'true');
  expect(await gameState(page)).toEqual(before);
});
