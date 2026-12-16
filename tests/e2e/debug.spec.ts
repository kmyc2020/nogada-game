import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { fishWithInjectedResult, gameState } from './helpers';

test('디버그 패널(?debug=1): 돈·물건 주기, 시세 멈추고 날 넘기기, 등급 바꾸기', async ({
  page,
}) => {
  // ?debug 없이는 보이지 않는다
  await page.goto('./?test=1#/work');
  await expect(page.getByTestId('screen-work')).toBeVisible();
  await expect(page.getByTestId('debug-open')).toHaveCount(0);

  await page.goto('./?test=1&debug=1#/work');
  // 새 페이지가 뜬 뒤(디버그 버튼이 보인 뒤)에 테스트 훅을 읽는다
  await expect(page.getByTestId('debug-open')).toBeVisible();
  const s0 = await gameState(page);
  expect(s0.meta.debugUsed).toBe(false);
  await page.getByTestId('debug-open').click();
  const panel = page.getByTestId('debug-panel');
  await expect(panel).toBeVisible();

  await panel.getByTestId('debug-money-10000').click();
  await expect(panel.getByTestId('debug-message')).toBeVisible();
  let s = await gameState(page);
  expect(s.player.money).toBe(s0.player.money + 10_000);
  expect(s.meta.debugUsed).toBe(true);
  await expect(panel.getByTestId('debug-used')).toBeVisible();

  await panel.getByTestId('debug-item').selectOption('ore.iron');
  await panel.getByTestId('debug-qty').fill('7');
  await panel.getByTestId('debug-give-item').click();
  await expect
    .poll(async () =>
      (await gameState(page)).inventory
        .filter((l) => l.itemId === 'ore.iron')
        .reduce((n, l) => n + l.qty, 0),
    )
    .toBe(7);

  await panel.getByTestId('debug-freeze').check();
  s = await gameState(page);
  expect(s.flags['debug.marketFrozen']).toBe(true);
  const xBefore = JSON.stringify(s.market);
  await panel.getByTestId('debug-sleep-5').click();
  await expect.poll(async () => (await gameState(page)).clock.day).toBe(6);
  s = await gameState(page);
  const xs = (m: typeof s.market) =>
    Object.values(m).flatMap((cells) => Object.values(cells).map((c) => c.x));
  expect(xs(s.market)).toEqual(xs(JSON.parse(xBefore) as typeof s.market));

  await panel.getByTestId('debug-grade').selectOption('grade.g2');
  await panel.getByTestId('debug-set-grade').click();
  await expect.poll(async () => (await gameState(page)).player.gradeId).toBe('grade.g2');

  // Esc로 닫는다
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('플레이 기록: 한 판 하면 남고, 내보내고 지울 수 있다', async ({ page }, info) => {
  await page.goto('./?test=1#/more');
  await expect(page.getByTestId('playlog-count')).toHaveText(
    '아직 기록이 없습니다. 노가다를 한 판 하면 남습니다.',
  );
  await expect(page.getByTestId('playlog-export')).toBeDisabled();

  const caught = await fishWithInjectedResult(page, 2);
  await page.getByTestId('nav-more').click();
  await expect(page.getByTestId('playlog-count')).toHaveText('기록 1판');

  if (info.project.name === 'desktop') {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('playlog-export').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^nogada-playlog-.*\.json$/);
    const file = JSON.parse(await readFile((await download.path())!, 'utf8')) as {
      kind: string;
      records: {
        jobId: string;
        siteId: string;
        day: number;
        elapsedMs: number;
        debug: boolean;
        perf: { kind: string; caught: number };
        items: { qty: number }[];
      }[];
    };
    expect(file.kind).toBe('nogada-game/playlog');
    expect(file.records).toHaveLength(1);
    const [r] = file.records;
    expect(r).toMatchObject({ jobId: 'job.fishing', day: 1, debug: false });
    expect(r!.perf).toMatchObject({ kind: 'fishing', caught: caught.length });
    expect(r!.items.reduce((n, i) => n + i.qty, 0)).toBe(caught.length);
    expect(r!.elapsedMs).toBeGreaterThanOrEqual(0);
  }

  await page.getByTestId('playlog-clear').click();
  await page.getByTestId('playlog-clear-confirm').click();
  await expect(page.getByTestId('playlog-count')).toHaveText(
    '아직 기록이 없습니다. 노가다를 한 판 하면 남습니다.',
  );
  // 게임 진행은 그대로다
  expect((await gameState(page)).stats['rounds.job.fishing']).toBe(1);
});
