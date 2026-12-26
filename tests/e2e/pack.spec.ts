/** M9-70: 펫 내보내기 첫 판. 저장 없이 바로 열리고, 내보내면 적이 그쪽을 보고, 끝나면 처음부터 다시 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  step: number;
  mode: string;
  foe: { x: number; y: number; face: number };
  mates: { mode: string; x: number; y: number }[];
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('강아지를 내보내면 너구리가 그쪽을 보고, 이기면 결과와 한 번 더가 나온다', async ({
  page,
}) => {
  await page.goto('./?test=1&try=pack');
  await expect.poll(async () => (await look(page))?.step).toBe(0);
  await page.keyboard.press('Digit1');
  // 자리를 잡고 나면 적의 얼굴이 강아지 쪽이다
  await expect
    .poll(async () => {
      const s = (await look(page))!;
      const m = s.mates[0]!;
      if (m.mode !== 'stand') return m.mode;
      const off = Math.atan2(m.y - s.foe.y, m.x - s.foe.x) - s.foe.face;
      return Math.cos(off) > 0.5 ? '본다' : '딴 데';
    })
    .toBe('본다');
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      ms: 90_000,
      team: 7,
      links: 2,
      clean: 3,
      down: 0,
      fled: 0,
    }),
  );
  await expect(page.getByTestId('try-result')).toContainText('합 7번');
  await expect(page.getByTestId('try-result')).toContainText('아무도 안 쓰러졌어요');
  await page.getByTestId('try-again').click();
  await expect.poll(async () => (await look(page))?.step).toBe(0);
});

test('다 키운 넷이 나가면 너구리는 별이 되고 숯덩이가 온다. 끝나면 걸린 시간이 나온다 (M9-70b)', async ({
  page,
}) => {
  await page.goto('./?test=1&try=pack.max');
  await expect.poll(async () => (await look(page))?.mode).toBe('scare');
  await page.keyboard.press('KeyF');
  await expect
    .poll(async () => (await look(page)) as unknown, { timeout: 15_000 })
    .toMatchObject({ step: 1, mode: 'fight', star: true });
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({
      ms: 70_000,
      lumpMs: 1200,
      all: 2,
      most: 2750,
      links: 4,
    }),
  );
  await expect(page.getByTestId('try-result')).toContainText('숯덩이는 1.2초');
  await expect(page.getByTestId('try-result')).toContainText('2,750');
  await page.getByTestId('try-again').click();
  await expect.poll(async () => (await look(page))?.step).toBe(0);
});
