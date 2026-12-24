import { expect, test, type Page } from '@playwright/test';
import { openPanel } from './helpers';

/** 입력이 처리되도록 애니메이션 프레임 두 번을 기다린다 */
const frames = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );

async function openLab(page: Page) {
  await openPanel(page, 'menu');
  await page.getByTestId('lab-link').click();
  await expect(page.getByTestId('panel-lab')).toBeVisible();
  await page.getByTestId('lab-start').click();
  await expect(page.getByTestId('play')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active()))
    .toBe('demo.input');
  // 창은 0.2초 동안 아래에서 떠오른다. 다 뜬 뒤에 자리를 잰다
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  );
}

/** 판을 지금까지의 성과로 끝내고 결과 칸을 읽는다 */
async function finishAndRead(page: Page) {
  await frames(page);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish());
  await expect(page.getByTestId('play')).toHaveCount(0);
  const read = async (key: string) =>
    Number(await page.getByTestId(`lab-result-${key}`).textContent());
  return {
    presses: await read('presses'),
    taps: await read('taps'),
    longPresses: await read('longPresses'),
    cancels: await read('cancels'),
    dragDistance: await read('dragDistance'),
  };
}

async function stageCenter(page: Page) {
  const box = await page.locator('.stage__canvas').boundingBox();
  if (!box) throw new Error('스테이지가 없습니다');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

test('스테이지가 화면 안에 9:16으로 들어가고 넘치지 않는다', async ({ page }) => {
  await openLab(page);
  const { box } = await stageCenter(page);
  const vp = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 0.5);
  expect(box.width / box.height).toBeCloseTo(360 / 640, 1);
  // 세로 화면에서는 거의 전체 너비를 쓴다
  if (vp.height > vp.width) expect(box.width).toBeGreaterThan(vp.width * 0.8);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
  // 그리기 버퍼는 devicePixelRatio(최대 2)를 반영한다
  const ratio = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.stage__canvas')!;
    return { buffer: c.width / c.getBoundingClientRect().width, dpr: devicePixelRatio };
  });
  expect(ratio.buffer).toBeCloseTo(Math.min(2, Math.max(1, ratio.dpr)), 1);
});

test('마우스: 클릭·길게 누르기·끌기·Space가 추상 입력으로 들어온다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '마우스·키보드는 desktop에서 확인');
  await openLab(page);
  const c = await stageCenter(page);

  await page.mouse.click(c.x, c.y);
  // 오른쪽 버튼은 무시
  await page.mouse.click(c.x, c.y, { button: 'right' });

  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();

  await page.mouse.move(c.x - 40, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x + 40, c.y, { steps: 8 });
  await page.mouse.up();

  await page.keyboard.press('Space');
  // Space가 페이지를 스크롤하지 않는다
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);

  const r = await finishAndRead(page);
  expect(r.presses).toBe(4);
  expect(r.taps).toBe(2);
  expect(r.longPresses).toBe(1);
  expect(r.cancels).toBe(0);
  expect(r.dragDistance).toBeGreaterThanOrEqual(60);
});

test('터치: 탭과 끌기가 같은 추상 입력으로 들어온다', async ({ page, browserName }, info) => {
  test.skip(info.project.name === 'desktop', '터치는 mobile·small에서 확인');
  expect(browserName).toBe('chromium');
  await openLab(page);
  const c = await stageCenter(page);

  await page.touchscreen.tap(c.x, c.y);
  await page.touchscreen.tap(c.x, c.y + 60);

  // 끌기: CDP 터치 이벤트(터치 → 포인터 이벤트 경로 그대로)
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: c.y }],
    });
  await touch('touchStart', c.x - 50);
  for (let i = 1; i <= 10; i++) await touch('touchMove', c.x - 50 + i * 10);
  await touch('touchEnd', c.x + 50);

  const r = await finishAndRead(page);
  expect(r.presses).toBe(3);
  expect(r.taps).toBe(2);
  expect(r.dragDistance).toBeGreaterThanOrEqual(80);
});

test('일시정지: 버튼·Esc·화면 숨김으로 멈추고, 멈춘 동안 입력을 받지 않는다', async ({
  page,
}, info) => {
  await openLab(page);
  const c = await stageCenter(page);

  await page.getByTestId('play-pause').click();
  await expect(page.getByTestId('play-resume')).toBeVisible();
  await page.getByTestId('play-resume').click();
  await expect(page.getByTestId('play-resume')).toHaveCount(0);

  // 화면이 숨겨지면 자동 일시정지
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('play-resume')).toBeVisible();
  expect(await page.evaluate(() => window.__nogadaTest!.minigame.isPaused())).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  // 멈춘 동안의 키 입력은 세지 않는다
  await page.keyboard.press('Space');
  await page.getByTestId('play-resume').click();

  if (info.project.name === 'desktop') {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('play-resume')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('play-resume')).toHaveCount(0);
    await page.mouse.click(c.x, c.y);
  } else {
    await page.touchscreen.tap(c.x, c.y);
  }

  // '지금 끝내기'는 지금까지의 성과로 끝낸다
  await frames(page);
  await page.getByTestId('play-pause').click();
  await page.getByTestId('play-finish').click();
  await expect(page.getByTestId('play')).toHaveCount(0);
  await expect(page.getByTestId('lab-result-presses')).toHaveText('1');
});

test('테스트 훅으로 성과를 주입해 판을 즉시 끝낸다', async ({ page }) => {
  await openLab(page);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      presses: 42,
      taps: 7,
      longPresses: 1,
      cancels: 0,
      dragDistance: 300,
      maxHoldMs: 900,
    }),
  );
  await expect(page.getByTestId('lab-result-presses')).toHaveText('42');
  await expect(page.getByTestId('lab-result-dragDistance')).toHaveText('300');
  expect(await page.evaluate(() => window.__nogadaTest!.minigame.active())).toBeNull();
});
