/** 용 울음 (LOOP §6.3, M8-06e): 스무 날에 한 번, 고른 날씨나 하늘의 날을 이튿날로 부른다. 부른 하늘은 `meta.called`에 적힌다 */
import type { GameData, SkyDef, WeatherDef } from '../data';
import { skyOn } from './calendar';
import type { RejectReason } from './events';
import { soarOf } from './pets';
import type { GameState } from './state';
import { weatherOn } from './world';

/** 부를 수 있는 하늘: 하늘의 날 다섯과, 어느 철에든 오는 날씨 */
export function cryChoices(data: GameData): { skies: SkyDef[]; weathers: WeatherDef[] } {
  const { cards, kinds } = data.world.weather;
  return {
    skies: data.world.sky.kinds,
    weathers: kinds.filter((w) => Object.values(cards).some((c) => (c[w.id] ?? 0) > 0)),
  };
}

/** 다시 부를 수 있는 날 */
export const cryAgainOn = (state: GameState, data: GameData): number => {
  const { called } = state.meta;
  const soar = soarOf(state, data)?.soar;
  // 부른 하늘은 운 날의 이튿날에 온다
  return called && soar ? called.day - 1 + soar.cryDays : 0;
};

export function cryBlock(state: GameState, data: GameData, sky: string): RejectReason | null {
  if (!soarOf(state, data)) return 'unknown-pet';
  if (state.jobs.active) return 'job-in-progress';
  if (cryAgainOn(state, data) > state.clock.day) return 'cry-rest';
  const { skies, weathers } = cryChoices(data);
  if (![...skies, ...weathers].some((k) => k.id === sky)) return 'unknown-item';
  const next = state.clock.day + 1;
  const comes = [...skyOn(data, state.meta, next), weatherOn(data, state.meta, next)];
  return comes.some((k) => k.id === sky) ? 'already-done' : null;
}
