import { expect, test } from '@playwright/test';
import { freshPet } from '../../src/core/pets';
import { ringText } from '../../src/ui/ringText';
import { e2eData } from './gameData';
import { gameState, visit, waitForMinigame, openGame } from './helpers';

const { masters } = e2eData.ring;
const [first, second] = masters;
const KINDS = ['pet.puppy', 'pet.otter', 'pet.goat'];

test('펫 셋을 골라 고수와 겨루고, 이기면 앞장선 펫이 재주를 배운다(M9-06)', async ({ page }) => {
  await openGame(page);
  await page.evaluate(
    (owned) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = 'grade.g3';
      s.pets.owned = owned;
      s.pets.nextNo = 4;
      api.replaceState(s);
    },
    KINDS.map((kind, i) => freshPet(i + 1, kind, 'light', 1)),
  );
  await visit(page, 'place.ring');
  const go = page.getByTestId(`ring-go-${first!.id}`);
  // 둘째 펫을 앞장세운다
  await page.getByTestId('ring-pet-1').click();
  await expect(go).toBeDisabled();
  await page.getByTestId('ring-pet-1').click();
  await go.click();
  await waitForMinigame(page, 'pet.ring');
  // 하다가 나가도 데리고 나온 셋은 그대로다
  await page.reload();
  await visit(page, 'place.ring');
  await page.getByTestId('ring-resume').click();
  await waitForMinigame(page, 'pet.ring');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: false }));
  await expect(page.getByTestId('ring-heard')).toContainText(first!.tips[0]);
  await page.getByTestId('ring-close').click();

  await go.click();
  await waitForMinigame(page, 'pet.ring');
  await page.evaluate(() => window.__nogadaTest!.minigame.finish({ won: true }));
  await expect(page.getByTestId('ring-art')).toBeVisible();
  await page.getByTestId('ring-close').click();
  await expect(page.getByTestId('ring-rung')).toContainText(ringText.rung(1, masters.length));
  await expect(page.getByTestId('ring-next')).toContainText(second!.name);
  const { pets } = await gameState(page);
  expect(pets.owned.find((p) => p.no === 2)!.skills.known).toContain(first!.skill);
});
