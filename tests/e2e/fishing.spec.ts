import { expect, test, type Page } from '@playwright/test';
// window.__nogadaTest 타입
import type {} from '../../src/ui/testHooks';

type Device = 'mouse' | 'space' | 'touch';

interface View {
  phase: string;
  gauge: number | null;
  tension: number | null;
  caught: number;
}

/** 누르기·떼기를 장치별 실제 입력으로 보낸다 */
async function controller(page: Page, device: Device) {
  const box = await page.locator('.stage__canvas').boundingBox();
  if (!box) throw new Error('스테이지가 없습니다');
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.6;
  if (device === 'mouse') {
    await page.mouse.move(x, y);
    return { press: () => page.mouse.down(), release: () => page.mouse.up() };
  }
  if (device === 'space') {
    return { press: () => page.keyboard.down(' '), release: () => page.keyboard.up(' ') };
  }
  const cdp = await page.context().newCDPSession(page);
  return {
    press: () =>
      cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }),
    release: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  };
}

/** 실제 입력으로 한 마리를 낚을 때까지 플레이한다(찌·장력은 테스트 훅으로 본다) */
async function catchOne(page: Page, device: Device) {
  const { press, release } = await controller(page, device);
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as {
    safeLow: number;
    safeHigh: number;
  };
  const mid = (plan.safeLow + plan.safeHigh) / 2;
  let down = false;
  const set = async (want: boolean) => {
    if (want === down) return;
    down = want;
    await (want ? press() : release());
  };
  const deadline = Date.now() + 35_000;
  for (;;) {
    const v = (await page.evaluate(() => window.__nogadaTest!.minigame.inspect())) as View | null;
    if (!v) throw new Error('판이 끝났습니다');
    if (v.caught >= 1) break;
    if (Date.now() > deadline) throw new Error(`시간 초과: ${JSON.stringify(v)}`);
    switch (v.phase) {
      case 'ready':
        await set(true);
        break;
      case 'charging':
        // 가까이 던져 대나무 낚싯대로 낚을 수 있는 고기를 노린다
        if ((v.gauge ?? 0) >= 0.12) await set(false);
        break;
      case 'bite':
        await set(true);
        break;
      case 'reeling': {
        const tension = v.tension ?? mid;
        await set(down ? tension < mid + 10 : tension < mid - 10);
        break;
      }
      default:
        await set(false);
    }
  }
  await set(false);
}

async function openWork(page: Page) {
  await page.goto('./?test=1#/work');
  await expect(page.getByTestId('job-fishing')).toBeVisible();
}

async function startRound(page: Page) {
  await page.getByTestId('fishing-start').click();
  await expect(page.getByTestId('play')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active()))
    .toBe('job.fishing');
}

const state = (page: Page) => page.evaluate(() => window.__nogadaTest!.getState());

for (const device of ['mouse', 'space', 'touch'] as const) {
  test(`실제 입력(${device})으로 던지고 챔질하고 감아서 한 마리를 낚는다`, async ({
    page,
  }, info) => {
    const touch = info.project.name !== 'desktop';
    test.skip(touch !== (device === 'touch'), '마우스·Space는 desktop, 터치는 mobile·small');
    test.setTimeout(60_000);
    await openWork(page);
    await expect(page.getByTestId('equipped-rod')).toHaveText('대나무 낚싯대');
    await startRound(page);
    await catchOne(page, device);
    // 판을 지금까지의 성과로 끝낸다(남은 미끼를 쓰지 않음)
    await page.evaluate(() => window.__nogadaTest!.minigame.finish());
    await expect(page.getByTestId('play')).toHaveCount(0);
    await expect(page.getByTestId('round-items')).toBeVisible();

    const s = await state(page);
    expect(s.clock.hour).toBe(9);
    expect(s.jobs.active).toBeNull();
    expect(s.inventory.reduce((n, lot) => n + lot.qty, 0)).toBeGreaterThanOrEqual(1);
    expect(Number(await page.getByTestId('round-casts').textContent())).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('status-clock')).toContainText('9시');
  });
}

