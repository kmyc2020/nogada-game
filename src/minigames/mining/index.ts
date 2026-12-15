/**
 * 광맥 캐기 미니게임 (PLAN §4.3 ③, M1 기본판): 바위판의 돌을 골라 곡괭이로 깬다.
 * 반사신경이 필요 없는 추론 게임이다. 시간 제한이 없고, 곡괭이 힘(친 횟수)만 정해져 있다.
 *
 * - 판 돌에 적힌 숫자 = 이웃 8칸에 묻힌 광석 수. 가는 금 무늬 = 이 돌이나 이웃이 금 간 돌(무늬 없으면 안전).
 * - 금 간 돌을 치면 낙석: 판이 끝나고 캔 것의 일부만 남는다. 단단한 돌은 여러 번 쳐야 깨진다.
 * - 조작: 누르기(탭·클릭)=파기, 길게 누르기·오른쪽 클릭·표시 모드·F 키=표시, 방향키+Space=키보드.
 *
 * 판 계획(광석·금·단단함 배치)은 코어가 정하고, 여기서는 친 칸 순서(성과)만 만든다.
 * 캔 것·낙석 계산은 코어의 재생(replayMining)을 그대로 쓴다(화면과 보상이 어긋나지 않게).
 */
import {
  crackNearby,
  EMPTY_MINING_RESULT,
  hitsNeeded,
  oreAround,
  replayMining,
  type MiningPlan,
  type MiningReplay,
  type MiningResult,
} from '../../core/jobs/mining';
import { defineMinigame } from '../engine/host';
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

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MiningLayout {
  x0: number;
  y0: number;
  cell: number;
  gap: number;
  markButton: Rect;
  quitButton: Rect;
}

/** 판 크기에 맞춘 배치. 테스트(E2E)도 이 값으로 칸 위치를 찾는다 */
export function miningLayout(size: number, width = 360): MiningLayout {
  const cell = Math.floor((width - BOARD_SIDE * 2 - GAP * (size - 1)) / size);
  const boardW = cell * size + GAP * (size - 1);
  const x0 = Math.round((width - boardW) / 2);
  const buttonsY = BOARD_TOP + boardW + 20;
  const half = (boardW - 12) / 2;
  return {
    x0,
    y0: BOARD_TOP,
    cell,
    gap: GAP,
    markButton: { x: x0, y: buttonsY, w: half, h: BUTTON_H },
    quitButton: { x: x0 + half + 12, y: buttonsY, w: half, h: BUTTON_H },
  };
}

type Note =
  | 'found'
  | 'empty'
  | 'hardHit'
  | 'marked'
  | 'alreadyDug'
  | 'quitConfirm'
  | 'rockfall'
  | 'tired'
  | 'allFound'
  | 'quit';

