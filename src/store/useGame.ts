/** Preact 연결: 게임 저장소를 컨텍스트로 내려주고, 상태 일부를 구독하는 훅 */
import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { Action } from '../core/actions';
import type { GameEvent } from '../core/events';
import { withOwn } from '../core/ownDish';
import type { GameState } from '../core/state';
import type { GameData } from '../data';
import type { GameStore } from './gameStore';
import type { KeyValueStore } from './storage';

/** 저장 칸을 오가는 일(M9-01). 맛보기와 저장이 안 되는 환경에는 없다 */
export interface SlotActions {
  /** 지금 칸의 이름 */
  name: string;
  /** 저장하고 시작 화면으로 */
  toTitle(): void;
  /** 빈 칸에서 새로 시작한다. 빈 칸이 없으면 false */
  newGame(): boolean;
  /** 지금 저장을 빈 칸에 복사하고 그 칸의 이름을 돌려준다. 빈 칸이 없으면 null */
  copy(): string | null;
}

export interface GameContextValue {
  game: GameStore;
  data: GameData;
  /** 실제로 쓰는 저장소(백업·설정 읽기용) */
  store: KeyValueStore;
  storageOk: boolean;
  slots?: SlotActions;
  /** 새 게임 상태 만들기(시드·시각은 브라우저에서) */
  createNewGame(): GameState;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGameContext(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('GameContext가 없습니다');
  // 지은 요리의 이름과 힘을 채운 콘텐츠를 준다(M9-20a)
  const data = withOwn(value.game.getState(), value.data);
  return data === value.data ? value : { ...value, data };
}

export function useData(): GameData {
  return useGameContext().data;
}

export function useDispatch(): (action: Action) => GameEvent[] {
  return useGameContext().game.dispatch;
}

/** 얕은 비교: 객체의 각 속성을 Object.is로 비교한다 */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) =>
    Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

/** 구조 비교(작은 목록·요약용) */
export function jsonEqual<T>(a: T, b: T): boolean {
  return Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 상태에서 고른 값을 구독한다. 고른 값이 바뀔 때만 다시 그린다(기본 Object.is 비교).
 * selector는 상태와 데이터를 받는다(파생값은 core selector를 쓴다).
 */
export function useGame<T>(
  selector: (state: GameState, data: GameData) => T,
  isEqual: (a: T, b: T) => boolean = Object.is,
): T {
  const { game, data } = useGameContext();
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const equalRef = useRef(isEqual);
  equalRef.current = isEqual;
  const [value, setValue] = useState(() => selector(game.getState(), data));
  const valueRef = useRef(value);
  useEffect(() => {
    const update = (state: GameState) => {
      const next = selectorRef.current(state, withOwn(state, data));
      if (equalRef.current(valueRef.current, next)) return;
      valueRef.current = next;
      // 함수형 갱신으로 넘겨 고른 값 자체가 갱신 함수로 오해되지 않게 한다
      setValue(() => next);
    };
    update(game.getState());
    return game.subscribe(update);
  }, [game, data]);
  return value;
}
