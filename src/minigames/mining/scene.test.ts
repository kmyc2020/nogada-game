import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import {
  checkMiningResult,
  hitsNeeded,
  makeMiningPlan,
  miningRewards,
  type MiningPlan,
  type MiningResult,
} from '../../core/jobs/mining';
import { createInitialState } from '../../core/state';
import type { InputEvent, InputFrame } from '../engine/types';
import { createMiningScene, miningLayout } from './index';

const data = getGameData();
const STEP = 1000 / 60;
const plan = makeMiningPlan(
  createInitialState(data, { seed: 'mine', now: 0 }),
  data,
  'mine.backhill',
  1,
  8,
);
const layout = miningLayout(plan.size);

function center(i: number) {
  const step = layout.cell + layout.gap;
  return {
    x: layout.x0 + (i % plan.size) * step + layout.cell / 2,
    y: layout.y0 + Math.floor(i / plan.size) * step + layout.cell / 2,
  };
}

function frame(events: InputEvent[]): InputFrame {
  return { events, isDown: false, heldMs: 0, x: 180, y: 320, dragDx: 0, moveDx: 0, axis: 0 };
}

/** 장면을 만들고, 간격마다 이벤트 묶음을 넣는 도우미 */
function harness(p: MiningPlan = plan) {
  let finished: MiningResult | null = null;
  const scene = createMiningScene(p, { finish: (r) => (finished = r), labels: {} });
  let t = 0;
  const step = (events: InputEvent[] = []) => {
    t += STEP;
    scene.update(STEP, frame(events.map((e) => ({ ...e, t: t - STEP / 2 }))), t);
  };
  const tap = (i: number) => step([{ type: 'tap', t: 0, ...center(i) }]);
  const wait = (ms: number) => {
    for (let k = 0; k < ms / STEP + 1 && !finished; k++) step();
  };
  return { scene, step, tap, wait, view: () => scene.inspect!(), result: () => finished };
}

const oreCells = plan.cells.flatMap((c, i) => (c.ore ? [i] : []));
const crack = plan.cells.findIndex((c) => c.cracked);

describe('광맥 캐기 장면', () => {
  it('광석 돌을 모두 캐면 판이 끝나고, 성과는 코어 검증을 통과한다', () => {
    const h = harness();
    for (const i of oreCells) for (let k = 0; k < hitsNeeded(plan, i); k++) h.tap(i);
    expect(h.view().phase).toBe('over');
    h.wait(2500);
    const r = h.result()!;
    expect(r).not.toBeNull();
    expect(checkMiningResult(plan, r).ok).toBe(true);
    const total = [...miningRewards(plan, r).values()].reduce((a, b) => a + b, 0);
    const strokesForAll = oreCells.reduce((a, i) => a + hitsNeeded(plan, i), 0);
    expect(total).toBe(strokesForAll <= plan.strokes ? oreCells.length : h.view().kept);
  });

  it('표시한 돌은 눌러도 파지 않고, 표시를 풀면 판다(길게 누르기·오른쪽 클릭·표시 모드)', () => {
    const h = harness();
    const i = oreCells[0]!;
    h.step([{ type: 'longpress', t: 0, ...center(i) }]);
    expect(h.view().marks).toEqual([i]);
    h.tap(i);
    expect(h.view().hits).toBe(0);
    expect(h.view().note).toBe('marked');
    h.step([{ type: 'secondary', t: 0, ...center(i) }]);
    expect(h.view().marks).toEqual([]);
    // 표시 모드: 누르면 표시
    h.step([{ type: 'tap', t: 0, x: layout.markButton.x + 10, y: layout.markButton.y + 10 }]);
    expect(h.view().markMode).toBe(true);
    h.tap(i);
    expect(h.view().marks).toEqual([i]);
    expect(h.view().hits).toBe(0);
  });

  it('금 간 돌을 치면 낙석으로 판이 끝나고, 캔 것의 일부만 남는다', () => {
    const h = harness();
    const first = oreCells[0]!;
    for (let k = 0; k < hitsNeeded(plan, first); k++) h.tap(first);
    h.tap(crack);
    const v = h.view();
    expect(v.rockfall).toBe(true);
    expect(v.phase).toBe('over');
    expect(v.kept).toBe(Math.ceil(1 * plan.rockfallKeepRatio));
    h.tap(oreCells[1]!);
    expect(h.view().hits).toBe(hitsNeeded(plan, first) + 1);
    h.wait(2500);
    expect(checkMiningResult(plan, h.result()!).ok).toBe(true);
  });

  it('키보드: 방향키로 커서를 옮기고 Space(byKey 탭)로 파고 F로 표시한다', () => {
    const h = harness();
    const target = oreCells[0]!;
    const start = h.view().cursor as number;
    const dx = (target % plan.size) - (start % plan.size);
    const dy = Math.floor(target / plan.size) - Math.floor(start / plan.size);
    const cmds: InputEvent[] = [];
    for (let k = 0; k < Math.abs(dx); k++)
      cmds.push({ type: 'command', t: 0, command: dx > 0 ? 'right' : 'left' });
    for (let k = 0; k < Math.abs(dy); k++)
      cmds.push({ type: 'command', t: 0, command: dy > 0 ? 'down' : 'up' });
    h.step(cmds);
    expect(h.view().cursor).toBe(target);
    h.step([{ type: 'command', t: 0, command: 'mark' }]);
    expect(h.view().marks).toEqual([target]);
    h.step([{ type: 'command', t: 0, command: 'mark' }]);
    for (let k = 0; k < hitsNeeded(plan, target); k++)
      h.step([{ type: 'tap', t: 0, x: 0, y: 0, byKey: true }]);
    expect(h.view().collected).toBe(1);
  });

  it('그만 캐기는 두 번 눌러야 끝나고, 판 밖·이미 판 자리 누르기는 곡괭이 힘을 쓰지 않는다', () => {
    const h = harness();
    const q = {
      type: 'tap' as const,
      t: 0,
      x: layout.quitButton.x + 10,
      y: layout.quitButton.y + 10,
    };
    h.tap(plan.revealed[0]!);
    h.step([{ type: 'tap', t: 0, x: 2, y: 2 }]);
    expect(h.view().strokesLeft).toBe(plan.strokes);
    h.step([q]);
    expect(h.view().phase).toBe('digging');
    h.step([q]);
    expect(h.view().phase).toBe('over');
    h.wait(2500);
    expect(h.result()).toEqual({ hits: [] });
  });
});

