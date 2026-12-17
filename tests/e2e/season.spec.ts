import { expect, test, type Page } from '@playwright/test';
import { e2eData as data } from './gameData';
import { sleepViaUi } from './helpers';

// 계절(M3-01): 오늘 카드·낚시 카드·장터·정산 리포트에 계절과 그 효과가 보인다

async function setDay(page: Page, day: number) {
  await page.evaluate((d) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.clock.day = d;
    api.replaceState(s);
  }, day);
}

const { seasonLength, seasons } = data.game.calendar;

test('첫날은 봄: 오늘 카드에 다음 계절까지 남은 날과 제철 고기가 보인다', async ({ page }) => {
  await page.goto('./?test=1#/work');
  const spring = seasons[0]!;
  const today = page.getByTestId('season-today');
  await expect(today).toContainText(`${spring.name} 1일째`);
  await expect(today).toContainText(`${seasons[1]!.name}까지 ${seasonLength}일`);
  await expect(today).toContainText(spring.desc);
  const first = data.itemById[spring.catches[0]!.item]!;
  await expect(page.getByTestId('fishing-season')).toContainText(first.name);
});

test('계절 마지막 날 자면 정산 리포트가 새 계절을 알리고, 장터에 계절 값이 표시된다', async ({
  page,
}) => {
  await page.goto('./?test=1#/work');
  await setDay(page, seasonLength);
  await page.getByTestId('sleep').click();
  const confirm = page.getByTestId('sleep-confirm');
  const report = page.getByTestId('day-report');
  await expect(confirm.or(report)).toBeVisible();
  if (await confirm.isVisible()) await page.getByTestId('sleep-yes').click();
  const summer = seasons[1]!;
  await expect(page.getByTestId('report-season')).toContainText(
    `내일부터 ${summer.emoji} ${summer.name}`,
  );
  await page.getByTestId('report-close').click();

  await page.getByTestId('nav-market').click();
  await expect(page.getByTestId('season-today')).toContainText(`${summer.name} 1일째`);
  const p = summer.prices[0]!;
  const itemId = 'item' in p ? p.item : data.items.find((x) => x.category === p.category)!.id;
  const pct = Math.round((p.mul - 1) * 100);
  await expect(page.getByTestId(`price-${itemId}`).getByTestId('price-seasonal')).toContainText(
    `${Math.abs(pct)}%`,
  );
  // 다른 날 자면 계절 알림이 없다
  await sleepViaUi(page);
  await page.getByTestId('nav-work').click();
  await expect(page.getByTestId('season-today')).toContainText(`${summer.name} 2일째`);
});
