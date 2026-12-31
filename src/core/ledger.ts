/**
 * 전설 장부 (LOOP §9, M8-06e): 엔딩 뒤의 긴 목표. 다 채우면 마을에 비석이 서고 집에 황금 장부가 놓인다.
 * 따로 저장하지 않고 지금까지의 기록에서 센다.
 */
import type { GameData } from '../data';
import { lordBeaten } from './abyss';
import { isFound } from './collection';
import { combos } from './combos';
import { fameTier } from './fame';
import { isAwake, toolName } from './gear';
import { huntDoors } from './hunts';
import { cluesOf, legendGrade } from './legends';
import { lastLevel } from './petUp';
import { metAttr, petLevel, soarOf } from './pets';
import { secretOpen } from './secrets';
import type { GameState } from './state';
import { isBuilt } from './works';

/** 남은 것 하나: 이름을 모르면 null(아직 소문도 못 들은 전설) */
export type LedgerLeft = string | null;
export interface LedgerRow {
  id: LedgerId;
  emoji: string;
  found: number;
  total: number;
  left: LedgerLeft[];
}
export type LedgerId =
  | 'legend'
  | 'mythic'
  | 'awake'
  | 'final'
  | 'deep'
  | 'sky'
  | 'door'
  | 'secret'
  | 'pet'
  | 'dragon'
  | 'fame'
  | 'combo';

type Cell = { done: boolean; left: LedgerLeft };
type Row = { emoji: string; cells(state: GameState, data: GameData): Cell[] };

const finds = (grade: string) => (state: GameState, data: GameData) =>
  data.legends.legends
    .filter((l) => legendGrade(data, l) === grade)
    .map((l) => ({
      done: isFound(state, l.item),
      left: cluesOf(state, l.id).length > 0 ? data.itemById[l.item]!.name : null,
    }));
const beaten = (state: GameState, door: string) => (state.fields.doors[door] ?? 0) > 0;

/** 조합은 셈이 무거워 맨 뒤에 둔다. 앞에서 하나라도 비면 세지 않는다 */
const ROWS: Record<LedgerId, Row> = {
  dragon: {
    emoji: '🐲',
    cells: (state, data) => {
      const def = data.pets.pets.find((p) => p.soar)!;
      const dragon = soarOf(state, data);
      const last = lastLevel(data, { def });
      const level = dragon ? petLevel(data, dragon) : 0;
      return [{ done: level >= last, left: `${def.name} ${level}/${last}` }];
    },
  },
  legend: { emoji: '🌟', cells: finds('legend') },
  mythic: { emoji: '🌠', cells: finds('mythic') },
  awake: {
    emoji: '⚔️',
    cells: (state, data) =>
      data.tools.flatMap((tool) =>
        tool.awake ? [{ done: isAwake(state, tool.id), left: toolName(state, tool) }] : [],
      ),
  },
  final: {
    emoji: '👑',
    cells: (state, data) =>
      huntDoors(data).flatMap(({ door }) =>
        door.guard!.hunt!.change
          ? [{ done: beaten(state, door.id), left: data.enemyById[door.guard!.foe]!.name }]
          : [],
      ),
  },
  // 끝없는 굴 바닥의 초최종 보스(M8-11a)
  deep: {
    emoji: '🌞',
    cells: (state, data) => [
      { done: lordBeaten(state), left: data.enemyById[data.abyss.lord.foe]!.name },
    ],
  },
  // 하늘 나루의 다섯 단계(M8-11b)
  sky: {
    emoji: '🌈',
    cells: (state, data) =>
      data.works.projects.flatMap((p) =>
        p.sky ? [{ done: isBuilt(state, data, p.id), left: p.name }] : [],
      ),
  },
  door: {
    emoji: '⛩️',
    cells: (state, data) =>
      data.fields.fields.flatMap((f) =>
        f.doors.map((d) => ({
          done: beaten(state, d.id),
          left: `${f.name} ${data.enemyById[d.guard?.foe ?? data.trailById[f.site]!.boss.foe]!.name}`,
        })),
      ),
  },
  secret: {
    emoji: '🗝️',
    cells: (state, data) =>
      data.fields.fields.flatMap((f) =>
        f.secrets.map((x) => ({ done: secretOpen(state, x), left: f.name })),
      ),
  },
  // 전설부터는 속성을 여럿 지녀 한 칸이다. 구해 온 펫은 하나뿐이라 역시 한 칸
  pet: {
    emoji: '🐾',
    cells: (state, data) =>
      data.pets.pets.flatMap((p) =>
        p.from?.egg || p.rescue
          ? [{ done: metAttr(state, p.id), left: p.name }]
          : data.pets.attrs.map((a) => ({
              done: metAttr(state, p.id, a.id),
              left: `${a.emoji} ${p.name}`,
            })),
      ),
  },
  fame: {
    emoji: '🎖️',
    cells: (state, data) =>
      data.fame.fields.map((f) => ({
        done: fameTier(state, data, f.id) >= data.fame.tiers.length,
        left: f.name,
      })),
  },
  combo: {
    emoji: '📖',
    cells: (state, data) => combos(state, data).map((c) => ({ done: c.known, left: null })),
  },
};

export const ledger = (state: GameState, data: GameData): LedgerRow[] =>
  (Object.keys(ROWS) as LedgerId[]).map((id) => {
    const cells = ROWS[id].cells(state, data);
    const left = cells.filter((c) => !c.done).map((c) => c.left);
    const { emoji } = ROWS[id];
    return { id, emoji, found: cells.length - left.length, total: cells.length, left };
  });

export const ledgerFull = (state: GameState, data: GameData): boolean =>
  Object.values(ROWS).every((r) => r.cells(state, data).every((c) => c.done));

/** 장부를 펼칠 수 있는 때: 첫 전설을 손에 넣거나 최종 보스를 하나 이긴 뒤 */
export const ledgerOpen = (state: GameState, data: GameData): boolean =>
  [ROWS.legend, ROWS.mythic, ROWS.final].some((r) => r.cells(state, data).some((c) => c.done));
