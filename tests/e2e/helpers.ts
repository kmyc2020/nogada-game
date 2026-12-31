import { expect, type Page } from '@playwright/test';
import { biteFor, type FishingPlan, type FishingResult } from '../../src/core/jobs/fishing';
import type { GameState } from '../../src/core/state';
// window.__nogadaTest 타입
import type {} from '../../src/ui/testHooks';

/** 테스트 훅으로 게임 상태를 읽는다 */
export const gameState = (page: Page) => page.evaluate(() => window.__nogadaTest!.getState());

/**
 * 장소 창을 바로 연다(지도에서 누른 것과 같은 길). 걸어가서 들어가는 길은 village.spec.ts가 따로 본다.
 * 처음이면 테스트 모드로 게임을 연다.
 */
export async function visit(page: Page, placeId: string, query = 'test=1') {
  await goHash(page, `#/at/${placeId}`, query);
  await expect(page.locator(`[data-place="${placeId}"]`)).toBeVisible();
}

export type PanelName = 'map' | 'bag' | 'book' | 'menu' | 'lab';
export async function openPanel(page: Page, panel: PanelName, query = 'test=1') {
  await goHash(page, `#/${panel}`, query);
  await expect(page.getByTestId(`panel-${panel}`)).toBeVisible();
}

/** 창을 닫고 마을로 돌아온다 */
export const backToVillage = (page: Page) => goHash(page, '#/');

async function goHash(page: Page, hash: string, query = 'test=1') {
  if (page.url().startsWith('http')) {
    await page.evaluate((h) => {
      window.location.hash = h;
    }, hash);
  } else await page.goto(`./?${query}${hash}`);
}

export interface Setup {
  gradeId?: string;
  money?: number;
  day?: number;
  hour?: number;
  reputation?: number;
  /** 있으면 재고를 이것으로 바꾼다 */
  inventory?: GameState['inventory'];
  questsDone?: number;
  /** 지금까지 번 돈(여는 조건) */
  earned?: number;
}

/** 앱이 떠서 테스트 훅이 생길 때까지 기다린다(콘텐츠 데이터를 따로 받아 첫 화면이 load 뒤에 뜬다) */
const ready = (page: Page) => page.waitForFunction(() => !!window.__nogadaTest);

/** 게임을 열고 테스트 훅이 생길 때까지 기다린다 */
/** lands: 다시 짓느라 닫아 둔 네 고장의 문을 연다(M9-60). 저장과 규칙이 그대로인지 계속 본다 */
export async function openGame(page: Page, opts: { lands?: boolean } = {}) {
  await page.goto(opts.lands ? './?test=1&lands=1' : './?test=1');
  await ready(page);
}

/** 돈·등급·날짜·재고를 정해 둔다(그 과정은 다른 테스트가 따로 본다) */
export async function setup(page: Page, patch: Setup) {
  await ready(page);
  await page.evaluate((p) => {
    const api = window.__nogadaTest!;
    const s = structuredClone(api.getState());
    // 넉살의 부름(M9-111)은 할 일 맨 앞에 선다. 그 시험은 ledger-page가 하고 여기서는 마친 것으로 둔다
    s.folk.who['folk.neoksal'] = { step: 2, day: 1, put: 0 };
    if (p.gradeId) s.player.gradeId = p.gradeId;
    if (p.money !== undefined) s.player.money = p.money;
    if (p.day !== undefined) s.clock.day = p.day;
    if (p.hour !== undefined) s.clock.hour = p.hour;
    if (p.reputation !== undefined) s.player.reputation = p.reputation;
    if (p.inventory) s.inventory = p.inventory;
    if (p.questsDone !== undefined) s.stats['quests.completed'] = p.questsDone;
    if (p.earned !== undefined) s.stats['money.earned'] = p.earned;
    api.replaceState(s);
  }, patch);
}

/** 섬 뱃길을 열고(우두머리를 이긴 것으로) 그 지역에 서 있게 한다 */
export async function standIn(page: Page, regionId: string, gradeId = 'grade.g5') {
  await ready(page);
  await page.evaluate(
    ([region, grade]) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      s.player.gradeId = grade!;
      s.player.regionId = region!;
      s.explore['trail.grotto'] = { trips: 1, best: 4, dry: 0, wins: 1, tired: 0 };
      api.replaceState(s);
    },
    [regionId, gradeId],
  );
}

