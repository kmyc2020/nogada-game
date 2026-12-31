/**
 * E2E 테스트 훅: 주소에 `?test=1`이 있을 때만 window.__nogadaTest를 연다.
 * E2E가 시간·실력에 흔들리지 않게 상태를 직접 조작하고, 진행 중인 미니게임에 성과를 주입해 즉시 끝낸다.
 */
import type { GameStore } from '../store/gameStore';
import type { HomeScene } from '../world/homeScene';
import type { WorldHandle } from '../world/scene';

export interface NogadaTestApi {
  dispatch: GameStore['dispatch'];
  getState: GameStore['getState'];
  /** 대기 중인 자동 저장을 바로 쓴다 */
  flush: GameStore['flush'];
  /** 상태를 통째로 바꾼다(돈·등급 준비용. 화면은 새 상태로 다시 그린다) */
  replaceState: GameStore['replaceState'];
  /** 마을: 캐릭터 자리 보기·장소로 걸어가기·바로 옮기기 */
  world: {
    position(): ReturnType<WorldHandle['position']> | null;
    walkTo(placeId: string): void;
    warp(placeId: string): void;
    /** 마을에 놓인 오늘의 일의 모습 */
    happening(): ReturnType<WorldHandle['happening']>;
    body(): ReturnType<WorldHandle['body']>;
  };
  /** 우리 집 방 안(M9-40b). 들어가 있지 않으면 null */
  home(): HomeScene | null;
  minigame: {
    /** 진행 중인 미니게임 ID(없으면 null) */
    active(): string | null;
    /** 판을 즉시 끝낸다. result를 주면 그 성과로, 없으면 지금까지의 성과로. 진행 중인 판이 없으면 false */
    finish(result?: unknown): boolean;
    pause(): boolean;
    isPaused(): boolean;
    /** 진행 중인 판의 계획(미니게임에 넘긴 그대로) */
    plan(): unknown;
    /** 장면 내부 상태(단계·장력 등) */
    inspect(): Readonly<Record<string, unknown>> | null;
  };
}

/** 진행 중인 미니게임(MinigamePlayer가 등록한다) */
export interface ActiveMinigame {
  id: string;
  finish(result?: unknown): void;
  pause(): void;
  isPaused(): boolean;
  plan: unknown;
  inspect(): Readonly<Record<string, unknown>> | null;
}

let activeMinigame: ActiveMinigame | null = null;

export function setActiveMinigame(minigame: ActiveMinigame | null): void {
  activeMinigame = minigame;
}

let activeWorld: WorldHandle | null = null;

export function setActiveWorld(world: WorldHandle | null): void {
  activeWorld = world;
}

let activeHome: HomeScene | null = null;

export function setActiveHome(home: HomeScene | null): void {
  activeHome = home;
}
/** 맛보기가 마을이 뜬 뒤 어디로 걸어갈지 정할 때 쓴다 */
/** 그 자리로 바로 옮긴다 */
export const warpWorldTo = (id: string): void => activeWorld?.warp(id);
export const walkWorldTo = (id: string): void => activeWorld?.walkTo(id);

declare global {
  interface Window {
    __nogadaTest?: NogadaTestApi;
  }
}

export function isTestMode(): boolean {
  return new URLSearchParams(location.search).has('test');
}

export function installTestHooks(game: GameStore): () => void {
  if (!isTestMode()) return () => {};
  window.__nogadaTest = {
    dispatch: game.dispatch,
    getState: game.getState,
    flush: game.flush,
    replaceState: game.replaceState,
    world: {
      position: () => activeWorld?.position() ?? null,
      walkTo: (id) => activeWorld?.walkTo(id),
      warp: (id) => activeWorld?.warp(id),
      happening: () => activeWorld?.happening() ?? null,
      body: () => activeWorld?.body() ?? null,
    },
    home: () => activeHome,
    minigame: {
      active: () => activeMinigame?.id ?? null,
      finish(result) {
        if (!activeMinigame) return false;
        activeMinigame.finish(result);
        return true;
      },
      pause() {
        if (!activeMinigame) return false;
        activeMinigame.pause();
        return true;
      },
      isPaused: () => activeMinigame?.isPaused() ?? false,
      plan: () => activeMinigame?.plan ?? null,
      inspect: () => activeMinigame?.inspect() ?? null,
    },
  };
  return () => {
    delete window.__nogadaTest;
  };
}
