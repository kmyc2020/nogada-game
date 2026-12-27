/** M9-83 ②: 진짜 나루 낚시에서 물이 검어지고, 계속 감으면 끌려간다. 이긴 것은 결과 창에 구경값과 잉어로 남는다 */
import { expect, test, type Page } from '@playwright/test';

interface Seen {
  phase: string;
  gauge: number | null;
  tension: number | null;
  castIndex: number;
}
const look = (page: Page) =>
  page.evaluate(
    () => (window.__nogadaTest?.minigame.inspect() ?? null) as unknown,
  ) as Promise<Seen | null>;

test('낚시하다 끌려가고, 이기면 구경값과 큰 잉어를 받는다', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('./?test=1&how=0&try=drag');
  await page.getByTestId('fishing-start').click();
  await expect.poll(async () => (await look(page))?.phase ?? null).toBe('ready');
  let down = false;
  await expect
    .poll(
      async () => {
        const v = (await look(page))!;
        // 던지고, 물면 당기고, 장력을 가운데쯤에 둔다. 물이 검어지면 놓지 않는다
        const want =
          v.phase === 'charging'
            ? v.gauge! < 0.2
            : v.phase === 'reeling'
              ? v.tension! < 50
              : ['ready', 'bite', 'dark', 'yank'].includes(v.phase);
        if (want !== down) await page.keyboard[want ? 'down' : 'up']('Space');
        down = want;
        return v.phase;
      },
      { timeout: 45_000, intervals: [40] },
    )
    .toBe('mishap');
  await page.evaluate(() => {
    const { minigame } = window.__nogadaTest!;
    const { mishap } = minigame.plan() as { mishap: { cast: number } };
    minigame.finish({
      casts: mishap.cast + 1,
      catches: [],
      missed: 0,
      broke: 0,
      escaped: 0,
      mishap: { end: 'won', at: mishap.cast },
    });
  });
  await expect(page.getByTestId('round-items')).toContainText('팔뚝만 한 잉어');
  await expect(page.getByTestId('round-pay')).toContainText('냥');
});