describe('광맥 장면: 화약·안전모 (M2-03)', () => {
  const deep = (tools: string[], dynamite: number) => {
    const s = createInitialState(data, { seed: 'mine', now: 0 });
    s.player.gradeId = 'grade.g2';
    for (const id of tools) {
      s.tools.owned.push(id);
      s.tools.equipped[data.toolById[id]!.slot] = id;
    }
    if (dynamite > 0)
      s.inventory.push({
        itemId: data.jobs.mining.params.blastItem,
        qty: dynamite,
        age: 0,
        quality: 0,
      });
    return makeMiningPlan(s, data, 'mine.pinepass', 1, 8);
  };

  function deepHarness(p: MiningPlan) {
    let finished: MiningResult | null = null;
    const scene = createMiningScene(p, { finish: (r) => (finished = r), labels: {} });
    const lay = miningLayout(p.size, 360, p.blasts > 0);
    let t = 0;
    const step = (events: InputEvent[] = []) => {
      t += STEP;
      scene.update(STEP, frame(events.map((e) => ({ ...e, t: t - STEP / 2 }))), t);
    };
    const at = (i: number) => ({
      x: lay.x0 + (i % p.size) * (lay.cell + lay.gap) + lay.cell / 2,
      y: lay.y0 + Math.floor(i / p.size) * (lay.cell + lay.gap) + lay.cell / 2,
    });
    const tap = (pos: { x: number; y: number }) => step([{ type: 'tap', t: 0, ...pos }]);
    const view = () => scene.inspect!() as Record<string, unknown>;
    return { scene, step, at, tap, lay, view, result: () => finished };
  }

  it('화약이 없으면 버튼이 둘이고, 있으면 화약 버튼이 생긴다', () => {
    expect(miningLayout(8, 360, false).blastButton).toBeNull();
    const p = deep([], 2);
    expect(p.size).toBe(8);
    expect(deepHarness(p).lay.blastButton).not.toBeNull();
  });

  it('화약 모드에서 칸을 고르면 범위만 보이고, 같은 칸을 한 번 더 누르면 터진다', () => {
    const p = deep([], 2);
    const h = deepHarness(p);
    const b = h.lay.blastButton!;
    h.tap({ x: b.x + 10, y: b.y + 10 });
    expect(h.view().blastMode).toBe(true);
    const center = p.revealed[0]!;
    h.tap(h.at(center));
    expect(h.view().blastPick).toBe(center);
    expect(h.view().blastsUsed).toBe(0);
    h.tap(h.at(center));
    expect(h.view().blastsUsed).toBe(1);
    expect(h.view().blastMode).toBe(false);
    const r = h.scene.currentResult();
    expect(r.blasts).toEqual([{ cell: center, after: 0 }]);
    expect(checkMiningResult(p, r).ok).toBe(true);
  });

  it('키보드: B로 화약 모드, Space로 커서 자리에서 터뜨린다', () => {
    const p = deep([], 1);
    const h = deepHarness(p);
    h.step([{ type: 'command', t: 0, command: 'tool' }]);
    expect(h.view().blastMode).toBe(true);
    const cursor = h.view().cursor as number;
    h.step([{ type: 'tap', t: 0, x: 0, y: 0, byKey: true }]);
    expect(h.scene.currentResult().blasts).toEqual([{ cell: cursor, after: 0 }]);
    // 화약을 다 쓰면 B를 눌러도 화약 모드가 되지 않는다
    h.step([{ type: 'command', t: 0, command: 'tool' }]);
    expect(h.view().blastMode).toBe(false);
  });

  it('안전모가 있으면 금 간 돌을 쳐도 판이 이어진다', () => {
    const p = deep(['tool.helmet.leather'], 0);
    const h = deepHarness(p);
    const crackCell = p.cells.findIndex((c) => c.cracked);
    h.tap(h.at(crackCell));
    const v = h.view();
    expect(v.rockfall).toBe(false);
    expect(v.helmetSaves).toEqual([crackCell]);
    expect(v.helmetsLeft).toBe(0);
    expect(v.note).toBe('helmetSaved');
    expect(v.phase).toBe('digging');
  });
});
