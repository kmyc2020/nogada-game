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

test('달 토끼가 시간을 멈추면 때린 것이 자국으로 쌓였다가 한 번에 들어간다 (M9-80b)', async ({
  page,
}) => {
  interface Held {
    mode: string;
    foe: { hp: number };
    hold: { phase: string; marks: number } | null;
    tally: { all: number; most: number };
  }
  const held = async () => (await look(page)) as unknown as Held;
  await page.goto('./?test=1&try=ult.now');
  await expect.poll(async () => (await held())?.hold?.phase).toBe('on');
  // 토끼가 용을 쳐도 풀릴 때까지 체력은 그대로다
  await expect.poll(async () => (await held()).hold?.marks ?? 0).toBeGreaterThan(1);
  expect((await held()).foe.hp).toBe(76_000);
  await expect.poll(async () => (await held()).tally.all, { timeout: 20_000 }).toBe(1);
  const { foe, tally } = await held();
  expect(tally.most).toBeGreaterThan(900);
  expect(foe.hp).toBeLessThanOrEqual(76_000 - tally.most);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 90_000, holds: 3, most: 14_670, turned: 28 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('14,670');
  await expect(page.getByTestId('try-result')).toContainText('돌려세운 불덩이 28개');
  await page.getByTestId('try-again').click();
  await expect.poll(async () => (await held())?.mode).toBe('enter');
});

test('용이 숨결을 참고 토끼를 부르면 눈이 뜨고, 내보내면 함께 쏜다 (M9-80b)', async ({ page }) => {
  interface Breath {
    step: number;
    mode: string;
    foe: { hp: number };
    breath: { eye: boolean };
    tally: { joint: number; most: number };
  }
  const held = async () => (await look(page)) as unknown as Breath;
  await page.goto('./?test=1&try=breath.2');
  await expect.poll(async () => (await held())?.breath.eye, { timeout: 25_000 }).toBe(true);
  await page.keyboard.press('Digit1');
  await expect.poll(async () => (await held()).tally.joint).toBe(1);
  await expect
    .poll(async () => (await held()).tally.most, { timeout: 10_000 })
    .toBeGreaterThan(5500);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 80_000, joint: 3, most: 5680, share: 0.19 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('함께 쏜 숨결 3번');
  await expect(page.getByTestId('try-result')).toContainText('5,680');
  await page.getByTestId('try-again').click();
  await expect.poll(async () => (await held())?.step).toBe(0);
});

test('1,000레벨의 용은 숨결 하나로 강한 보스의 체력을 3할 넘게 날린다 (M9-80b)', async ({
  page,
}) => {
  interface Top {
    step: number;
    foe: { hp: number; maxHp: number };
    breath: { eye: boolean };
    tally: { most: number };
  }
  const held = async () => (await look(page)) as unknown as Top;
  await page.goto('./?test=1&try=breath.3');
  await expect.poll(async () => (await held())?.breath.eye, { timeout: 25_000 }).toBe(true);
  expect((await held()).step).toBe(2);
  await page.keyboard.press('Digit1');
  await expect.poll(async () => (await held()).tally.most, { timeout: 10_000 }).toBeGreaterThan(0);
  const { foe, tally } = await held();
  expect(tally.most).toBeGreaterThan(foe.maxHp * 0.3);
  expect(foe.hp).toBeGreaterThan(0);
  await page.evaluate(() =>
    window.__nogadaTest!.minigame.finish({ ms: 40_000, joint: 1, most: 48_152, share: 0.4815 }),
  );
  await expect(page.getByTestId('try-result')).toContainText('보스 체력의 48%');
});

test('첫 숨결로 범을 이기면 용이 토끼를 인정하고, 꾹 누르면 넘어간다 (M9-80b)', async ({
  page,
}) => {
  await page.goto('./?test=1&try=breath');
  await expect.poll(async () => (await look(page))?.mode).toBe('fight');
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await look(page))?.mode, { timeout: 25_000 }).toBe('nod');
  await page.keyboard.down('Space');
  await expect
    .poll(async () => (await look(page)) as unknown, { timeout: 4000 })
    .toMatchObject({ step: 1, mode: 'enter' });
  await page.keyboard.up('Space');
});
