/**
 * 큰 장날 겨루기(M8-04). 철마다 다른 놀이 네 가지가 한 틀을 쓴다.
 * 규칙은 core/fairPlay, 여기서는 그리고 고르게만 한다. 성과는 이겼는지뿐이고 상은 코어가 준다.
 */
import { cue } from '../../audio/cue';
import type { FairKind, FairSetup } from '../../core/fairPlay';
import { isCalm } from '../../gfx/comfort';
import type { Look, WandererDef } from '../../data/schema';
import { defineMinigame } from '../engine/host';
import type { Scene, SceneContext } from '../engine/types';
import type { BladeSetup } from '../../core/blade';
import type { CardSetup } from '../../core/cardPlay';
import { bladeBoard } from './blade';
import { cardBoard } from './cards';
import { cookBoard } from './cook';
import { box, buttonPad, words, write } from './frame';
import { raceBoard } from './race';
import { tradeBoard } from './trade';
import type { WatchSetup } from '../../core/watch';
import { watchBoard, type WatchFace } from './watch';
import type { InnSetup } from '../../core/innWrestle';
import type { FeudSetup } from '../../core/feudPlay';
import type { AuctionSetup } from '../../core/auctionPlay';
import { feudBoard } from './feud';
import { auctionBoard } from './auction';
import type { NightDeal } from '../../core/night';
import { nightBoard, type NightSetup } from './night';
import { tavernBoard, type TavernSetup } from './tavern';
import type { Serving } from '../../core/tavern';
import { innBoard, wrestleBoard } from './wrestle';

export interface FairPlan extends FairSetup {
  kind: FairKind;
  rival: { name: string; look: Look };
}
/** 주막 씨름(M9-03). tip = 지금까지 들은 귀띔 */
export interface InnPlan {
  kind: 'inn';
  setup: InnSetup;
  rival: { name: string; look: Look };
  tip: string | null;
}
/** 떠돌이 고수와 칼 맞대기(M9-20c) */
export interface BladePlan {
  kind: 'blade';
  setup: BladeSetup;
  rival: Pick<WandererDef, 'name' | 'look' | 'arm' | 'forms'>;
  tip: string | null;
}
/** 달 없는 밤 마을 지키기(M9-20c) */
export interface WatchPlan {
  kind: 'watch';
  setup: WatchSetup;
  /** 거드는 이웃과 펫의 이름과 생김새 */
  faces: Record<string, WatchFace>;
  /** 몇째 밤인지 */
  night: number;
}
/** 그림패(M9-20d) */
export interface CardsPlan {
  kind: 'cards';
  setup: CardSetup;
  rival: { name: string; look: Look };
  tip: string | null;
}
/** 저녁 주막(M9-30b) */
export interface TavernPlan {
  kind: 'tavern';
  setup: TavernSetup;
}
/** 넉살과 장사 겨루기(M9-30c) */
export interface FeudPlan {
  kind: 'feud';
  setup: FeudSetup;
  rival: { name: string; look: Look };
}
/** 궤짝 경매(M9-30d). bidders = 신중한 이 · 허풍쟁이 · 욱하는 이 */
export interface AuctionPlan {
  kind: 'auction';
  setup: AuctionSetup;
}
/** 도깨비 야시장(M9-30i) */
export interface NightPlan {
  kind: 'night';
  setup: NightSetup;
}
export interface FairResult {
  won: boolean;
  /** 야시장: 바꾼 것들, 씨름을 하러 가는지 */
  deals?: NightDeal[];
  wrestle?: boolean;
  /** 장사 겨루기: 그날 남긴 돈(나, 넉살) */
  score?: [number, number];
  /** 경매: 궤짝마다 산 값(개) */
  bids?: (number | null)[];
  /** 저녁 주막: 손님마다 낸 음식 */
  serves?: Serving[];
  /** 칼 맞대기: 수첩에 적힌 초식(비트) */
  known?: number;
  /** 달 없는 밤: 남은 마을 등불 */
  lights?: number;
}

const BOARDS = { cook: cookBoard, race: raceBoard, wrestle: wrestleBoard, trade: tradeBoard };