export function createMiningScene(
  plan: MiningPlan,
  ctx: SceneContext<MiningResult>,
): Scene<MiningResult> {
  const { size } = plan;
  const layout = miningLayout(size);
  const hits: number[] = [];
  let replay: MiningReplay = replayOf(hits);
  const marks = new Set<number>();
  let markMode = false;
  let cursor = firstCursor();
  let keyboardUsed = false;
  let now = 0;
  let note: { kind: Note; until: number; ore?: string } | null = null;
  let quitUntil = -1;
  let overAt: number | null = null;
  let quitByPlayer = false;
  let finished = false;

  function replayOf(list: number[]): MiningReplay {
    const r = replayMining(plan, list);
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
      .replace('{n}', String(replay.kept.length))
      .replace('{left}', String(replay.strokesLeft))
      .replace('{total}', String(plan.strokes))
      .replace(
        '{ore}',
        note?.ore ? `${oreOf(note.ore)?.emoji ?? ''} ${oreOf(note.ore)?.name ?? ''}` : '',
      );

  const say = (kind: Note, at: number, ore?: string) => {
    note = ore ? { kind, until: at + NOTE_MS, ore } : { kind, until: at + NOTE_MS };
  };

  const snapshot = (): MiningResult => ({ ...EMPTY_MINING_RESULT, hits: [...hits] });

  const dig = (i: number, at: number) => {
    if (overAt !== null) return;
    if (replay.dug[i]) return say('alreadyDug', at);
    if (marks.has(i)) return say('marked', at);
    hits.push(i);
    const before = replay.collected.length;
    replay = replayOf(hits);
    if (replay.rockfallAt !== null) {
      say('rockfall', at);
      overAt = at;
      return;
    }
    if (replay.collected.length > before)
      say('found', at, replay.collected[replay.collected.length - 1]);
    else if (!replay.dug[i]) say('hardHit', at);
    else say('empty', at);
    if (replay.over) {
      const allFound = replay.collected.length >= plan.cells.filter((c) => c.ore).length;
      say(allFound ? 'allFound' : 'tired', at);
      overAt = at;
    }
  };

  const toggleMark = (i: number) => {
    if (overAt !== null || replay.dug[i]) return;
    if (marks.has(i)) marks.delete(i);
    else marks.add(i);
  };

  const cellAt = (x: number, y: number): number | null => {
    const step = layout.cell + layout.gap;
    const cx = Math.floor((x - layout.x0) / step);
    const cy = Math.floor((y - layout.y0) / step);
    if (cx < 0 || cy < 0 || cx >= size || cy >= size) return null;
    // 칸 사이 틈은 무시
    if (x - layout.x0 - cx * step > layout.cell || y - layout.y0 - cy * step > layout.cell)
      return null;
    return cy * size + cx;
  };

  const inside = (r: Rect, x: number, y: number) =>
    x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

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

  const moveCursor = (dx: number, dy: number) => {
    const x = Math.min(size - 1, Math.max(0, (cursor % size) + dx));
    const y = Math.min(size - 1, Math.max(0, Math.floor(cursor / size) + dy));
    cursor = y * size + x;
  };

  const onEvent = (e: InputEvent) => {
    switch (e.type) {
      case 'tap': {
        if (e.byKey) {
          keyboardUsed = true;
          if (markMode) toggleMark(cursor);
          else dig(cursor, e.t);
          return;
        }
        if (inside(layout.markButton, e.x, e.y)) {
          markMode = !markMode;
          return;
        }
        if (inside(layout.quitButton, e.x, e.y)) return quit(e.t);
        const i = cellAt(e.x, e.y);
        if (i === null) return;
        cursor = i;
        if (markMode) toggleMark(i);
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
        else if (e.command === 'up') moveCursor(0, -1);
        else if (e.command === 'down') moveCursor(0, 1);
        else if (e.command === 'left') moveCursor(-1, 0);
        else moveCursor(1, 0);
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
      markMode,
      cursor,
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
        if (c.ore) {
          g.font = `${Math.round(cell * 0.55)}px system-ui, sans-serif`;
          g.fillText(oreOf(c.ore)?.emoji ?? '◆', x + cell / 2, y + cell / 2 + 1);
        } else {
          const n = oreAround(size, plan.cells, i);
          if (n > 0) {
            g.fillStyle = ['#2f6b3a', '#2b55a0', '#9a3b2b', '#6b2b9a'][Math.min(3, n - 1)]!;
            g.font = `bold ${Math.round(cell * 0.5)}px system-ui, sans-serif`;
            g.fillText(String(n), x + cell / 2, y + cell / 2 + 1);
          }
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
        if (c.ore) g.fillText(oreOf(c.ore)?.emoji ?? '◆', x + cell / 2, y + cell / 2 + 1);
        else if (c.cracked)
          g.fillText(i === replay.rockfallAt ? '💥' : '⚠️', x + cell / 2, y + cell / 2 + 1);
        g.globalAlpha = 1;
      }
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
    const button = (r: Rect, text: string, on: boolean) => {
      g.fillStyle = on ? '#c0582b' : 'rgba(255,250,240,0.92)';
      g.fillRect(r.x, r.y, r.w, r.h);
      g.strokeStyle = '#5e554b';
      g.lineWidth = 1.5;
      g.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
      g.fillStyle = on ? '#ffffff' : '#2b2b2b';
      g.font = 'bold 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, r.x + r.w / 2, r.y + r.h / 2);
    };
    button(layout.markButton, label(markMode ? 'markModeOn' : 'markModeOff'), markMode);
    button(layout.quitButton, label('quitButton'), now < quitUntil && overAt === null);
    // 범례
    g.fillStyle = '#2b2b2b';
    g.font = '13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    const legendY = layout.markButton.y + BUTTON_H + 14;
    g.fillText(label('legendNumber'), 180, legendY);
    g.fillText(label('legendCrack'), 180, legendY + 20);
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

    const message = messageFor();
    if (message) {
      g.font = 'bold 17px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const y = 92;
      const width = Math.min(w - 16, g.measureText(message).width + 28);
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
    return label(markMode ? 'readyMark' : 'ready');
  }
}

export const miningMinigame = defineMinigame('job.mining', createMiningScene);
