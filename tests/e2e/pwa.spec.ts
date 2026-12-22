import { expect, test } from '@playwright/test';

test('한 번 열면 인터넷이 없어도 게임이 열리고 진행이 남아 있다(M7-05)', async ({
  page,
  context,
}) => {
  await page.goto('/?test=1&sw=1');
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.money = 4321;
    api.replaceState(s);
    api.flush();
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('world').locator('canvas')).toBeVisible();
  expect(await page.evaluate(() => window.__nogadaTest!.getState().player.money)).toBe(4321);
  // 나중에 받는 조각(장소 창)도 오프라인에서 열린다
  await page.goto('/?test=1&sw=1#/menu');
  await expect(page.getByTestId('app-section')).toBeVisible();
  await context.setOffline(false);
});

test('홈 화면에 추가할 수 있는 정보와 아이콘이 있다', async ({ page, request }) => {
  await page.goto('/?test=1');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const res = await request.get(new URL(href!, page.url()).href);
  const manifest = (await res.json()) as { display: string; icons: { src: string }[] };
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) {
    const png = await request.get(new URL(icon.src, page.url()).href);
    expect(png.headers()['content-type']).toBe('image/png');
  }
});
