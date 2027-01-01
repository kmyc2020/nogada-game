/**
 * 미니게임 엔진 공용 타입 (PLAN §7.5)
 *
 * 미니게임은 판 계획(Plan)을 받아 플레이하고 성과(Result)만 돌려준다.
 * 돈·보상 계산과 게임 상태 변경은 하지 않는다(코어가 한다).
 * 미니게임은 입력 장치 종류를 모른다: 마우스·터치·펜·키보드는 추상 입력(InputFrame)으로 바뀐다.
 */

import type { Taught } from './lesson';
import type { Action } from '../../core/actions';

/** 논리 해상도(9:16). 판정·물리는 이 좌표계로 계산해 화면 크기와 무관하게 같다. */
export const LOGICAL_WIDTH = 360;
export const LOGICAL_HEIGHT = 640;

/** 시각은 모두 '판 시간'(ms, 일시정지 시간 제외, 판 시작 = 0) */
export type InputEvent =
  | { type: 'release'; t: number; x: number; y: number; heldMs: number; cancelled: boolean }
  /** byKey: 동작 키(Space·Enter)로 누른 것. 칸을 고르는 게임은 위치 대신 커서를 쓴다 */
  | { type: 'press'; t: number; x: number; y: number; byKey?: boolean }
  | { type: 'tap'; t: number; x: number; y: number; byKey?: boolean }
  | { type: 'longpress'; t: number; x: number; y: number; byKey?: boolean }
  /** 보조 동작: 마우스 오른쪽 버튼(위치 있음) */
  | { type: 'secondary'; t: number; x: number; y: number }
  /** 키보드 명령: 방향키(누르고 있으면 반복)·표시 키 */
  | { type: 'command'; t: number; command: Command };

/** 키보드 명령. 좌우는 axis로도 들어온다 */
/** mark: 표시(F·M), tool: 보조 도구(B — 광맥의 화약 등), trick: 비법 행위(T), refuse: 안 판다고 하기(N) */
export type Command = 'up' | 'down' | 'left' | 'right' | 'mark' | 'tool' | 'trick' | 'refuse';

/** 고정 간격 한 번(1/60초)에 전달되는 입력 */
export interface InputFrame {
  /** 이번 간격 동안 생긴 입력(시각 순) */
  readonly events: readonly InputEvent[];
  /** 지금 누르고 있는지(주 버튼) */
  readonly isDown: boolean;
  /** 누르고 있으면 누른 지 얼마나 됐는지(ms), 아니면 0 */
  readonly heldMs: number;
  /** 마지막 포인터 위치(논리 좌표). 키보드만 쓰면 스테이지 가운데 */
  readonly x: number;
  readonly y: number;
  /** 이번 간격 동안 누른 채 좌우로 끈 거리(논리 px, 오른쪽 +) */
  readonly dragDx: number;
  /**
   * 이번 간격 동안 포인터가 좌우로 움직인 거리(논리 px, 오른쪽 +).
   * 끌기(dragDx)에 더해 버튼을 누르지 않고 움직인 마우스도 들어간다 — 마우스는 그냥 움직이고,
   * 터치는 화면 아무 곳에서나 끄는 상대 이동(PLAN M2-01). 포인터가 판 밖으로 나갔다 들어오면 그 사이는 세지 않는다
   */
  readonly moveDx: number;
  /** 키보드 좌우 방향(←: -1, →: +1) */
  readonly axis: -1 | 0 | 1;
  /** 여러 손가락·여러 키를 함께 쓰는 게임(전투)용 입력. 다른 게임은 쓰지 않는다 */
  readonly pad?: PadFrame;
}

export interface PadPointer {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly startX: number;
  readonly startY: number;
  /** 손가락이 아니라 마우스 왼쪽 단추 */
  readonly mouse?: boolean;
}

export type PadKey =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'attack'
  | 'dash'
  | 'throw'
  | 'item'
  | 'bomb'
  | 'pet'
  /** 기운이 찬 펫 모두의 큰 재주(M9-70b) */
  | 'big'
  /** 여섯째 것 고르기(M9-107 솥) */
  | 'six'
  /** 펫을 하나씩 내보내고 불러들인다(M9-70) */
  | MateKey;
export type MateKey = 'm1' | 'm2' | 'm3' | 'm4' | 'm5';

