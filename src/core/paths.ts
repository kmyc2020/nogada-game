/** 무기의 갈래(M9-20b): 같은 칼이라도 빠른 칼과 묵직한 칼로 갈라 키운다. 익힘은 갈래마다 따로 쌓이고, 갈래는 언제든 바꾼다 */
import type { CombatConfig, GameData, PathDef } from '../data';
import type { FightKind } from './repair';
import type { GameState } from './state';

export interface PathPower {
  def: PathDef;
  /** 1~3 */
  tier: number;
}

export const pathsOf = (data: GameData, style: string): PathDef[] =>
  data.gear.paths.list.filter((x) => x.style === style);

export const pathSkill = (state: GameState, pathId: string): number =>
  state.gear.skill[pathId] ?? 0;

export const pathTier = (state: GameState, data: GameData, pathId: string): number =>
  data.gear.paths.tiers.filter((need) => pathSkill(state, pathId) >= need).length;

/** 그 무기로 고른 갈래. 아직 고르지 않았으면 null */
export function pathFor(state: GameState, data: GameData, style: string): PathPower | null {
  const def = data.gear.paths.list.find((x) => x.id === state.gear.path[style]);
  return def ? { def, tier: pathTier(state, data, def.id) } : null;
}

/** 갈래의 배율과 힘을 얹은 싸움 규칙 */
export function withPath(config: CombatConfig, path: PathPower | null): CombatConfig {
  if (!path) return config;
  const { def, tier } = path;
  const power = def.power[tier - 1]!;
  const tune = (kind: 'light' | 'heavy', w: CombatConfig['weapons'][number]) => {
    const { damage = 1, duration = 1, reach = 1, arc = 1 } = def[kind];
    const strike = w[kind];
    return {
      ...strike,
      damage: strike.damage * damage,
      hitAt: Math.round(strike.hitAt * duration),
      duration: Math.round(strike.duration * duration),
      reach: Math.round(strike.reach * reach),
      arc: Math.min(360, Math.round(strike.arc * arc)),
      ...(def.kind === 'skewer' && kind === 'heavy' && { pierce: true, interrupt: power }),
    };
  };
  return {
    ...config,
    path: { kind: def.kind, power },
    player: { ...config.player, chargeMs: Math.round(config.player.chargeMs * (def.charge ?? 1)) },
    weapons: config.weapons.map((w) =>
      w.id === def.style ? { ...w, light: tune('light', w), heavy: tune('heavy', w) } : w,
    ),
  };
}

/** 이긴 만큼 손에 익는다(초안을 바꾼다) */
export function practice(draft: GameState, data: GameData, style: string, kind: FightKind): void {
  const id = draft.gear.path[style];
  if (!id) return;
  const top = data.gear.paths.tiers[2];
  draft.gear.skill[id] = Math.min(top, pathSkill(draft, id) + data.gear.paths.gain[kind]);
}
