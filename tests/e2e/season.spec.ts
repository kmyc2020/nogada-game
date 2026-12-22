import { expect, test } from '@playwright/test';
import { e2eData as data } from './gameData';
import { closeReport, goToBed, openPanel, setup, sleepViaUi, visit } from './helpers';

// 계절(M3-01): 장부·나루터·장터·정산 리포트에 계절과 그 효과가 보인다

const { seasonLength, seasons } = data.game.calendar;

test('첫날은 봄: 장부에 다음 계절까지 남은 날이, 나루터에 제철 고기가 보인다', async ({ page }) => {
  await openPanel(page, 'book');
  const spring = seasons[0]!;
  const today = page.getByTestId('season-today');
  await expect(today).toContainText(`${spring.name} 1일째`);
  await expect(today).toContainText(`${seasons[1]!.name}까지 ${seasonLength}일`);
  await expect(today).toContainText(spring.desc);
  await visit(page, 'place.dock');
  const first = data.itemById[spring.catches[0]!.item]!;
  await expect(page.getByTestId('fishing-season')).toContainText(first.name);
});

test('계절 마지막 날 자면 정산 리포트가 새 계절을 알리고, 시세판에 계절 값이 표시된다', async ({
  page,
}) => {
  await visit(page, 'place.home');
  await setup(page, { day: seasonLength });
  await goToBed(page);
  const summer = seasons[1]!;
  await expect(page.getByTestId('report-season')).toContainText(
    `내일부터 ${summer.emoji} ${summer.name}`,
  );
  await closeReport(page);

  await visit(page, 'place.market');
  await page.getByTestId('tab-price').click();
  const p = summer.prices[0]!;
  const itemId = 'item' in p ? p.item : data.items.find((x) => x.category === p.category)!.id;
  const pct = Math.round((p.mul - 1) * 100);
  await expect(page.getByTestId(`price-${itemId}`).getByTestId('price-seasonal')).toContainText(
    `${Math.abs(pct)}%`,
  );
  await openPanel(page, 'book');
  await expect(page.getByTestId('season-today')).toContainText(`${summer.name} 1일째`);
  // 다른 날 자면 계절 알림이 없다
  await sleepViaUi(page);
  await openPanel(page, 'book');
  await expect(page.getByTestId('season-today')).toContainText(`${summer.name} 2일째`);
});
