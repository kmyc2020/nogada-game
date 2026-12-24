import { expect, test } from '@playwright/test';

test('첫 누름부터 소리가 켜지고, 끄면 멈춘 채로 기억한다(M9-03)', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    const made: AudioContext[] = [];
    Object.assign(window, { made });
    window.AudioContext = class extends Real {
      constructor() {
        super();
        made.push(this);
      }
    };
  });
  const states = () =>
    page.evaluate(() => (window as unknown as { made: AudioContext[] }).made.map((c) => c.state));

  const speaker = page.waitForResponse(/speaker/);
  await page.goto('/?test=1#/menu');
  await speaker;
  expect(await states()).toEqual([]);
  await expect(async () => {
    await page.getByTestId('comfort-sound-soft').click();
    expect(await states()).toEqual(['running']);
  }).toPass();
  await page.getByTestId('comfort-sound-off').click();
  await expect.poll(states).toEqual(['suspended']);
  await expect(page.getByTestId('comfort-nature')).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('comfort-sound-off')).toHaveAttribute('aria-pressed', 'true');
});
