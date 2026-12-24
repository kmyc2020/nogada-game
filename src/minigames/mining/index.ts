/**
 * 광맥 캐기 미니게임 (PLAN §4.3 ③, M1 기본판): 바위판의 돌을 골라 곡괭이로 깬다.
 * 반사신경이 필요 없는 추론 게임이다. 시간 제한이 없고, 곡괭이 힘(친 횟수)만 정해져 있다.
 *
 * - 판 돌에 적힌 숫자 = 이웃 8칸에 묻힌 광석 수. 가는 금 무늬 = 이 돌이나 이웃이 금 간 돌(무늬 없으면 안전).
 * - 금 간 돌을 치면 낙석: 판이 끝나고 캔 것의 일부만 남는다. 단단한 돌은 여러 번 쳐야 깨진다.
 * - 조작: 누르기(탭·클릭)=파기, 길게 누르기·오른쪽 클릭·표시 모드·F 키=표시, 방향키+Space=키보드.
 * - 도구(M2-03): 안전모가 있으면 금 간 돌 한 번은 낙석 없이 무너진다. 화약은 '화약' 버튼(B 키)으로
 *   화약 모드에서 칸을 고르면 3×3 범위가 보이고, 같은 칸을 한 번 더 누르면(키보드는 Space) 터진다.
 * - 돌 소리 듣기(M8-07d): 이름난 광부는 '듣기' 버튼(T 키)으로 한 줄을 두드려 그 줄의 광석 수를 안다(힘 하나).
 *
 * 판 계획(광석·금·단단함 배치)은 코어가 정하고, 여기서는 친 칸 순서(성과)만 만든다.
 * 캔 것·낙석 계산은 코어의 재생(replayMining)을 그대로 쓴다(화면과 보상이 어긋나지 않게).
 */
import { palUses } from '../../core/jobs/pal';
import { cue } from '../../audio/cue';
import {
  blastArea,
  crackNearby,
  EMPTY_MINING_RESULT,
  floodedRows,
  isFlooded,
  hitsNeeded,
  liftHit,
  listenHit,
  oreAround,
  replayMining,
  rowSound,
  veinHit,
  type MiningBlast,
  type MiningPlan,
  type MiningReplay,
  type MiningResult,
} from '../../core/jobs/mining';
import { gridCellAt, inRect, stepCursor, type Grid, type Rect } from '../engine/grid';
import { drawGlow, spark } from '../../gfx/glow';
import { fitFont } from '../../gfx/words';
import { defineMinigame } from '../engine/host';
import { palActor } from '../engine/pal';
import type { InputEvent, Scene, SceneContext, StageView } from '../engine/types';

/** 판이 끝난 뒤 결과를 보여 주는 시간(ms) */
const OVER_MS = 1800;
/** 한 칸을 친 뒤 안내를 보여 주는 시간(ms) */
const NOTE_MS = 1400;
/** '그만 캐기'를 한 번 더 누르면 끝나는 시간(ms) */
const QUIT_CONFIRM_MS = 2500;

/** 화면 배치(논리 px) */
const BOARD_TOP = 132;
const BOARD_SIDE = 12;
const GAP = 3;
const BUTTON_H = 52;

export type { Rect } from '../engine/grid';

export interface MiningLayout extends Grid {
  markButton: Rect;
  /** 화약 버튼(이 판에 쓸 화약이 없으면 null) */
  blastButton: Rect | null;
  /** 돌 소리 듣기 버튼(배우지 않았으면 null) */
  listenButton: Rect | null;
  /** 통째로 들어내기 버튼(배우지 않았으면 null) */
  liftButton: Rect | null;
  quitButton: Rect;
}

/** 판 크기에 맞춘 배치. 테스트(E2E)도 이 값으로 칸 위치를 찾는다 */
export function miningLayout(
  size: number,
  width = 360,
  withBlast = false,
  withListen = false,
  withLift = false,
): MiningLayout {
  const cell = Math.floor((width - BOARD_SIDE * 2 - GAP * (size - 1)) / size);
  const boardW = cell * size + GAP * (size - 1);
  const x0 = Math.round((width - boardW) / 2);
  const buttonsY = BOARD_TOP + boardW + 20;
  const n = 2 + Number(withBlast) + Number(withListen) + Number(withLift);
  const between = n > 3 ? 6 : 12;
  const w = (boardW - between * (n - 1)) / n;
  const at = (k: number): Rect => ({ x: x0 + k * (w + between), y: buttonsY, w, h: BUTTON_H });
  return {
    x0,
    y0: BOARD_TOP,
    cols: size,
    rows: size,
    cell,
    gap: GAP,
    markButton: at(0),
    blastButton: withBlast ? at(1) : null,
    listenButton: withListen ? at(1 + Number(withBlast)) : null,
    liftButton: withLift ? at(n - 2) : null,
    quitButton: at(n - 1),
  };
}

