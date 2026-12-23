/** 필드 장면을 눌러서 걷는 도우미 (M8-08a·b E2E) */
import { expect, type Page } from '@playwright/test';
import { waitForMinigame } from './helpers';

export interface FieldView {
  phase: string;
  me: { x: number; y: number };
  nodes: { x: number; y: number; taken: boolean }[];
  pet: string | null;
  foes: { x: number; y: number; mode: string }[];
  cam: { x: number; y: number };
  stage: { width: number; height: number };
}
export const FIELD = 'field.walk';
export const fieldView = (page: Page) =>
  page.evaluate(() => window.__nogadaTest!.minigame.inspect()) as unknown as Promise<FieldView>;

/** 오늘의 적을 모두 쫓아낸 것으로 하고 다시 연다. 새로고침 뒤 그 필드에서 이어지는지도 함께 본다 */
export async function calm(page: Page) {
  await page.evaluate(() => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    for (const day of Object.values(s.fields.days)) for (const f of day.foes) f.done = true;
    api.replaceState(s);
    api.flush();
  });
  await page.reload();
  await waitForMinigame(page, FIELD);
}

/** 땅의 한 자리를 누른다(큰 화면은 그림이 커진다). 화면 밖이면 그쪽 끝을 누른다 */
export async function tapGround(page: Page, to: { x: number; y: number }) {
  const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
  const { cam, stage } = await fieldView(page);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const k = box.width / stage.width;
  await page.mouse.click(
    box.x + k * clamp(to.x - cam.x, 24, stage.width - 24),
    box.y + k * clamp(to.y - cam.y, 130, stage.height - 170),
  );
}

/** 땅을 눌러 그 자리 가까이까지 걸어간다. 다 걸은 뒤에만 다시 누른다(걷는 중에 자꾸 누르면 두 갈래 길 사이를 오간다) */
export async function walkNear(page: Page, to: { x: number; y: number }, near: number) {
  let was = { x: NaN, y: NaN };
  await expect(async () => {
    const { me } = await fieldView(page);
    const stopped = !(Math.hypot(me.x - was.x, me.y - was.y) > 2);
    was = me;
    const away = Math.hypot(me.x - to.x, me.y - to.y);
    if (away >= near && stopped) await tapGround(page, to);
    expect(away).toBeLessThan(near);
  }).toPass({ intervals: [300], timeout: 25_000 });
}