export interface PadFrame {
  /** 지금 화면에 닿아 있는 포인터 모두 */
  readonly pointers: readonly PadPointer[];
  /** 이번 간격에 새로 닿은 포인터 */
  readonly pressed: readonly PadPointer[];
  readonly keys: ReadonlySet<PadKey>;
  /** 이번 간격에 새로 눌린 키 */
  readonly keyPressed: readonly PadKey[];
  /** 마우스가 있는 곳(누르지 않아도). 마우스를 쓴 적이 없으면 없다 */
  readonly cursor?: { readonly x: number; readonly y: number };
}

export interface StageView {
  readonly width: number;
  readonly height: number;
}

/** 캔버스 스테이지: 논리 해상도로 그리면 화면에 맞춰 확대·축소된다 */
export interface Stage extends StageView {
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** 브라우저 좌표 → 논리 좌표 */
  toLogical(clientX: number, clientY: number): { x: number; y: number };
  /** 그리기 전에 변환 행렬을 논리 좌표계로 맞춘다 */
  beginFrame(): void;
  destroy(): void;
}

/** 장면이 엔진에 요청할 수 있는 것 */
export interface SceneContext<Result> {
  /** 판을 끝낸다(한 번만 유효) */
  finish(result: Result): void;
  /** 판이 끝나기 전에 일어난 일을 알리고 답을 받는다(필드). 받는 쪽이 없으면 모두 된 것으로 친다 */
  report?(action: Action): ReportReply;
  /** 처음 하는 것 앞에서 판을 멈추고 설명 한 장(`how.이름`)을 편다. 한 번만, 글이 없으면 그냥 지나간다 */
  teach?(key: string, at?: { x: number; y: number; r?: number }): void;
  /** 화면에 그릴 문구(UI 문구는 text.ko.ts에서 넘겨받는다) */
  readonly labels: Readonly<Record<string, string>>;
}

/** 규칙이 받아들였는지와 그 뒤의 게임 시각 */
export interface ReportReply {
  ok: boolean;
  minutesLeft?: number;
  /** 규칙이 낫게 해 준 뒤의 체력(끝없는 굴의 보스를 이겼을 때) */
  hp?: number;
}

/** 미니게임 본체: 고정 간격 갱신 + 그리기 */
export interface Scene<Result> {
  /** dtMs = 고정 간격, now = 이번 간격이 끝나는 판 시간 */
  update(dtMs: number, input: InputFrame, now: number): void;
  render(g: CanvasRenderingContext2D, view: StageView): void;
  /** 지금까지의 성과. '지금 끝내기'와 테스트 훅이 쓴다 */
  currentResult(): Result;
  /** 테스트용 내부 상태(단계·장력 등). 게임 규칙에는 쓰지 않는다 */
  inspect?(): Readonly<Record<string, unknown>>;
}

export interface MinigameOptions {
  onReport?(action: Action): ReportReply;
  labels?: Readonly<Record<string, string>>;
  /** 이미 편 설명(lesson.ts) */
  taught?: Taught;
  /** 화면이 숨겨지면 자동 일시정지(기본 true) */
  autoPause?: boolean;
}

export interface MinigameHandle<Result> {
  readonly paused: boolean;
  readonly finished: boolean;
  /** 판이 흐른 시간(ms, 일시정지 제외). 플레이 기록용 */
  readonly elapsedMs: number;
  /** 처음에 편 설명이 있으면 다시 볼 수 있다. 보면서 멈춤은 풀린다 */
  readonly canReview: boolean;
  review(): void;
  pause(): void;
  resume(): void;
  /** 판을 지금 끝낸다. result를 주면 그 성과로(테스트 훅), 없으면 지금까지의 성과로 */
  finishNow(result?: Result): void;
  destroy(): void;
  /** 테스트용 내부 상태(장면이 제공할 때만) */
  inspect(): Readonly<Record<string, unknown>> | null;
  /** 성과만 전달한다(보상 계산은 코어). 이미 끝났으면 바로 부른다 */
  onFinish(cb: (result: Result) => void): void;
  onPauseChange(cb: (paused: boolean) => void): void;
}

export interface MinigameModule<Plan, Result> {
  /** 노가다 ID와 같게 둔다(예: 'job.fishing') */
  readonly id: string;
  mount(stage: Stage, plan: Plan, opts?: MinigameOptions): MinigameHandle<Result>;
}