export function createFairScene(
  plan:
    | FairPlan
    | InnPlan
    | BladePlan
    | WatchPlan
    | CardsPlan
    | TavernPlan
    | FeudPlan
    | AuctionPlan
    | NightPlan,
  ctx: SceneContext<FairResult>,
): Scene<FairResult> {
  const say = words(ctx.labels);
  const board =
    plan.kind === 'inn'
      ? innBoard(plan.setup, plan.rival.look, say, plan.tip)
      : plan.kind === 'blade'
        ? bladeBoard(plan.setup, plan.rival, say, plan.tip)
        : plan.kind === 'watch'
          ? watchBoard(plan.setup, plan.faces, say)
          : plan.kind === 'cards'
            ? cardBoard(plan.setup, plan.rival.look, say, plan.tip)
            : plan.kind === 'tavern'
              ? tavernBoard(plan.setup, say)
              : plan.kind === 'feud'
                ? feudBoard(plan.setup, plan.rival.look, say)
                : plan.kind === 'auction'
                  ? auctionBoard(plan.setup, say)
                  : plan.kind === 'night'
                    ? nightBoard(plan.setup, say)
                    : BOARDS[plan.kind](plan, plan.rival.look, say);
  const pad = buttonPad();
  let now = 0;
  let overAt: number | null = null;
  let finished = false;
  const result = (): FairResult => ({
    won: board.won() === true,
    ...(board.known && { known: board.known() }),
    ...(board.score && { score: board.score() }),
    ...(board.deals && { deals: board.deals(), wrestle: board.wrestles?.() ?? false }),
    ...(board.bids && { bids: board.bids() }),
    ...(board.serves && { serves: board.serves() }),
    ...(board.lights && { lights: board.lights() }),
  });

  return {
    update(_dt, input, t) {
      now = t;
      if (overAt !== null) {
        if (now > overAt + 500 && input.events.some((e) => e.type === 'tap') && !finished) {
          finished = true;
          ctx.finish(result());
        }
        return;
      }
      if (board.busy(now)) return;
      // 야시장은 이기고 지는 판이 아니라 나서면 바로 끝난다
      if (board.deals && board.won() !== null && !finished) {
        finished = true;
        ctx.finish(result());
        return;
      }
      if (board.won() !== null) {
        overAt = now;
        cue(board.won() ? 'won' : 'lost');
        return;
      }
      // 화면이 버벅이면 누름 여럿이 한꺼번에 온다. 하나씩 보아 뒤의 것을 잃지 않는다
      for (const e of input.events) {
        if (board.busy(now) || board.won() !== null) break;
        const pressed = pad.read({ ...input, events: [e] }, board.buttons());
        if (pressed) cue(plan.kind === 'wrestle' || plan.kind === 'inn' ? 'grab' : 'tap');
        pressed?.press();
      }
    },
    render(g, view) {
      board.draw(g, view, now);
      box(g, -4, -8, 368, 44, 'rgba(58,36,18,0.88)');
      write(g, say(`title.${plan.kind}`), 12, 19, 15, '#ffe9b8', 'left', true, 180);
      write(
        g,
        plan.kind === 'watch'
          ? say('n.night', { n: plan.night })
          : plan.kind === 'tavern' || plan.kind === 'auction' || plan.kind === 'night'
            ? (board.aside?.() ?? '')
            : say('versus', { name: plan.rival.name }),
        348,
        19,
        14,
        '#ffffff',
        'right',
        true,
        160,
      );
      if (overAt === null) {
        if (!board.busy(now) && board.won() === null) pad.draw(g, board.buttons());
        else {
          g.globalAlpha = 0.45;
          pad.draw(g, board.buttons());
          g.globalAlpha = 1;
        }
        return;
      }
      const won = result().won;
      const k = isCalm() ? 1 : Math.min(1, (now - overAt) / 260);
      g.fillStyle = `rgba(30,18,8,${0.55 * k})`;
      g.fillRect(0, 0, 360, 640);
      box(g, 30, 230, 300, 170, won ? '#fff3c4' : '#f2ece0', won ? '#d0862a' : '#8a7a62', 18);
      write(
        g,
        plan.kind === 'watch'
          ? won
            ? '🌅'
            : '🌑'
          : won
            ? '🎉'
            : plan.kind === 'tavern'
              ? '🍚'
              : '🍡',
        180,
        272,
        44,
      );
      write(
        g,
        say(
          `over.${won ? 'won' : 'lost'}${plan.kind === 'watch' || plan.kind === 'tavern' || plan.kind === 'auction' ? `.${plan.kind}` : ''}`,
        ),
        180,
        322,
        24,
        '#33261a',
        'center',
        true,
        280,
      );
      write(g, say('over.tap'), 180, 366, 15, '#6b5a45', 'center', false);
      if (won && !isCalm())
        for (let i = 0; i < 28; i++) {
          g.fillStyle = ['#ff8f6b', '#ffd45e', '#8fe3c7', '#9cc4ff'][i % 4]!;
          g.fillRect((i * 53) % 360, ((now / 6 + i * 71) % 700) - 30, 7, 11);
        }
    },
    currentResult: result,
    inspect: () => ({
      phase: overAt === null ? 'play' : 'over',
      // 움직이는 동안에는 눌러도 듣지 않는다
      buttons: board
        .buttons()
        .map(({ id, x, y, w, h, off }) => ({ id, x, y, w, h, off: !!off || board.busy(now) })),
      ...board.inspect(),
    }),
  };
}

export const fairMinigame = defineMinigame('fair', createFairScene);