test('미끼를 다 쓰면 판이 저절로 끝난다: 시간 제한 없음, 느린 챔질(0.7초)도 성공', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '마우스 한 장치로 충분(터치 경로는 위에서 확인)');
  test.setTimeout(120_000);
  await openWork(page);
  await expect(page.getByTestId('job-fishing')).toContainText('미끼 5개');
  await startRound(page);
  const { press, release } = await controller(page, 'mouse');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as {
    safeLow: number;
    safeHigh: number;
    casts: unknown[];
  };
  const mid = (plan.safeLow + plan.safeHigh) / 2;
  let down = false;
  const set = async (want: boolean) => {
    if (want === down) return;
    down = want;
    await (want ? press() : release());
  };
  let biteSeen: number | null = null;
  const deadline = Date.now() + 100_000;
  for (;;) {
    const v = (await page.evaluate(() => window.__nogadaTest!.minigame.inspect())) as
      (View & { baitLeft: number }) | null;
    if (!v) break; // 판이 끝났다
    if (Date.now() > deadline) throw new Error(`시간 초과: ${JSON.stringify(v)}`);
    if (v.phase !== 'bite') biteSeen = null;
    switch (v.phase) {
      case 'ready':
        await set(true);
        break;
      case 'charging':
        if ((v.gauge ?? 0) >= 0.12) await set(false);
        break;
      case 'bite':
        // 사람처럼 늦게 반응한다
        biteSeen ??= Date.now();
        if (Date.now() - biteSeen >= 700) await set(true);
        break;
      case 'reeling': {
        const tension = v.tension ?? mid;
        await set(down ? tension < mid + 10 : tension < mid - 10);
        break;
      }
      default:
        await set(false);
    }
  }
  await set(false);
  await expect(page.getByTestId('play')).toHaveCount(0);
  await expect(page.getByTestId('round-casts')).toHaveText(String(plan.casts.length));
  const s = await state(page);
  expect(s.clock.hour).toBe(9);
  expect(s.stats['rounds.job.fishing']).toBe(1);
  // 입질을 놓친 것이 없어야 한다(느린 반응도 챔질 여유 안)
  await expect(page.getByTestId('round-summary')).not.toContainText('입질 놓침 1');
});

test('빈손으로 끝내도 1시간이 지나고, 결과가 보인다', async ({ page }) => {
  await openWork(page);
  await startRound(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('round-summary')).toContainText('아무것도 낚지 못했습니다');
  expect((await state(page)).clock.hour).toBe(9);
});

test('새로고침으로 끊긴 판은 같은 판으로 다시 시작하거나 시간 없이 그만둔다', async ({ page }) => {
  await openWork(page);
  await startRound(page);
  const plan1 = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.minigame.plan()));
  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await expect(page.getByTestId('job-pending')).toBeVisible();
  await expect(page.getByTestId('fishing-start')).toBeDisabled();
  await expect(page.getByTestId('sleep')).toBeDisabled();

  await page.getByRole('button', { name: '다시 시작' }).click();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active()))
    .toBe('job.fishing');
  const plan2 = await page.evaluate(() => JSON.stringify(window.__nogadaTest!.minigame.plan()));
  expect(plan2).toBe(plan1);

  await page.evaluate(() => window.__nogadaTest!.flush());
  await page.reload();
  await page.getByRole('button', { name: '그만두기' }).click();
  await expect(page.getByTestId('job-pending')).toHaveCount(0);
  const s = await state(page);
  expect(s.jobs.active).toBeNull();
  expect(s.clock.hour).toBe(8);
});

test('잠긴 자리는 고를 수 없고, 해가 지면 시작할 수 없으며, 잠자면 다음 날', async ({ page }) => {
  await openWork(page);
  const breakwater = page.getByRole('radio', { name: /방파제 끝/ });
  await expect(breakwater).toBeDisabled();
  await expect(page.getByTestId('job-fishing').getByText("'좌판상' 등급부터")).toBeVisible();

  // 남은 시간을 다 쓴다(빈 판 12번)
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => {
      const t = window.__nogadaTest!;
      t.dispatch({ type: 'job/start', jobId: 'job.fishing', zoneId: 'zone.dock' });
      t.dispatch({
        type: 'job/complete',
        result: { casts: 0, catches: [], missed: 0, broke: 0, escaped: 0 },
      });
    });
  }
  await expect(page.getByTestId('fishing-start')).toBeDisabled();
  await expect(page.getByText('오늘은 해가 졌습니다')).toBeVisible();

  // 해가 졌으면 묻지 않고 바로 잔다 → 정산 리포트
  await page.getByTestId('sleep').click();
  await expect(page.getByTestId('day-report')).toContainText('1일차 정산');
  await page.getByTestId('report-close').click();
  await expect(page.getByTestId('status-day')).toHaveText('2일차');
  await expect(page.getByTestId('fishing-start')).toBeEnabled();
});
