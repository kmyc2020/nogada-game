import { describe, expect, it } from 'vitest';
import { makeMiningPlan } from '../core/jobs/mining';
import { createInitialState } from '../core/state';
import { getGameData } from '../data';
import {
  appendPlayRecord,
  clearPlayLog,
  fishingPerf,
  makePlayRecord,
  miningPerf,
  PLAY_LOG_KEY,
  PLAY_LOG_LIMIT,
  playLogJson,
  readPlayLog,
  type PlayRecord,
} from './playLog';
import { createMemoryStore } from './storage';

const data = getGameData();
const state = createInitialState(data, { seed: 'log', now: 0 });

function record(i: number): PlayRecord {
  return makePlayRecord({
    before: state,
    toolSlot: data.jobs.fishing.toolSlot,
    jobId: data.jobs.fishing.id,
    siteId: 'zone.dock',
    elapsedMs: 1000 + i,
    perf: fishingPerf({
      casts: 5,
      catches: [{ castIndex: 0, distance: 0.456, itemId: 'fish.mackerel' }],
      missed: 1,
      broke: 0,
      escaped: 2,
    }),
    items: [{ itemId: 'fish.mackerel', qty: 1 }],
    at: i,
    appVersion: '0.0.0',
  });
}

describe('플레이 기록', () => {
  it('판 시작 상태로 한 줄을 만든다(도구·디버그 표시 포함)', () => {
    const r = record(0);
    expect(r).toMatchObject({
      day: 1,
      hour: state.clock.hour,
      gradeId: state.player.gradeId,
      toolId: state.tools.equipped[data.jobs.fishing.toolSlot],
      debug: false,
      elapsedMs: 1000,
      perf: { kind: 'fishing', casts: 5, caught: 1, missed: 1, escaped: 2, distances: [0.46] },
    });
  });

  it('광맥 성과: 곡괭이질·캔 수·광석 칸 수', () => {
    const layerId = data.jobs.mining.layers[0]!.id;
    const plan = makeMiningPlan(state, data, layerId, 1, state.clock.hour);
    const perf = miningPerf(plan, { hits: [] });
    expect(perf).toMatchObject({ kind: 'mining', strokesUsed: 0, collected: 0, kept: 0 });
    expect(perf.oreCells).toBe(plan.cells.filter((c) => c.ore).length);
    expect(perf.oreCells).toBeGreaterThan(0);
    // 잘못된 기록도 예외 없이 처리한다
    expect(miningPerf(plan, { hits: [-1] }).collected).toBe(0);
  });

  it('덧붙이고 읽고 지운다. 상한을 넘으면 오래된 것부터 버린다', () => {
    const store = createMemoryStore();
    expect(readPlayLog(store)).toEqual([]);
    for (let i = 0; i < PLAY_LOG_LIMIT + 3; i++) appendPlayRecord(store, record(i));
    const log = readPlayLog(store);
    expect(log).toHaveLength(PLAY_LOG_LIMIT);
    expect(log[0]!.at).toBe(3);
    clearPlayLog(store);
    expect(readPlayLog(store)).toEqual([]);
  });

  it('깨진 기록은 건너뛰고, 저장 실패는 무시한다', () => {
    const store = createMemoryStore({ [PLAY_LOG_KEY]: '{nope' });
    expect(readPlayLog(store)).toEqual([]);
    store.setItem(PLAY_LOG_KEY, JSON.stringify([record(1), { foo: 1 }, null]));
    expect(readPlayLog(store)).toHaveLength(1);
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {},
    };
    expect(() => appendPlayRecord(full, record(2))).not.toThrow();
  });

  it('내보내기 JSON에 종류·버전·기록이 들어간다', () => {
    const parsed = JSON.parse(playLogJson([record(0)], '1.2.3')) as Record<string, unknown>;
    expect(parsed).toMatchObject({ kind: 'nogada-game/playlog', version: 1, appVersion: '1.2.3' });
    expect(parsed['records']).toHaveLength(1);
  });
});
