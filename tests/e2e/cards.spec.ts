import { expect, test } from '@playwright/test';
import { cardText as t } from '../../src/ui/fairText';
import { e2eData } from './gameData';
import { gameState, visit, waitForMinigame, openGame } from './helpers';

const { cards } = e2eData;

test('저녁 주막에서 달래와 그림패를 두고, 받은 패로 묶음을 짠다(M9-20d)', async ({ page }) => {
  await openGame(page);
  await page.evaluate((hour) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    s.player.gradeId = 'grade.g5';
    s.stats['money.earned'] = 10_000;
    s.clock.hour = hour;
    api.replaceState(s);
  }, cards.fromHour);
  await visit(page, 'place.inn');
  await page.getByTestId('tab-cards').click();
  await page.getByTestId('cards-go-cards.dallae').click();
  await waitForMinigame(page, 'fair');

  // 하다가 나가도 같은 판을 다시 둔다
  await page.reload();
  await visit(page, 'place.inn');
  await page.getByTestId('cards-resume').click();
  await waitForMinigame(page, 'fair');

  // 손으로 한 번 말하고 한 번 믿는다
  type Seen = { buttons: { id: string; x: number; y: number; w: number; h: number }[] };
  const press = async (id: string) => {
    const find = () =>
      page.evaluate(
        (want) =>
          (window.__nogadaTest!.minigame.inspect() as Seen).buttons.find((b) => b.id === want),
        id,
      );
    await expect.poll(find).toBeTruthy();
    const b = (await find())!;
    const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
    const k = box.width / 360;
    await page.mouse.click(box.x + (b.x + b.w / 2) * k, box.y + (b.y + b.h / 2) * k);
  };
  await press('hand-0');
  await press('say-turtle');
  await press('believe');
  await expect
    .poll(() =>
      page.evaluate(
        () => (window.__nogadaTest!.minigame.inspect() as { game: { round: number } }).game.round,
      ),
    )
    .toBe(1);
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  await expect(page.getByTestId('cards-prize')).toContainText(t.got);
  await page.getByTestId('cards-close').click();

  await page.getByTestId('drop-card.magpie').click();
  // 다 못 채운 묶음으로는 못 앉고, 채우면 바로 저장된다
  await expect(page.getByTestId('cards-go-cards.dallae')).toBeDisabled();
  await page.getByTestId('add-card.bear').click();
  await expect(page.getByTestId('cards-problem')).toHaveCount(0);
  await expect(page.getByTestId('cards-go-cards.dallae')).toBeEnabled();
  const s = await gameState(page);
  expect(s.cards).toMatchObject({ at: null, bouts: 1, wins: { 'cards.dallae': 1 } });
  expect(s.cards.deck).toMatchObject({ 'card.magpie': 1, 'card.bear': 1 });
});
