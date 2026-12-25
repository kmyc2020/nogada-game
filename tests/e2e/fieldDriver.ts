/** 필드 장면을 눌러서 걷는 도우미 (M8-08a·b E2E) */
import { type Page } from '@playwright/test';
import { waitForMinigame } from './helpers';

export interface FieldView {
  phase: string;
  me: { x: number; y: number };
  nodes: { x: number; y: number; taken: boolean }[];
  pet: string | null;
  foes: { x: number; y: number; mode: string }[];
  /** 싸우는 동안만 있다. 자리는 싸움터(origin) 기준 */
  duel: { foe: { x: number; y: number } } | null;
  origin: { x: number; y: number } | null;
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

/** 오른쪽 아래 단추들이 차지하는 넓이와 높이. 맨 위의 '사용' 단추와 그 둘레 덤까지다 */
const BUTTONS_WIDE = 240;
const BUTTONS_TALL = 200;
/** 왼쪽 아래 스틱과 그 위의 달리기 단추 */
const STICK_WIDE = 90;
const STICK_TALL = 225;
/** 단추가 없는 자리에서 화면 아래에 남기는 틈 */
const FOOT = 170;

/** 땅의 한 자리를 누른다(큰 화면은 그림이 커진다). 화면 밖이면 그쪽 끝을 누른다 */
export async function tapGround(page: Page, to: { x: number; y: number }) {
  const box = (await page.getByTestId('minigame-stage').locator('canvas').boundingBox())!;
  const { cam, stage } = await fieldView(page);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const k = box.width / stage.width;
  const x = clamp(to.x - cam.x, 24, stage.width - 24);
  const foot = x < STICK_WIDE ? STICK_TALL : x > stage.width - BUTTONS_WIDE ? BUTTONS_TALL : FOOT;
  await page.mouse.click(box.x + k * x, box.y + k * clamp(to.y - cam.y, 130, stage.height - foot));
}

/** 눌러도 이만큼 거듭 제자리면 길이 막힌 것이다 */
const STUCK = 12;

/**
 * 땅을 눌러 그 자리 가까이까지 걸어간다. 다 걸은 뒤에만 다시 누른다(걷는 중에 자꾸 누르면 두 갈래 길 사이를 오간다).
 * 굽은 갱도는 제대로 걸어도 20초가 넘으므로, 걸린 시간이 아니라 제자리에 멈춘 것으로 막힘을 가린다
 */
export async function walkNear(page: Page, to: { x: number; y: number }, near: number) {
  let was = { x: NaN, y: NaN };
  for (let still = 0; still < STUCK;) {
    const { me } = await fieldView(page);
    if (Math.hypot(me.x - to.x, me.y - to.y) < near) return;
    if (Math.hypot(me.x - was.x, me.y - was.y) > 2) still = 0;
    else {
      still += 1;
      await tapGround(page, to);
    }
    was = me;
    await page.waitForTimeout(300);
  }
  throw new Error(`(${was.x}, ${was.y})에서 (${to.x}, ${to.y})로 가는 길이 막혔다`);
}