/** 정산 리포트를 보지 않고 날을 넘긴다(준비용). 오늘의 일은 없는 날로 둔다 */
export const skipDays = async (page: Page, days: number) => {
  await ready(page);
  await page.evaluate((n) => {
    const api = window.__nogadaTest!;
    for (let i = 0; i < n; i++) api.dispatch({ type: 'day/sleep' });
    const s = structuredClone(api.getState());
    s.happening.id = null;
    s.affair.id = null;
    s.note.id = null;
    s.folk.who['folk.neoksal'] = { step: 2, day: 1, put: 0 };
    api.replaceState(s);
  }, days);
};

/** 9일째 아침으로 두고 오늘의 일을 정한다(M8-01) */
export const happenToday = async (
  page: Page,
  kind: string,
  more: Partial<GameState['player']> = {},
) => {
  await ready(page);
  await page.evaluate(
    ([id, player]) => {
      const api = window.__nogadaTest!;
      const s = structuredClone(api.getState());
      // 날씨가 맑은 날로 정한다(비바람이면 낚시를 못 한다)
      s.meta.seed = 'shot';
      s.clock.day = 9;
      s.folk.who['folk.neoksal'] = { step: 2, day: 1, put: 0 };
      s.happening = { id: `happening.${id as string}`, gift: 0, rank: 1, done: [], recent: [] };
      Object.assign(s.player, player);
      api.replaceState(s);
    },
    [kind, more] as const,
  );
};

/** 미니게임이 열리고 테스트 훅에 등록될 때까지 기다린다 */
export async function waitForMinigame(page: Page, id: string) {
  await expect(page.getByTestId('play')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__nogadaTest!.minigame.active())).toBe(id);
}

/** 한 판 결과 창을 닫는다 */
export async function closeRound(page: Page) {
  await page.getByTestId('round-close').click();
  await expect(page.getByTestId('round-summary')).toHaveCount(0);
}

/**
 * 나루터에서 낚시 한 판을 시작하고, 판 계획으로 가능한 성과(가까이 던져 count마리)를 주입해 끝낸다.
 * 결과 창은 닫는다(keep이면 띄워 둔다). 실제 입력 경로는 fishing.spec.ts가 따로 검증한다.
 */
export async function fishWithInjectedResult(
  page: Page,
  count: number,
  accept: (itemId: string) => boolean = () => true,
  keep = false,
) {
  await visit(page, 'place.dock');
  await page.getByTestId('fishing-start').click();
  await waitForMinigame(page, 'job.fishing');
  const plan = (await page.evaluate(() => window.__nogadaTest!.minigame.plan())) as FishingPlan;
  const catches: FishingResult['catches'] = [];
  for (let i = 0; i < plan.casts.length && catches.length < count; i++) {
    const taken = catches.some((c) => c.itemId === plan.find?.itemId);
    const option = biteFor(plan, plan.casts[i]!, 0, taken);
    if (option.power <= plan.rod.maxPower && accept(option.itemId)) {
      catches.push({ castIndex: i, distance: 0, itemId: option.itemId });
    }
  }
  const result: FishingResult = {
    casts: (catches[catches.length - 1]?.castIndex ?? -1) + 1,
    catches,
    missed: 0,
    broke: 0,
    escaped: 0,
  };
  await page.evaluate((r) => window.__nogadaTest!.minigame.finish(r), result);
  await expect(page.getByTestId('play')).toHaveCount(0);
  await expect(page.getByTestId('round-summary')).toBeVisible();
  if (!keep) await closeRound(page);
  return catches.map((c) => c.itemId);
}

/** 집에서 잠자리에 든다(남은 시간이 있으면 확인) → 정산 리포트가 뜬 채로 둔다 */
export async function goToBed(page: Page) {
  const inns: Record<string, string> = {
    'region.soljae': 'place.sol_inn',
    'region.meonmul': 'place.isl_inn',
  };
  await visit(page, inns[(await gameState(page)).player.regionId] ?? 'place.home');
  await page.getByTestId('sleep').click();
  const confirm = page.getByTestId('sleep-confirm');
  const report = page.getByTestId('day-report');
  await expect(confirm.or(report)).toBeVisible();
  if (await confirm.isVisible()) await page.getByTestId('sleep-yes').click();
  await expect(report).toBeVisible();
}

export async function closeReport(page: Page) {
  await page.getByTestId('report-close').click();
  await expect(page.getByTestId('day-report')).toHaveCount(0);
}

export async function sleepViaUi(page: Page) {
  await goToBed(page);
  await closeReport(page);
}
