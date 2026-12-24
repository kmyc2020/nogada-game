/**
 * 밭 돌보기 미니게임 (PLAN §4.3 ⑤, M3-03): 시간 제한 없는 턴제 퍼즐.
 *
 * - 칸을 누르면 손 하나를 써서 그 칸의 일을 한다: 벌레 잡기 > 잡초 뽑기(큰 잡초는 여러 번) > 물 주기.
 * - 손을 쓸 때마다 한 차례가 흐른다: 벌레는 화살표 쪽으로 한 칸 가서 갉고, 잡초는 칸의 숫자만큼 차례가 지나면 자란다.
 * - 모든 것이 화면에 보이므로 반응 속도는 필요 없다. 손을 다 쓰거나 '그만하기'를 두 번 누르면 끝난다.
 * - 조작: 누르기(탭·클릭), 방향키로 고르고 Space/Enter.
 *
 * 판 계획은 코어가 정하고, 여기서는 누른 칸 순서(성과)만 만든다. 밭의 변화와 점수는 코어 함수를 그대로 쓴다.
 */
import { cue } from '../../audio/cue';
import {
  applyTap,
  reachOf,
  bugNext,
  careScore,
  settleBoard,
  tapKind,
  type FarmcareBoard,
  type FarmcarePlan,
  type FarmcareResult,
  type TapKind,
} from '../../core/jobs/farmcare';
import { gridCellAt, inRect, stepCursor, type Grid, type Rect } from '../engine/grid';
import { defineMinigame } from '../engine/host';
import { palActor } from '../engine/pal';
import type { InputEvent, Scene, SceneContext, StageView } from '../engine/types';

/** 판이 끝난 뒤 결과를 보여 주는 시간(ms) */
const OVER_MS = 2200;
const NOTE_MS = 1400;
const QUIT_CONFIRM_MS = 2500;

const BOARD_TOP = 132;
const BOARD_SIDE = 12;
const GAP = 4;
const BUTTON_H = 52;

export interface FarmcareLayout extends Grid {
  quitButton: Rect;
}

/** 판 크기에 맞춘 배치. 테스트(E2E)도 이 값으로 칸 위치를 찾는다 */
export function farmcareLayout(size: number, width = 360): FarmcareLayout {
  const cell = Math.floor((width - BOARD_SIDE * 2 - GAP * (size - 1)) / size);
  const boardW = cell * size + GAP * (size - 1);
  const x0 = Math.round((width - boardW) / 2);
  return {
    x0,
    y0: BOARD_TOP,
    cols: size,
    rows: size,
    cell,
    gap: GAP,
    quitButton: { x: x0, y: BOARD_TOP + boardW + 18, w: boardW, h: BUTTON_H },
  };
}

type Note = TapKind | 'idle' | 'quitConfirm' | 'quit' | 'clear' | 'done';

const ARROWS = ['▲', '▶', '▼', '◀'] as const;

