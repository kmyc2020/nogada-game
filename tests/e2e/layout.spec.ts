import { expect, test, type Page } from '@playwright/test';
import maps from '../../src/data/maps.json' with { type: 'json' };
import { openPanel, setup, standIn, visit, openGame } from './helpers';

/** M1 완료 기준 4: 이 해상도들에서 가로 스크롤·잘림이 없어야 한다 */
const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 375, height: 667 },
  { width: 412, height: 915 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1920, height: 1080 },
];
const PANELS = ['map', 'bag', 'book', 'menu'] as const;
const PLACES = maps.maps[0]!.places.map((p) => p.id);

async function overflowReport(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const offenders = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > vw + 1 || r.left < -1);
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
    const w = document.querySelector('.window')?.getBoundingClientRect();
    return {
      scroll:
        document.documentElement.scrollWidth > vw || document.documentElement.scrollHeight > vh,
      windowOut: !!w && (w.top < 0 || w.bottom > vh + 1),
      offenders,
    };
  });
}
const FITS = { scroll: false, windowOut: false, offenders: [] };

test.describe('반응형 레이아웃', () => {
  // 레이아웃 검사는 해상도를 직접 바꾸므로 desktop 프로젝트에서 한 번만 돈다
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'desktop 프로젝트에서만');
  });

  for (const vp of VIEWPORTS) {
    test(`${vp.width}×${vp.height}: 마을과 모든 창에서 넘침 없음`, async ({ page }) => {
      await page.setViewportSize(vp);
      await openGame(page);
      await setup(page, {
        gradeId: 'grade.g4',
        money: 500_000,
        inventory: [
          { itemId: 'fish.mackerel', qty: 40, age: 0, quality: 0 },
          { itemId: 'ore.iron', qty: 20, age: 0, quality: 0 },
        ],
      });
      await expect.poll(() => overflowReport(page), '마을').toEqual(FITS);
      for (const panel of PANELS) {
        await openPanel(page, panel);
        await expect.poll(() => overflowReport(page), panel).toEqual(FITS);
      }
      for (const place of PLACES) {
        await visit(page, place);
        await expect.poll(() => overflowReport(page), place).toEqual(FITS);
      }
      // 마을 그림은 화면을 가득 채운다
      const world = (await page.getByTestId('world').boundingBox())!;
      expect(world.width).toBeGreaterThanOrEqual(vp.width - 1);
      expect(world.height).toBeGreaterThanOrEqual(vp.height - 1);
    });
  }

  for (const map of maps.maps.slice(1))
    test(`${map.region}: 모든 창에서 넘침 없음(360×640)`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await openGame(page);
      await setup(page, { money: 500_000 });
      await standIn(page, map.region);
      await expect.poll(() => overflowReport(page), '마을').toEqual(FITS);
      for (const place of map.places) {
        await visit(page, place.id);
        await expect.poll(() => overflowReport(page), place.id).toEqual(FITS);
      }
    });
});

test('화면 단추와 창 닫기 단추의 터치 대상은 44px 이상', async ({ page }) => {
  await openGame(page);
  for (const id of [
    'open-map',
    'open-bag',
    'open-book',
    'open-menu',
    'enter',
    'todo',
    'act-attack',
    'act-dash',
    'act-run',
    'act-throw',
  ]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.height, id).toBeGreaterThanOrEqual(44);
    expect(box.width, id).toBeGreaterThanOrEqual(44);
  }
  await visit(page, 'place.market');
  const buttons = page.locator('.window button:visible');
  for (let i = 0; i < (await buttons.count()); i++) {
    const box = (await buttons.nth(i).boundingBox())!;
    // 창이 올라오는 동안 재면 43.99999처럼 나온다
    expect(
      Math.round(box.height * 10) / 10,
      await buttons.nth(i).innerText(),
    ).toBeGreaterThanOrEqual(44);
  }
});

test('창을 열고, 새로고침·뒤로 가기가 창 단위로 동작한다', async ({ page }) => {
  await page.goto('./');
  // 새 게임이라 첫 5분이 뜬다(테스트 모드가 아님)
  await page.getByTestId('intro-skip').click();
  await page.getByTestId('first-go').click();
  await page.getByTestId('open-bag').click();
  await expect(page).toHaveURL(/#\/bag$/);
  await expect(page.getByTestId('panel-bag')).toBeVisible();

  await page.reload();
  await expect(page.getByTestId('panel-bag')).toBeVisible();

  await page.goBack();
  await expect(page.getByTestId('panel-bag')).toHaveCount(0);
  await expect(page.getByTestId('world')).toBeVisible();
});

test('첫 화면이 그려지자마자 주소가 바뀌어도 그 창이 열린다', async ({ page }) => {
  await page.addInitScript(() => {
    const o = new MutationObserver(() => {
      if (!document.querySelector('[data-testid="world"]')) return;
      o.disconnect();
      window.location.hash = '#/bag';
    });
    o.observe(document, { childList: true, subtree: true });
  });
  await openGame(page);
  await expect(page.getByTestId('panel-bag')).toBeVisible();
});

test('마을이 바뀌어 창이 닫히는 순간에 연 새 창은 닫히지 않는다', async ({ page }) => {
  await openPanel(page, 'map');
  await visit(page, 'place.trail');
  await page.evaluate(async () => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g5';
    s.player.regionId = 'region.soljae';
    // 옛 창이 화면에서 사라지자마자, 뒷정리가 돌기 전에 새 창을 연다
    const gone = new Promise<void>((done) => {
      new MutationObserver((_, seen) => {
        if (document.querySelector('[data-place]')) return;
        seen.disconnect();
        window.location.hash = '#/at/place.sol_smith';
        done();
      }).observe(document.body, { childList: true, subtree: true });
    });
    api.replaceState(s);
    await gone;
  });
  await page.waitForTimeout(300);
  await expect(page.locator('[data-place="place.sol_smith"]')).toBeVisible();
});
