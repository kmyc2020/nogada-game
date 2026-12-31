import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openPanel, visit } from './helpers';

/** 며칠 진행해 상태를 바꾼다(예금·정산·시세 변화) */
async function playSomeDays(page: Page) {
  await openPanel(page, 'menu');
  await expect(page.getByTestId('save-menu')).toBeVisible();
  await page.evaluate(() => {
    const t = window.__nogadaTest!;
    const s = structuredClone(t.getState());
    // 넉살의 부름(M9-111)은 할 일 맨 앞에 선다. 그 시험은 ledger-page가 하고 여기서는 마친 것으로 둔다
    s.folk.who['folk.neoksal'] = { step: 2, day: 1, put: 0 };
    t.replaceState(s);
    t.dispatch({ type: 'bank/deposit', amount: 150 });
    t.dispatch({ type: 'day/sleep' });
    t.dispatch({ type: 'day/sleep' });
  });
  await expect(page.getByTestId('status-day')).toHaveText('3일차');
  return page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
}

async function startNewGame(page: Page) {
  await page.getByRole('button', { name: '새 게임 시작' }).click();
  await page.getByRole('button', { name: '네, 시작합니다' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('1일차');
  // 빈 칸에서 새로 시작하므로 창이 닫히고 마을에 선다(M9-01)
  await expect(page.getByTestId('panel-menu')).toHaveCount(0);
  await openPanel(page, 'menu');
}

test('코드 내보내기 → 새 게임 → 코드 불러오기 → 상태가 완전히 같다', async ({ page }) => {
  const before = await playSomeDays(page);

  await page.getByRole('button', { name: '저장 코드 복사' }).click();
  const code = await page.getByTestId('export-code').inputValue();
  expect(code).toMatch(/^NG1\./);
  await expect(page.getByTestId('last-export')).toHaveText('오늘 저장을 내보냈습니다.');

  await startNewGame(page);

  await page.getByTestId('import-code').fill(code);
  await page.getByRole('button', { name: '코드 읽기' }).click();
  await expect(page.getByTestId('save-preview')).toContainText('3일차');
  await page.getByRole('button', { name: '이 저장으로 바꾸기' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('3일차');

  const after = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  expect(after).toBe(before);

  // 새로고침해도 불러온 저장에서 이어진다
  await page.reload();
  await expect(page.getByTestId('status-day')).toHaveText('3일차');
});

test('잘린 코드는 거부하고 지금 진행은 그대로 둔다', async ({ page }) => {
  const before = await playSomeDays(page);
  await page.getByRole('button', { name: '저장 코드 복사' }).click();
  const code = await page.getByTestId('export-code').inputValue();

  await page.getByTestId('import-code').fill(code.slice(0, code.length - 30));
  await page.getByRole('button', { name: '코드 읽기' }).click();
  await expect(page.getByTestId('import-error')).toBeVisible();
  await expect(page.getByTestId('save-preview')).toHaveCount(0);
  const after = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  expect(after).toBe(before);
});

test('파일로 내보내고 파일로 불러온다', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', '다운로드는 desktop에서 확인(모바일은 공유 시트)');
  const before = await playSomeDays(page);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '파일로 내보내기' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^nogada-save-day3-\d{8}\.json$/);
  const path = testInfo.outputPath('save.json');
  await file.saveAs(path);
  const bytes = readFileSync(path);
  expect(JSON.parse(bytes.toString('utf8')).format).toBe('nogada-save');

  await startNewGame(page);
  // 출력 경로에 한글(테스트 제목)이 들어가면 Chromium이 경로 지정 파일을 무시하므로 내용으로 넘긴다.
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: file.suggestedFilename(), mimeType: 'application/json', buffer: bytes });
  await expect(page.getByTestId('save-preview')).toContainText('3일차');
  await page.getByRole('button', { name: '이 저장으로 바꾸기' }).click();
  const after = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  expect(after).toBe(before);
});

test('새 게임은 확인을 거치고, 이전 진행은 제 칸에 그대로 남아 시작 화면에서 이어 한다', async ({
  page,
}) => {
  await playSomeDays(page);
  // 마을에 서면 그동안의 일로 별명이 붙는다(이틀을 쉬었다). 붙은 뒤의 저장과 견준다
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('toast')).toContainText('별명');
  const before = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  await openPanel(page, 'menu');
  await page.getByRole('button', { name: '새 게임 시작' }).click();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('3일차');

  await startNewGame(page);
  await expect(page.getByTestId('slot-now')).toContainText('저장 2');
  await page.getByTestId('to-title').click();
  await page.getByTestId('title-load').click();
  await page.getByTestId('slot-1').getByRole('button', { name: /3일차/ }).click();
  await expect(page.getByTestId('status-day')).toHaveText('3일차');
  await page.waitForFunction(() => !!window.__nogadaTest);
  const after = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.getState()));
  expect(after).toBe(before);
});

test('자동 백업으로 되돌릴 수 있다', async ({ page }) => {
  await playSomeDays(page);
  await page.getByRole('button', { name: '이 백업으로 되돌리기' }).first().click();
  await expect(page.getByTestId('save-preview')).toContainText('2일차');
  await page.getByRole('button', { name: '이 저장으로 바꾸기' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
});

test('예전 버전(v1) 저장 파일도 불러와 최신 버전으로 이어 한다', async ({ page }) => {
  const bytes = readFileSync(new URL('../fixtures/saves/v1.json', import.meta.url));
  const old = JSON.parse(bytes.toString('utf8')) as { state: { player: { money: number } } };
  await openPanel(page, 'menu');
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: 'v1.json', mimeType: 'application/json', buffer: bytes });
  await expect(page.getByTestId('save-preview')).toContainText('3일차');
  await page.getByRole('button', { name: '이 저장으로 바꾸기' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('3일차');
  const s = await page.evaluate(() => window.__nogadaTest!.getState());
  expect(s.meta.saveVersion).toBeGreaterThan(1);
  expect(s.player.money).toBe(old.state.player.money);
  expect(s.bank.terms).toEqual([]);
  // 불러온 저장으로 계속 플레이할 수 있다
  await visit(page, 'place.dock');
  await expect(page.getByTestId('fishing-start')).toBeEnabled();
});

test('M2 마지막 저장(v4)을 불러오면 밭·가게·대출이 빈 채로 이어 하고, 맡은 의뢰는 남는다(M3-10)', async ({
  page,
}) => {
  const bytes = readFileSync(new URL('../fixtures/saves/v4.json', import.meta.url));
  const old = JSON.parse(bytes.toString('utf8')) as {
    state: { player: { money: number }; quests: { active: unknown[] } };
  };
  await openPanel(page, 'menu');
  await page
    .getByTestId('import-file')
    .setInputFiles({ name: 'v4.json', mimeType: 'application/json', buffer: bytes });
  await expect(page.getByTestId('save-preview')).toContainText('3일차');
  await page.getByRole('button', { name: '이 저장으로 바꾸기' }).click();
  await expect(page.getByTestId('status-day')).toHaveText('3일차');
  const s = await page.evaluate(() => window.__nogadaTest!.getState());
  expect(s.player.money).toBe(old.state.player.money);
  expect(s.quests.active).toHaveLength(old.state.quests.active.length);
  expect(s.farm.plantings).toEqual([]);
  expect(s.shop.spotId).toBeNull();
  expect(s.bank.loan).toBeNull();
  await visit(page, 'place.hall');
  await expect(page.getByTestId('grade-now')).toContainText('좌판상');
});
