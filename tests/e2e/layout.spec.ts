import { expect, test, type Page } from '@playwright/test';

/** M1 완료 기준 4: 이 해상도들에서 가로 스크롤·잘림이 없어야 한다 */
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 412, height: 915 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const ROUTES = ['work', 'market', 'assets', 'town', 'more'] as const;

async function overflowReport(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > vw + 1 || r.left < -1);
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
    return { scroll: document.documentElement.scrollWidth > vw, offenders };
  });
}

test.describe('반응형 레이아웃', () => {
  // 레이아웃 검사는 해상도를 직접 바꾸므로 desktop 프로젝트에서 한 번만 돈다
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'desktop 프로젝트에서만');
  });

  for (const vp of VIEWPORTS) {
    test(`${vp.width}×${vp.height}: 모든 화면에서 넘침 없음`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto('./');
      for (const route of ROUTES) {
        await page.goto(`./#/${route}`);
        await expect(page.getByTestId(`screen-${route}`)).toBeVisible();
        expect(await overflowReport(page), `${route}`).toEqual({ scroll: false, offenders: [] });
      }
      const nav = await page.getByRole('navigation', { name: '주 메뉴' }).boundingBox();
      expect(nav).not.toBeNull();
      if (vp.width < 768) {
        // 모바일: 하단 탭
        expect(nav!.y + nav!.height).toBeGreaterThan(vp.height - 2);
        expect(nav!.width).toBeGreaterThan(vp.width - 2);
      } else {
        // 태블릿·PC: 왼쪽 메뉴
        expect(nav!.x).toBeLessThan(2);
        expect(nav!.height).toBeGreaterThan(vp.height - 2);
      }
      const panel = page.getByRole('complementary', { name: '곁들임 정보' });
      if (vp.width >= 1024) await expect(panel).toBeVisible();
      else await expect(panel).toBeHidden();
    });
  }
});

test('메뉴 터치 대상은 44px 이상', async ({ page }) => {
  await page.goto('./');
  for (const route of ROUTES) {
    const box = await page.getByTestId(`nav-${route}`).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
  }
});

test('메뉴로 화면을 옮기고, 새로고침·뒤로 가기가 화면 단위로 동작한다', async ({ page }) => {
  await page.goto('./');
  // 첫 실행이라 처음 안내가 뜬다(테스트 모드가 아님)
  await page.getByTestId('intro-skip').click();
  await page.getByTestId('nav-market').click();
  await expect(page).toHaveURL(/#\/market$/);
  await expect(page.getByTestId('screen-market')).toBeVisible();
  await expect(page.getByTestId('nav-market')).toHaveAttribute('aria-current', 'page');

  await page.reload();
  await expect(page.getByTestId('screen-market')).toBeVisible();

  await page.getByTestId('nav-more').click();
  await expect(page.getByTestId('screen-more')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('screen-market')).toBeVisible();
});
