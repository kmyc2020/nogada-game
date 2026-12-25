import { expect, test } from '@playwright/test';
import { openGame } from './helpers';
// window.__nogadaTest 타입
import type {} from '../../src/ui/testHooks';

test('새로고침하면 자동 저장에서 이어진다', async ({ page }) => {
  await openGame(page);
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  await page.evaluate(() => window.__nogadaTest!.dispatch({ type: 'day/sleep' }));
  await expect(page.getByTestId('status-day')).toHaveText('2일차');

  await page.reload();
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  expect(keys).toContain('nogada-game/v1/save');
  expect(keys.every((k) => k.startsWith('nogada-game/'))).toBe(true);
});

test('행동 뒤 화면을 숨기면(앱 전환) 바로 저장된다', async ({ page }) => {
  await openGame(page);
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  const seed = await page.evaluate(() => window.__nogadaTest!.getState().meta.seed);
  await page.evaluate(() => {
    window.__nogadaTest!.dispatch({ type: 'bank/deposit', amount: 100 });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('nogada-game/v1/save')!));
  expect(saved.state.meta.seed).toBe(seed);
  expect(saved.state.bank.deposit).toBe(100);
});

test('손상된 저장은 복구 화면을 띄우고, 새 게임을 고르면 손상본은 백업으로 옮긴다', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('nogada-game/v1/save', 'NG1.broken.00000000');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('./');
  await expect(page.getByTestId('recovery')).toBeVisible();
  await page.getByRole('button', { name: '새 게임 시작' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  const backup = await page.evaluate(() => localStorage.getItem('nogada-game/v1/backup/0'));
  expect(backup).toBe('NG1.broken.00000000');
});
