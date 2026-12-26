/** 내보낸 펫들이 무엇을 부리든 싸움 장면이 멈추지 않는다(M9-80b). 규칙만 보는 시험으로는 그림의 고장이 안 잡힌다 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../../data';
import { combatOf } from '../../data/foes';
import { xpForLevel } from '../../core/growth';
import { mateData, squadFor } from '../../core/mates';
import { addPet } from '../../core/pets';
import { createInitialState } from '../../core/state';
import type { InputFrame, PadKey } from '../engine/types';
import { createDuelScene } from './index';

const data = getGameData();
const STEP = 1000 / 60;

function fight(kinds: readonly string[], level: number) {
  const s = createInitialState(data, { seed: 'mate-scene', now: 0 });
  s.pets.owned = [];
  s.pets.with = [];
  for (const kind of kinds) {
    const own = addPet(s, data, kind, { exp: xpForLevel(data, level) });
    own.cap = 99;
    if (!data.petById[kind]!.soar) s.pets.with.push(own.no);
  }
  const { mates, boon } = squadFor(s, data, { light: 6, maxHp: 100 })!;
  const nod = mates.map((_, i) => i);
  const scene = createDuelScene(
    {
      config: combatOf(data.combat),
      seed: 'mate-scene',
      enemyId: 'foe.water_dragon',
      weaponId: 'style.sword',
      gearId: '',
      foe: { hp: 1000, damage: 0.01 },
      kit: {
        hp: 1e6,
        maxHp: 1e6,
        attackMul: 1,
        foods: [],
        bombs: 0,
        pack: { mates, nod, boon, sweep: true, boss: true },
      },
    },
    { finish: () => {}, labels: {}, report: () => ({ ok: true }) },
    { autoStart: true },
  );
  const seen = new Set<string>();
  let key: PadKey | null = null;
  for (let t = STEP, n = 0; t < 60_000; t += STEP, n++) {
    // 곁에 있으면 숫자로 내보내고, 기운이 찼으면 G로 터뜨린다
    if (n % 30 === 0) {
      const { mates: now } = scene.state.pack!;
      const i = now.findIndex((m) => m.mode === 'home');
      const full = now.some((m) => m.mode !== 'down' && m.zeal >= 1);
      key = full ? 'big' : i < 0 ? null : (`m${i + 1}` as PadKey);
    }
    const keys = new Set<PadKey>(key && n % 30 < 5 ? [key] : []);
    const pad = { pointers: [], pressed: [], keys, keyPressed: key && n % 30 === 0 ? [key] : [] };
    const frame = { events: [], isDown: false, heldMs: 0, x: 180, y: 320, pad };
    scene.update(STEP, { ...frame, dragDx: 0, moveDx: 0, axis: 0 } as InputFrame, t);
    for (const e of scene.state.events) seen.add(e.type);
  }
  return seen;
}

describe('펫 싸움의 장면', () => {
  it.each(Object.keys(mateData.fighters))('%s: 다 자란 힘을 다 부려도 멈추지 않는다', (kind) => {
    expect(fight([kind], 1000).has('mateBite')).toBe(true);
  });

  it('최종진화한 둘이 숨결을 맞춰 쏜다', () => {
    const seen = fight(['pet.moon_rabbit', 'pet.baby_dragon'], 1000);
    for (const e of ['holdEnd', 'breathEnd', 'after']) expect(seen.has(e), e).toBe(true);
  });
});