type Note =
  | 'palDig'
  | 'palSmelt'
  | 'found'
  | 'gem'
  | 'gemPart'
  | 'empty'
  | 'hardHit'
  | 'marked'
  | 'alreadyDug'
  | 'quitConfirm'
  | 'rockfall'
  | 'tired'
  | 'allFound'
  | 'quit'
  | 'helmetSaved'
  | 'propSaved'
  | 'cleaved'
  | 'blasted'
  | 'blastConfirm'
  | 'noStrokes'
  | 'strokesOut'
  | 'flooded'
  | 'heard'
  | 'silent'
  | 'heardAlready'
  | 'allFlooded'
  | 'veinConfirm'
  | 'vein'
  | 'veinNone'
  | 'unbroken'
  | 'lifted'
  | 'liftTight'
  | 'liftNone';

type Mode = 'dig' | 'mark' | 'blast' | 'listen' | 'lift';

export function createMiningScene(
  plan: MiningPlan,
  ctx: SceneContext<MiningResult>,
): Scene<MiningResult> {
  const { size } = plan;
  const layout = miningLayout(size, 360, plan.blasts > 0, !!plan.listen, !!plan.lift);
  const hits: number[] = [];
  const blasts: MiningBlast[] = [];
  let replay: MiningReplay = replayOf();
  const marks = new Set<number>();
  let mode: Mode = 'dig';
  /** 칸을 파 주는 펫(M8-08e) */
  const pal = palActor(plan.pals);
  // 미리 파 둔 칸은 시작할 때 그 펫의 이름으로 알린다
  if (plan.burrowed.length > 0) pal.act(-Infinity, 'burrow');
  /** 화약 모드에서 처음 고른 칸(같은 칸을 한 번 더 누르면 터진다) */
  let blastPick: number | null = null;
  /** 결 따라 캐기: 한 번 누른 광석 칸(한 번 더 누르면 캔다), 이미 따라가 본 칸 */
  let veinPick: number | null = null;
  const veined = new Set<number>();
  let cursor = firstCursor();
  let keyboardUsed = false;
  let now = 0;
  let note: { kind: Note; until: number; ore?: string } | null = null;
  let quitUntil = -1;
  let overAt: number | null = null;
  let quitByPlayer = false;
  let finished = false;

  function replayOf(): MiningReplay {
    const r = replayMining(plan, hits, blasts);
    // 장면은 가능한 칸만 치므로 실패하지 않는다
    if (!r.ok) throw new Error(r.problem);
    return r.replay;
  }

  function firstCursor(): number {
    const center = Math.floor(size / 2) * size + Math.floor(size / 2);
    return plan.revealed.includes(center) ? (plan.revealed[0] ?? 0) : center;
  }

  const oreOf = (itemId: string) => plan.ores.find((o) => o.itemId === itemId);
  const label = (key: string) =>
    (ctx.labels[key] ?? key)
      .replace('{pal}', pal.who())
      .replace('{n}', String(replay.kept.length))
      .replace('{left}', String(replay.strokesLeft))
      .replace('{blasts}', String(replay.blastsLeft))
      .replace('{got}', String(noteCount))
      .replace('{total}', String(plan.strokes))
      .replace('{flood}', String(floodIn()))
      .replace(
        '{ore}',
        note?.ore ? `${oreOf(note.ore)?.emoji ?? ''} ${oreOf(note.ore)?.name ?? ''}` : '',
      );

  /** 다음 줄이 잠기기까지 남은 곡괭이질 */
  const floodIn = () =>
    plan.floodEvery ? plan.floodEvery - (replay.strokesUsed % plan.floodEvery) : 0;

  let noteCount = 0;
  let heardAt = -1e9;
  const say = (kind: Note, at: number, ore?: string) => {
    note = ore ? { kind, until: at + NOTE_MS, ore } : { kind, until: at + NOTE_MS };
  };

  const snapshot = (): MiningResult =>
    blasts.length > 0
      ? { ...EMPTY_MINING_RESULT, hits: [...hits], blasts: blasts.map((b) => ({ ...b })) }
      : { ...EMPTY_MINING_RESULT, hits: [...hits] };

  /** 한 수를 둔 뒤: 낙석·끝·힘 소진 안내 */
  const afterMove = (at: number) => {
    if (replay.rockfallAt !== null) {
      cue('blast');
      say('rockfall', at);
      overAt = at;
      return;
    }
    if (replay.over) {
      const allFound = !plan.cells.some((c, i) => c.ore && !replay.dug[i]);
      say(allFound ? 'allFound' : replay.strokesLeft > 0 ? 'allFlooded' : 'tired', at);
      overAt = at;
      return;
    }
    if (replay.strokesLeft <= 0 && note?.kind !== 'helmetSaved' && note?.kind !== 'propSaved')
      say('strokesOut', at);
  };

  /** 방금 낙석을 막은 것: 안전모가 먼저, 그다음 받침대 */
  const saved = () =>
    replay.helmetSaves.length > plan.helmets - plan.props ? 'propSaved' : 'helmetSaved';

  const dig = (i: number, at: number) => {
    if (overAt !== null) return;
    if (canVein(i)) return followVein(i, at);
    veinPick = null;
    if (replay.dug[i]) return say('alreadyDug', at);
    if (isFlooded(plan, i, replay.strokesUsed)) return say('flooded', at);
    if (marks.has(i)) return say('marked', at);
    if (replay.strokesLeft <= 0) return say('noStrokes', at);
    hits.push(i);
    const before = replay.collected.length;
    const savesBefore = replay.helmetSaves.length;
    const helpedBefore = replay.helped.length;
    const meltedBefore = replay.melted;
    const cleavedBefore = replay.cleaved.length;
    replay = replayOf();
    cue('pick');
    if (replay.collected.length > before) cue('item');
    if (replay.helped.length > helpedBefore) {
      if (replay.melted > meltedBefore) {
        pal.act(at, 'smelt');
        say('palSmelt', at);
      } else {
        pal.act(at, 'dig', replay.helped.length - replay.melted);
        say('palDig', at);
      }
    } else if (replay.helmetSaves.length > savesBefore) say(saved(), at);
    else if (replay.collected.length > before) {
      const ore = replay.collected[replay.collected.length - 1];
      say(ore === plan.find?.itemId ? 'gem' : 'found', at, ore);
    } else if (replay.felt.includes(i)) say('unbroken', at);
    else if (replay.dug[i] && plan.find?.cells.includes(i)) say('gemPart', at);
    else if (!replay.dug[i]) say('hardHit', at);
    else if (replay.cleaved.length > cleavedBefore) say('cleaved', at);
    else say('empty', at);
    afterMove(at);
  };

  /** 결 따라 캐기를 해 볼 수 있는, 캐낸 광석 칸 */
  const canVein = (i: number) =>
    !!plan.vein && replay.dug[i] && !!plan.cells[i]!.ore && !veined.has(i);

  const followVein = (i: number, at: number) => {
    if (veinPick !== i) {
      veinPick = i;
      return say('veinConfirm', at);
    }
    veinPick = null;
    if (isFlooded(plan, i, replay.strokesUsed)) return say('flooded', at);
    if (replay.strokesLeft <= 0) return say('noStrokes', at);
    hits.push(veinHit(i));
    const before = replay.dug;
    const got = replay.collected.length;
    replay = replayOf();
    noteCount = replay.collected.length - got;
    replay.dug.forEach((d, k) => d && !before[k] && veined.add(k));
    veined.add(i);
    say(noteCount > 0 ? 'vein' : 'veinNone', at, plan.cells[i]!.ore!);
    afterMove(at);
  };

  /** 원석을 한 번에 들어낸다. 둘레가 충분히 트여 있어야 한다 */
  const lift = (i: number, at: number) => {
    if (overAt !== null) return;
    if (replay.dug[i]) return say('alreadyDug', at);
    if (isFlooded(plan, i, replay.strokesUsed)) return say('flooded', at);
    if (replay.strokesLeft <= 0) return say('noStrokes', at);
    hits.push(liftHit(i));
    replay = replayOf();
    mode = 'dig';
    const { ok } = replay.lifts.at(-1)!;
    const near = plan.find?.cells.includes(i);
    say(ok ? 'lifted' : near ? 'liftTight' : 'liftNone', at, ok ? plan.find!.itemId : undefined);
    afterMove(at);
  };

  const setMode = (next: Mode) => {
    mode = mode === next ? 'dig' : next;
    blastPick = null;
  };

  const blast = (i: number, at: number) => {
    if (overAt !== null || replay.blastsLeft <= 0) return;
    blasts.push({ cell: i, after: hits.length });
    const before = replay.collected.length;
    const savesBefore = replay.helmetSaves.length;
    replay = replayOf();
    noteCount = replay.collected.length - before;
    mode = 'dig';
    blastPick = null;
    say(replay.helmetSaves.length > savesBefore ? saved() : 'blasted', at);
    afterMove(at);
  };

  /** 그 줄의 벽을 두드려 소리를 듣는다: 광석이 몇 개, 가장 귀한 것이 무엇인지 */
  const listen = (i: number, at: number) => {
    if (overAt !== null) return;
    const row = Math.floor(i / size);
    if (replay.heard.includes(row)) return say('heardAlready', at);
    if (isFlooded(plan, i, replay.strokesUsed)) return say('flooded', at);
    if (replay.strokesLeft <= 0) return say('noStrokes', at);
    hits.push(listenHit(row));
    replay = replayOf();
    const { count, best } = rowSound(plan, replay.dug, row);
    noteCount = count;
    mode = 'dig';
    heardAt = at;
    say(count > 0 ? 'heard' : 'silent', at, best?.itemId);
    afterMove(at);
  };

  /** 화약 모드에서 칸 고르기: 처음엔 범위를 보여 주고, 같은 칸을 다시 고르면 터뜨린다 */
  const pickBlast = (i: number, at: number) => {
    if (blastPick === i) return blast(i, at);
    blastPick = i;
    say('blastConfirm', at);
  };

  const toggleMark = (i: number) => {
    if (overAt !== null || replay.dug[i]) return;
    if (marks.has(i)) marks.delete(i);
    else marks.add(i);
  };

  const cellAt = (x: number, y: number): number | null => gridCellAt(layout, x, y);
  const inside = inRect;

  const quit = (at: number) => {
    if (overAt !== null) return;
    if (at < quitUntil) {
      quitByPlayer = true;
      say('quit', at);
      overAt = at;
    } else {
      quitUntil = at + QUIT_CONFIRM_MS;
      say('quitConfirm', at);
    }
  };

  const onEvent = (e: InputEvent) => {
    switch (e.type) {
      case 'tap': {
        if (e.byKey) {
          keyboardUsed = true;
          if (mode === 'mark') toggleMark(cursor);
          else if (mode === 'blast') blast(cursor, e.t);
          else if (mode === 'listen') listen(cursor, e.t);
          else if (mode === 'lift') lift(cursor, e.t);
          else dig(cursor, e.t);
          return;
        }
        if (inside(layout.markButton, e.x, e.y)) return setMode('mark');
        if (layout.blastButton && inside(layout.blastButton, e.x, e.y)) {
          if (replay.blastsLeft > 0 && overAt === null) setMode('blast');
          return;
        }
        if (layout.listenButton && inside(layout.listenButton, e.x, e.y)) {
          if (overAt === null) setMode('listen');
          return;
        }
        if (layout.liftButton && inside(layout.liftButton, e.x, e.y)) {
          if (overAt === null) setMode('lift');
          return;
        }
        if (inside(layout.quitButton, e.x, e.y)) return quit(e.t);
        const i = cellAt(e.x, e.y);
        if (i === null) return;
        cursor = i;
        if (mode === 'mark') toggleMark(i);
        else if (mode === 'blast') pickBlast(i, e.t);
        else if (mode === 'listen') listen(i, e.t);
        else if (mode === 'lift') lift(i, e.t);
        else dig(i, e.t);
        return;
      }
      case 'longpress': {
        const i = e.byKey ? cursor : cellAt(e.x, e.y);
        if (i !== null) toggleMark(i);
        return;
      }
      case 'secondary': {
        const i = cellAt(e.x, e.y);
        if (i !== null) toggleMark(i);
        return;
      }
      case 'command':
        keyboardUsed = true;
        if (e.command === 'mark') toggleMark(cursor);
        else if (e.command === 'tool') {
          if (replay.blastsLeft > 0 && overAt === null) setMode('blast');
        } else if (e.command === 'trick') {
          // 두 가지를 다 배웠으면 듣기 → 들어내기 → 캐기로 돈다
          if (plan.listen && overAt === null)
            setMode(mode === 'listen' && plan.lift ? 'lift' : mode === 'lift' ? 'lift' : 'listen');
        } else cursor = stepCursor(layout, cursor, e.command);
        return;
      default:
        return;
    }
  };

  return {
    update(_dtMs, input, t) {
      now = t;
      for (const e of input.events) onEvent(e);
      if (overAt !== null && now >= overAt + OVER_MS && !finished) {
        finished = true;
        ctx.finish(snapshot());
      }
    },

    render(g, view) {
      drawBackground(g, view);
      drawBoard(g);
      drawButtons(g);
      drawHud(g, view);
    },

    currentResult: snapshot,

    inspect: () => ({
      phase: overAt === null ? 'digging' : 'over',
      now,
      strokesLeft: replay.strokesLeft,
      collected: replay.collected.length,
      kept: replay.kept.length,
      rockfall: replay.rockfallAt !== null,
      quit: quitByPlayer,
      dug: replay.dug.filter(Boolean).length,
      hits: hits.length,
      marks: [...marks].sort((a, b) => a - b),
      markMode: mode === 'mark',
      blastMode: mode === 'blast',
      listenMode: mode === 'listen',
      liftMode: mode === 'lift',
      veinPick,
      felt: [...replay.felt],
      omen: plan.omen?.legendId ?? null,
      heard: replay.heard.map((row) => ({ row, ...rowSound(plan, replay.dug, row) })),
      blastPick,
      blastsLeft: replay.blastsLeft,
      blastsUsed: replay.blastsUsed,
      helmetsLeft: replay.helmetsLeft,
      helmetSaves: [...replay.helmetSaves],
      cursor,
      flooded: floodedRows(plan, replay.strokesUsed),
      note: note && now < note.until ? note.kind : null,
      layout,
    }),
  };

  // ── 그리기 ────────────────────────────────────────

  function drawBackground(g: CanvasRenderingContext2D, view: StageView) {
    const sky = g.createLinearGradient(0, 0, 0, view.height);
    sky.addColorStop(0, '#d9cbb3');
    sky.addColorStop(1, '#a8957a');
    g.fillStyle = sky;
    g.fillRect(0, 0, view.width, view.height);
  }

  function drawBoard(g: CanvasRenderingContext2D) {
    const { x0, y0, cell, gap } = layout;
    const over = overAt !== null;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < size * size; i++) {
      const x = x0 + (i % size) * (cell + gap);
      const y = y0 + Math.floor(i / size) * (cell + gap);
      const c = plan.cells[i]!;
      if (replay.dug[i]) {
        g.fillStyle = '#efe4cf';
        g.fillRect(x, y, cell, cell);
        if (c.cracked) {
          // 안전모가 막아 무너진 금 간 돌
          g.font = `${Math.round(cell * 0.5)}px system-ui, sans-serif`;
          g.fillText('🪨', x + cell / 2, y + cell / 2 + 1);
        } else if (c.ore && c.ore === plan.find?.itemId) {
          // 귀한 원석은 칸에 걸쳐 drawGlint가 그린다
        } else if (c.ore) {
          g.font = `${Math.round(cell * 0.55)}px system-ui, sans-serif`;
          g.fillText(oreOf(c.ore)?.emoji ?? '◆', x + cell / 2, y + cell / 2 + 1);
          if (canVein(i)) drawGrain(g, x, y, cell, i === veinPick);
        } else {
          const n = oreAround(size, plan.cells, i);
          if (n > 0) {
            g.fillStyle = ['#2f6b3a', '#2b55a0', '#9a3b2b', '#6b2b9a'][Math.min(3, n - 1)]!;
            g.font = `bold ${Math.round(cell * 0.5)}px system-ui, sans-serif`;
            g.fillText(String(n), x + cell / 2, y + cell / 2 + 1);
          }
        }
        if (plan.burrowed.includes(i) || replay.helped.includes(i)) {
          g.font = `${Math.round(cell * 0.26)}px system-ui, sans-serif`;
          g.fillText('🐾', x + cell * 0.8, y + cell * 0.2);
        }
        if (crackNearby(size, plan.cells, i)) drawCrackLines(g, x, y, cell, '#7a5a3a');
        continue;
      }
      // 아직 안 판 돌
      g.fillStyle = c.hard ? '#5e554b' : '#857a6c';
      g.fillRect(x, y, cell, cell);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(x, y, cell, 4);
      if (c.hard) {
        // 단단한 돌: 굵은 테두리와 친 횟수
        g.strokeStyle = '#3d362f';
        g.lineWidth = 3;
        g.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
        const done = replay.hitsOn[i] ?? 0;
        for (let k = 0; k < hitsNeeded(plan, i); k++) {
          g.fillStyle = k < done ? '#f0c060' : 'rgba(255,255,255,0.35)';
          g.fillRect(x + 6 + k * 9, y + cell - 10, 6, 4);
        }
      }
      if (crackNearby(size, plan.cells, i)) drawCrackLines(g, x, y, cell, '#2a241f');
      if (marks.has(i)) {
        g.font = `${Math.round(cell * 0.5)}px system-ui, sans-serif`;
        g.fillText('🚩', x + cell / 2, y + cell / 2 + 1);
      }
      if (over) {
        // 끝나면 묻혀 있던 것을 흐리게 보여 준다
        g.globalAlpha = 0.6;
        g.font = `${Math.round(cell * 0.42)}px system-ui, sans-serif`;
        if (c.ore && c.ore !== plan.find?.itemId)
          g.fillText(oreOf(c.ore)?.emoji ?? '◆', x + cell / 2, y + cell / 2 + 1);
        else if (c.cracked)
          g.fillText(i === replay.rockfallAt ? '💥' : '⚠️', x + cell / 2, y + cell / 2 + 1);
        g.globalAlpha = 1;
      }
    }
    drawStarlight(g);
    drawGleam(g);
    drawGlint(g, over);
    drawFlood(g);
    drawSounds(g);
    // 화약 범위 미리보기: 고른 칸(키보드는 커서) 둘레
    const preview =
      mode === 'blast' && !over ? (blastPick ?? (keyboardUsed ? cursor : null)) : null;
    if (preview !== null) {
      for (const j of blastArea(plan, preview)) {
        const x = x0 + (j % size) * (cell + gap);
        const y = y0 + Math.floor(j / size) * (cell + gap);
        g.fillStyle = 'rgba(232,96,48,0.35)';
        g.fillRect(x, y, cell, cell);
      }
      const x = x0 + (preview % size) * (cell + gap);
      const y = y0 + Math.floor(preview / size) * (cell + gap);
      g.font = `${Math.round(cell * 0.5)}px system-ui, sans-serif`;
      g.fillText('🧨', x + cell / 2, y + cell / 2 + 1);
    }
    if (keyboardUsed && !over) {
      const x = x0 + (cursor % size) * (cell + gap);
      const y = y0 + Math.floor(cursor / size) * (cell + gap);
      g.strokeStyle = '#f7e14a';
      g.lineWidth = 3;
      g.strokeRect(x - 1.5, y - 1.5, cell + 3, cell + 3);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  /** 아직 따라가 보지 않은 광석의 결 */
  function drawGrain(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    cell: number,
    picked: boolean,
  ) {
    g.strokeStyle = picked ? '#c0582b' : 'rgba(122,90,58,0.75)';
    g.lineWidth = picked ? 3 : 1.5;
    g.beginPath();
    for (const k of [0.12, 0.24]) {
      g.moveTo(x + 3, y + cell * (1 - k));
      g.quadraticCurveTo(x + cell / 2, y + cell * (0.9 - k), x + cell - 3, y + cell * (1 - k));
    }
    g.stroke();
    if (picked) g.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
  }

  /** 전설의 징조: 돌 틈에서 별빛이 샌다. 전설이 있는 판에서는 판 어디서나 희미하게 반짝인다 */
  function drawStarlight(g: CanvasRenderingContext2D) {
    const legend = plan.find?.grade === 'legend' && !plan.find.cells.every((i) => replay.dug[i]);
    const color = plan.omen?.color ?? (legend ? plan.find!.color : null);
    if (!color) return;
    const { x0, y0, cell, gap } = layout;
    const width = size * (cell + gap);
    for (let i = 0; i < 9; i++) {
      const k = Math.sin(now / 520 + i * 2.1);
      if (k > 0.2) spark(g, x0 + ((i * 83) % width), y0 + ((i * 131) % width), 2 + k * 4, color);
    }
  }

  /** 불새가 비추는 칸(M8-06d): 아직 안 판 값진 칸이 불빛으로 일렁인다 */
  function drawGleam(g: CanvasRenderingContext2D) {
    const { x0, y0, cell, gap } = layout;
    for (const i of plan.gleam ?? []) {
      if (replay.dug[i]) continue;
      const x = x0 + (i % size) * (cell + gap) + cell / 2;
      const y = y0 + Math.floor(i / size) * (cell + gap) + cell / 2;
      drawGlow(g, x, y, cell * 0.42, '#ff922b', now + i * 90);
      spark(g, x, y, cell * (0.13 + 0.05 * Math.sin(now / 200 + i)), '#fff3bf');
    }
  }

  /** 귀한 원석(M8-07a): 묻힌 곳 둘레가 반짝인다. 한 귀퉁이를 찾으면 나머지 칸 모양이 드러난다 */
  function drawGlint(g: CanvasRenderingContext2D, over: boolean) {
    const { find } = plan;
    if (!find) return;
    const { x0, y0, cell, gap } = layout;
    const at = (i: number) => [
      x0 + (i % size) * (cell + gap) + cell / 2,
      y0 + Math.floor(i / size) * (cell + gap) + cell / 2,
    ];
    const dug = find.cells.filter((i) => replay.dug[i]);
    const got = dug.length === find.cells.length;
    if (dug.length > 0 || over) {
      const spots = find.cells.map(at);
      const x = spots.reduce((n, p) => n + p[0]!, 0) / spots.length;
      const y = spots.reduce((n, p) => n + p[1]!, 0) / spots.length;
      const r = (cell / 2) * Math.sqrt(find.cells.length);
      drawGlow(g, x, y, r * 0.75, find.color, now);
      g.strokeStyle = find.color;
      g.lineWidth = 3;
      if (!got) g.setLineDash([6, 5]);
      g.strokeRect(x - r, y - r, r * 2, r * 2);
      g.setLineDash([]);
      if (got || over) {
        g.fillStyle = '#2b2b2b';
        g.font = `${Math.round(r * 1.1)}px system-ui, sans-serif`;
        g.fillText(oreOf(find.itemId)?.emoji ?? '◆', x, y + 1);
      }
      return;
    }
    // 구슬 등불: 원석이 있는 줄이 은은하게 빛난다
    if (plan.glow.length > 0) {
      g.fillStyle = find.color;
      g.globalAlpha = 0.16 + 0.08 * Math.sin(now / 420);
      for (const row of plan.glow)
        g.fillRect(x0 - 6, y0 + row * (cell + gap) - gap / 2, size * (cell + gap) + 8, cell + gap);
      g.globalAlpha = 1;
    }
    // 곡괭이가 튕긴 자리: 전설 원석이 여기 있다
    for (const i of replay.felt) {
      const [x, y] = at(i);
      drawGlow(g, x!, y!, cell * 0.4, find.color, now);
    }
    for (const i of find.glint) {
      if (replay.dug[i]) continue;
      const [x, y] = at(i);
      const k = Math.sin(now / 260 + i * 1.7);
      if (k > 0) spark(g, x! + cell * 0.22, y! - cell * 0.2, 2 + k * 5, find.color);
    }
  }

  /** 물 새는 굴: 잠긴 줄은 물로 덮고, 다음에 잠길 줄은 아래가 젖는다 */
  function drawFlood(g: CanvasRenderingContext2D) {
    if (!plan.floodEvery) return;
    const { x0, y0, cell, gap } = layout;
    const step = cell + gap;
    const rows = floodedRows(plan, replay.strokesUsed);
    const bottom = y0 + size * step - gap;
    const near = 1 - floodIn() / plan.floodEvery;
    const depth = Math.min(size * step, rows * step + near * cell * 0.6 + 6);
    const top = bottom - depth;
    const width = size * step - gap;
    g.fillStyle = 'rgba(52,120,170,0.62)';
    g.beginPath();
    g.moveTo(x0 - 4, bottom + 6);
    for (let k = 0; k <= 24; k++)
      g.lineTo(x0 - 4 + ((width + 8) * k) / 24, top + Math.sin(k * 0.9 + now / 260) * 2.5);
    g.lineTo(x0 + width + 4, bottom + 6);
    g.fill();
    g.strokeStyle = 'rgba(225,244,255,0.9)';
    g.lineWidth = 2;
    g.beginPath();
    for (let k = 0; k <= 24; k++)
      g.lineTo(x0 - 4 + ((width + 8) * k) / 24, top + Math.sin(k * 0.9 + now / 260) * 2.5);
    g.stroke();
  }

  /** 돌 소리: 들은 줄 왼쪽 끝에 남은 광석 수와 가장 귀한 것이 붙는다 */
  function drawSounds(g: CanvasRenderingContext2D) {
    const { x0, y0, cell, gap } = layout;
    const width = size * (cell + gap) - gap;
    if (mode === 'listen' && keyboardUsed) {
      g.fillStyle = 'rgba(247,225,74,0.28)';
      g.fillRect(x0, y0 + Math.floor(cursor / size) * (cell + gap), width, cell);
    }
    for (const row of replay.heard) {
      const y = y0 + row * (cell + gap);
      const { count, best } = rowSound(plan, replay.dug, row);
      const wave = (now - heardAt) / 700;
      if (row === replay.heard.at(-1) && wave < 1) {
        g.strokeStyle = `rgba(255,255,255,${0.9 - wave * 0.9})`;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x0, y + cell / 2, Math.max(1, wave * width), -0.5, 0.5);
        g.stroke();
      }
      g.fillStyle = 'rgba(43,43,43,0.88)';
      g.beginPath();
      g.roundRect(x0 - 9, y - 3, best ? 38 : 22, 19, 9);
      g.fill();
      g.fillStyle = '#fff3c4';
      g.font = 'bold 13px system-ui, sans-serif';
      g.fillText(String(count), x0 + 2, y + 7);
      if (best) {
        g.font = '13px system-ui, sans-serif';
        g.fillText(best.emoji, x0 + 17, y + 7);
      }
    }
  }

  /** 가는 금 무늬: 이 돌이나 이웃에 금 간 돌이 있다는 단서 */
  function drawCrackLines(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    cell: number,
    color: string,
  ) {
    g.strokeStyle = color;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x + cell * 0.12, y + cell * 0.2);
    g.lineTo(x + cell * 0.32, y + cell * 0.38);
    g.lineTo(x + cell * 0.28, y + cell * 0.55);
    g.moveTo(x + cell * 0.32, y + cell * 0.38);
    g.lineTo(x + cell * 0.5, y + cell * 0.32);
    g.stroke();
  }

  function drawButtons(g: CanvasRenderingContext2D) {
    // 단추가 넷이 넘으면 이름을 짧게 쓴다(켠 것은 색으로 보인다)
    const narrow = layout.markButton.w < 72;
    const button = (r: Rect, text: string, on: boolean) => {
      g.fillStyle = on ? '#c0582b' : 'rgba(255,250,240,0.92)';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = '#5e554b';
      g.lineWidth = 1.5;
      g.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
      g.fillStyle = on ? '#ffffff' : '#2b2b2b';
      fitFont(g, text, r.w - 6, r.w < 90 ? 13 : 16);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, r.x + r.w / 2, r.y + r.h / 2);
    };
    button(
      layout.markButton,
      label(narrow ? 'markModeShort' : mode === 'mark' ? 'markModeOn' : 'markModeOff'),
      mode === 'mark',
    );
    if (layout.blastButton)
      button(
        layout.blastButton,
        label(narrow ? 'blastModeShort' : mode === 'blast' ? 'blastModeOn' : 'blastModeOff'),
        mode === 'blast',
      );
    if (layout.listenButton)
      button(
        layout.listenButton,
        label(mode === 'listen' && !narrow ? 'listenModeOn' : 'listenModeOff'),
        mode === 'listen',
      );
    if (layout.liftButton)
      button(
        layout.liftButton,
        label(mode === 'lift' && !narrow ? 'liftModeOn' : 'liftModeOff'),
        mode === 'lift',
      );
    button(
      layout.quitButton,
      label(narrow ? 'quitShort' : 'quitButton'),
      now < quitUntil && overAt === null,
    );
    // 범례
    g.fillStyle = '#2b2b2b';
    g.font = '13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    const legendY = layout.markButton.y + BUTTON_H + 14;
    g.fillText(label('legendNumber'), 180, legendY);
    g.fillText(label('legendCrack'), 180, legendY + 20);
    if (plan.floodEvery && overAt === null) {
      g.fillStyle = '#1f5c8a';
      g.font = 'bold 14px system-ui, sans-serif';
      g.fillText(label('legendFlood'), 180, legendY + 42);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawHud(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    g.fillStyle = '#2b2b2b';
    g.font = '16px system-ui, sans-serif';
    g.textBaseline = 'top';
    g.fillText(label('basket'), 16, 10);
    g.fillText(
      replay.kept
        .slice(-10)
        .map((id) => oreOf(id)?.emoji ?? '◆')
        .join(''),
      16,
      32,
    );
    // 곡괭이 힘: 숫자 + 막대
    g.textAlign = 'end';
    g.font = '14px system-ui, sans-serif';
    g.fillText(label('strokes'), w - 16, 12);
    g.textAlign = 'start';
    const barW = 120;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(w - 16 - barW, 34, barW, 10);
    g.fillStyle = '#c0582b';
    g.fillRect(w - 16 - barW, 34, (barW * replay.strokesLeft) / plan.strokes, 10);
    // 안전모·화약 남은 수
    const gear = [
      plan.helmets > plan.props ? `⛑️ ${Math.max(0, replay.helmetsLeft - plan.props)}` : '',
      plan.props > 0 ? `🪵 ${Math.min(plan.props, replay.helmetsLeft)}` : '',
      plan.blasts > 0 ? `🧨 ${replay.blastsLeft}` : '',
    ]
      .filter(Boolean)
      .join('  ');
    if (gear) {
      g.textAlign = 'end';
      g.font = '14px system-ui, sans-serif';
      g.fillStyle = '#2b2b2b';
      g.fillText(gear, w - 16, 52);
      g.textAlign = 'start';
    }

    const at = replay.helped.at(-1);
    const { x0, y0, cell, gap } = layout;
    pal.draw(
      g,
      now,
      {
        x: w / 2,
        y: 38,
        size: 28,
        to:
          at !== undefined && pal.acting(now)
            ? {
                x: x0 + (at % size) * (cell + gap) + cell / 2,
                y: y0 + Math.floor(at / size) * (cell + gap) + cell / 2,
              }
            : undefined,
      },
      { dig: replay.helped.length - replay.melted, smelt: replay.melted },
    );

    const message = messageFor();
    if (message) {
      const width = fitFont(g, message, w - 40, 17) + 28;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const y = 92;
      g.fillStyle = 'rgba(255,250,240,0.94)';
      g.fillRect((w - width) / 2, y - 18, width, 36);
      g.fillStyle = note?.kind === 'rockfall' ? '#c0402b' : '#2b2b2b';
      g.fillText(message, w / 2, y);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function messageFor(): string {
    if (note && (now < note.until || overAt !== null)) return label(note.kind);
    if (mode === 'blast') return label('readyBlast');
    if (mode === 'mark') return label('readyMark');
    if (mode === 'listen') return label('readyListen');
    if (mode === 'lift') return label('readyLift');
    if (replay.strokesLeft <= 0) return label('strokesOut');
    if (plan.find && !plan.find.cells.every((i) => replay.dug[i]))
      return label(
        plan.glow.length > 0
          ? 'glow'
          : plan.find.grade !== 'legend'
            ? 'glint'
            : replay.felt.length > 0
              ? 'legendFelt'
              : 'legend',
      );
    if (plan.gleam?.length && hits.length === 0)
      return label(palUses(plan, 'gleam') > 0 ? 'gleam' : 'sense');
    if (plan.omen && hits.length === 0) return plan.omen.text;
    if (plan.burrowed.length > 0 && hits.length === 0) return label('palBurrow');
    return label(plan.floodEvery ? 'leak' : 'ready');
  }
}

export const miningMinigame = defineMinigame('job.mining', createMiningScene);