export function createFarmcareScene(
  plan: FarmcarePlan,
  ctx: SceneContext<FarmcareResult>,
): Scene<FarmcareResult> {
  const { size } = plan;
  const layout = farmcareLayout(size);
  const taps: number[] = [];
  let board: FarmcareBoard = plan.start;
  let final: FarmcareBoard | null = null;
  let cursor = Math.floor(size / 2) * size + Math.floor(size / 2);
  let keyboardUsed = false;
  let now = 0;
  let note: { kind: Note; until: number } | null = null;
  let quitUntil = -1;
  let overAt: number | null = null;
  let finished = false;
  const pal = palActor(plan.pals);
  let greeted = false;

  const left = () => plan.actions - taps.length;
  /** 지금 손을 놓으면 받을 점수(0~100) */
  const expected = () => Math.round(careScore(plan, settleBoard(plan, board)) * 100);

  const label = (key: string) =>
    (ctx.labels[key] ?? key)
      .replace('{pal}', pal.who())
      .replace('{left}', String(left()))
      .replace('{total}', String(plan.actions))
      .replace('{score}', String(expected()))
      .replace('{tugs}', String(plan.bigWeedTaps));

  const say = (kind: Note, at: number) => {
    note = { kind, until: at + NOTE_MS };
  };

  const snapshot = (): FarmcareResult => ({ taps: [...taps] });

  const end = (kind: Note, at: number) => {
    final = settleBoard(plan, board);
    say(kind, at);
    overAt = at;
  };

  /** 방금 돌본 칸들(호미가 있으면 옆 칸까지) */
  let lastTap = { cell: 0, until: -1 };
  const tap = (i: number, at: number) => {
    if (overAt !== null) return;
    const step = applyTap(plan, board, i);
    if (!step) return say('idle', at);
    board = step.board;
    taps.push(i);
    cue('dig');
    lastTap = { cell: i, until: at + 350 };
    say(step.kind, at);
    // 벌레도 잡초도 마른 흙도 없으면 새 일이 생기지 않으므로 손이 남아도 끝낸다
    if (!board.cells.some((_, c) => tapKind(plan, board, c))) end('clear', at);
    else if (left() <= 0) end('done', at);
  };

  const quit = (at: number) => {
    if (overAt !== null) return;
    if (at < quitUntil) end('quit', at);
    else {
      quitUntil = at + QUIT_CONFIRM_MS;
      say('quitConfirm', at);
    }
  };

  const onEvent = (e: InputEvent) => {
    switch (e.type) {
      // 길게 누르기에 다른 뜻이 없으므로 천천히 눌러도 탭으로 받는다
      case 'longpress':
      case 'tap': {
        if (e.byKey) {
          keyboardUsed = true;
          return tap(cursor, e.t);
        }
        if (inRect(layout.quitButton, e.x, e.y)) return quit(e.t);
        const i = gridCellAt(layout, e.x, e.y);
        if (i === null) return;
        cursor = i;
        tap(i, e.t);
        return;
      }
      case 'command':
        keyboardUsed = true;
        if (e.command !== 'mark' && e.command !== 'tool')
          cursor = stepCursor(layout, cursor, e.command);
        return;
      default:
        return;
    }
  };

  return {
    update(_dtMs, input, t) {
      now = t;
      if (!greeted) {
        greeted = true;
        if (plan.grazed.length + plan.gulped.length > 0)
          pal.act(t, [
            ...(plan.grazed.length > 0 ? (['graze'] as const) : []),
            ...(plan.gulped.length > 0 ? (['gulp'] as const) : []),
          ]);
      }
      for (const e of input.events) onEvent(e);
      if (overAt !== null && now >= overAt + OVER_MS && !finished) {
        finished = true;
        ctx.finish(snapshot());
      }
    },

    render(g, view) {
      drawBackground(g, view);
      drawBoard(g, final ?? board);
      drawButtons(g);
      drawHud(g, view);
    },

    currentResult: snapshot,

    inspect: () => ({
      phase: overAt === null ? 'tending' : 'over',
      now,
      left: left(),
      taps: taps.length,
      turn: board.turn,
      expected: expected(),
      score: final ? Math.round(careScore(plan, final) * 100) : null,
      bugs: board.bugs.map((b) => ({ ...b })),
      work: board.cells.map((_, i) => tapKind(plan, board, i)),
      cursor,
      note: note && now < note.until ? note.kind : null,
      layout,
    }),
  };

  // ── 그리기 ────────────────────────────────────────

  function drawBackground(g: CanvasRenderingContext2D, view: StageView) {
    const sky = g.createLinearGradient(0, 0, 0, view.height);
    sky.addColorStop(0, '#dfe9c6');
    sky.addColorStop(1, '#a9c08a');
    g.fillStyle = sky;
    g.fillRect(0, 0, view.width, view.height);
  }

  function drawBoard(g: CanvasRenderingContext2D, b: FarmcareBoard) {
    const { x0, y0, cell, gap } = layout;
    const over = overAt !== null;
    const at = (i: number) => ({
      x: x0 + (i % size) * (cell + gap),
      y: y0 + Math.floor(i / size) * (cell + gap),
    });
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    b.cells.forEach((c, i) => {
      const { x, y } = at(i);
      // 흙: 마른 흙은 밝고 갈라진 무늬
      g.fillStyle = c.dry ? '#d8b77c' : '#6e4d31';
      g.fillRect(x, y, cell, cell);
      if (c.dry) {
        g.strokeStyle = '#9a7a48';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x + cell * 0.15, y + cell * 0.3);
        g.lineTo(x + cell * 0.4, y + cell * 0.45);
        g.lineTo(x + cell * 0.35, y + cell * 0.7);
        g.moveTo(x + cell * 0.4, y + cell * 0.45);
        g.lineTo(x + cell * 0.7, y + cell * 0.35);
        g.stroke();
      }
      // 작물(가운데 아래, 작게): 갉힌 만큼 흐려진다
      g.globalAlpha = Math.max(0.3, 1 - c.bites * 0.25);
      g.font = `${Math.round(cell * 0.32)}px system-ui, sans-serif`;
      g.fillText('🥬', x + cell / 2, y + cell * 0.74);
      g.globalAlpha = 1;
      if (c.weed > 0) {
        g.font = `${Math.round(cell * (c.weed === 2 ? 0.5 : 0.36))}px system-ui, sans-serif`;
        g.fillText(c.weed === 2 ? '🌾' : '🌿', x + cell / 2, y + cell * 0.36);
        // 자라기까지 남은 차례(오른쪽 위 동그라미)
        g.fillStyle = c.weed === 2 ? '#a33a2a' : '#2f6b3a';
        g.beginPath();
        g.arc(x + cell - 11, y + 11, 9, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ffffff';
        g.font = 'bold 12px system-ui, sans-serif';
        g.fillText(String(c.weedTimer), x + cell - 11, y + 11.5);
        if (c.weed === 2) {
          for (let k = 0; k < plan.bigWeedTaps; k++) {
            g.fillStyle = k < c.weedTugs ? '#f0c060' : 'rgba(255,255,255,0.45)';
            g.fillRect(x + 5 + k * 9, y + 5, 6, 4);
          }
        }
      }
      if (c.bites > 0) {
        g.fillStyle = '#c0402b';
        for (let k = 0; k < Math.min(4, c.bites); k++) {
          g.beginPath();
          g.arc(x + 7 + k * 8, y + cell - 7, 3, 0, Math.PI * 2);
          g.fill();
        }
      }
    });
    // 벌레와 다음에 갈 방향
    for (const bug of b.bugs) {
      const { x, y } = at(bug.cell);
      g.font = `${Math.round(cell * 0.42)}px system-ui, sans-serif`;
      g.fillText('🐛', x + cell * 0.32, y + cell * 0.4);
      if (!over) {
        const next = bugNext(size, bug);
        const to = at(next.cell);
        const ax = x + cell / 2 + (to.x - x) * 0.42;
        const ay = y + cell / 2 + (to.y - y) * 0.42;
        g.fillStyle = '#ffe14a';
        g.font = 'bold 16px system-ui, sans-serif';
        g.fillText(ARROWS[next.dir], ax, ay);
      }
    }
    if (plan.reach > 0 && now < lastTap.until) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      for (const i of reachOf(plan, lastTap.cell)) {
        const { x, y } = at(i);
        g.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
    if (keyboardUsed && !over) {
      const { x, y } = at(cursor);
      g.strokeStyle = '#f7e14a';
      g.lineWidth = 3;
      g.strokeRect(x - 1.5, y - 1.5, cell + 3, cell + 3);
    }
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawButtons(g: CanvasRenderingContext2D) {
    const r = layout.quitButton;
    const on = now < quitUntil && overAt === null;
    g.fillStyle = on ? '#c0582b' : 'rgba(255,250,240,0.92)';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = '#5e6b4b';
    g.lineWidth = 1.5;
    g.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
    g.fillStyle = on ? '#ffffff' : '#2b2b2b';
    g.font = 'bold 16px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label('quitButton'), r.x + r.w / 2, r.y + r.h / 2);
    g.fillStyle = '#2b2b2b';
    g.font = '13px system-ui, sans-serif';
    g.textBaseline = 'top';
    const legendY = r.y + BUTTON_H + 12;
    g.fillText(label('legendWork'), 180, legendY);
    g.fillText(label('legendTime'), 180, legendY + 20);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function drawHud(g: CanvasRenderingContext2D, view: StageView) {
    const w = view.width;
    g.fillStyle = '#2b2b2b';
    g.textBaseline = 'top';
    g.font = '16px system-ui, sans-serif';
    g.fillText(label('hands'), 16, 10);
    const barW = 120;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillRect(16, 34, barW, 10);
    g.fillStyle = '#3f8a4a';
    g.fillRect(16, 34, (barW * left()) / plan.actions, 10);
    g.fillStyle = '#2b2b2b';
    g.textAlign = 'end';
    g.font = '14px system-ui, sans-serif';
    g.fillText(label(overAt === null ? 'expected' : 'final'), w - 16, 12);
    g.textAlign = 'start';

    const { x0, y0, cell, gap } = layout;
    const [ate] = [...plan.grazed, ...plan.gulped];
    pal.draw(g, now, {
      x: w / 2,
      y: 34,
      size: 30,
      to:
        ate !== undefined
          ? {
              x: x0 + (ate % size) * (cell + gap) + cell / 2,
              y: y0 + Math.floor(ate / size) * (cell + gap) + cell / 2,
            }
          : undefined,
    });

    const message = messageFor();
    g.font = 'bold 17px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const y = 92;
    const width = Math.min(w - 16, g.measureText(message).width + 28);
    g.fillStyle = 'rgba(255,250,240,0.94)';
    g.fillRect((w - width) / 2, y - 18, width, 36);
    g.fillStyle = '#2b2b2b';
    g.fillText(message, w / 2, y);
    g.textAlign = 'start';
    g.textBaseline = 'alphabetic';
  }

  function messageFor(): string {
    if (note && (now < note.until || overAt !== null)) return label(note.kind);
    if (taps.length === 0 && plan.reach > 0) return label('hoe');
    if (taps.length === 0 && plan.grazed.length + plan.gulped.length > 0)
      return label(
        plan.grazed.length === 0 ? 'palGulp' : plan.gulped.length === 0 ? 'palGraze' : 'palBoth',
      );
    return label('ready');
  }
}

export const farmcareMinigame = defineMinigame('job.farmcare', createFarmcareScene);
