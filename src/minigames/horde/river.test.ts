/** 언 강: 어떤 무기와 펫을 들고 가도 세 방이 멈추지 않고 끝난다 */
import { describe, expect, it } from 'vitest';
import { createRng } from '../../core/rng';
import type { HordeMate } from '../../core/abyssHorde';
import { NO_TALENTS } from '../../core/duel';
import { ARMS } from './arms';
import { PET_OF } from './deep';
import { gap } from './horde';
import { dry } from './ice';
import { IDLE } from './me';
import { isClear, stepHorde } from './play';
import { equip, startRiver } from './river';
import { startCave } from './cave';
import { startSmelt } from './smelt';

const DT = 1000 / 60;
const mate = (id: string): HordeMate =>
  ({ no: 1, hp: 1, k: 1, cool: 4000, def: { id, form: 0 } }) as unknown as HordeMate;
/** 가까운 놈에게 걸어가 가볍게 치다가 1.6초마다 꾹 눌러 엎는다. 아무것도 안 피한다 */
function play(room: 0 | 1 | 2, style: string, pets: readonly string[], might = 1) {
  const rng = createRng(`${room}${style}${pets.join()}`);
  const kit = { might, hurt: 1, style, talents: NO_TALENTS, grown: false, mates: pets.map(mate) };
  let falls = 0;
  let h = startRiver(room, rng, 36, falls, kit);
  let t = 0;
  let wet = 0;
  let wild = false;
  for (; t < 240_000 && !isClear(h) && h.over !== 'won'; t += DT) {
    if (h.over === 'lost') h = startRiver(room, rng, 36, ++falls, kit);
    const foe = h.mobs
      .filter((m) => m.mode !== 'flat' && m.mode !== 'fly' && dry(h.floe!, m))
      .sort((a, b) => gap(a, h.me) - gap(b, h.me))[0];
    const d = foe ? gap(foe, h.me) : 0;
    const go = foe && d > 40;
    const beat = t % 1600;
    // 옆 판에 있으면 구른다
    const dash = room === 1 && d > 130 && t % 2000 < DT;
    stepHorde(
      h,
      {
        ...IDLE,
        x: go ? (foe.x - h.me.x) / d : 0,
        y: go ? (foe.y - h.me.y) / d : 0,
        attack: beat < DT || (beat > 1100 && beat < 1100 + DT),
        held: beat < 850,
        dash,
      },
      rng,
      DT,
    );
    h.events.length = 0;
    wild ||= ![h.me.x, h.me.y, ...h.mobs.flatMap((m) => [m.x, m.y])].every(Number.isFinite);
    // 펫의 재주가 나를 물 위에 세워 두지 않는다
    const lost = !h.floe!.sunk && !h.me.dash && !h.floe!.shove && !h.floe!.reel;
    wet = lost && !dry(h.floe!, h.me) ? wet + DT : 0;
    if (wet > 500) break;
  }
  return { done: isClear(h) || h.over === 'won', wet: wet > 500, wild, falls, sec: t / 1000 };
}
const good = { done: true, wet: false, wild: false };

describe.each([0, 1, 2] as const)('방 %i', (room) => {
  it.each(Object.keys(ARMS))('%s 하나만 들고 혼자서도 끝난다', (style) => {
    const r = play(room, style, []);
    expect(r).toMatchObject(good);
  });
  it.each(Object.keys(PET_OF))('%s와 함께', (id) => {
    expect(play(room, 'sword', [id], 1.4)).toMatchObject(good);
  });
});

/** 동굴과 큰 빙어: 내 무기와 펫을 들고 가도 멈추지 않고 끝난다. 보스가 박히거나 퍼덕일 때만 꾹 친다 */
function deeper(site: 'cave' | 'smelt', room: 0 | 1 | 2, style: string, pets: readonly string[]) {
  const rng = createRng(`${site}${room}${style}${pets.join()}`);
  const kit = {
    might: 1.4,
    hurt: 1,
    style,
    talents: NO_TALENTS,
    grown: false,
    mates: pets.map(mate),
  };
  let falls = 0;
  const begin = () =>
    equip(
      site === 'cave' ? startCave(room, rng, 36, falls) : startSmelt(room ? 2 : 1, rng, 36, falls),
      kit,
    );
  let h = begin();
  let t = 0;
  let wild = false;
  for (; t < 240_000 && !isClear(h) && h.over !== 'won'; t += DT) {
    if (h.over === 'lost') {
      falls++;
      h = begin();
    }
    const chief = h.mobs.find((m) => m.kind === 'boss');
    const does = h.floe!.cave?.bat?.does ?? h.floe!.smelt?.does;
    const open = chief && ['stuck', 'dizzy', 'flop', 'full'].includes(does ?? '');
    const foe = open
      ? chief
      : h.mobs
          .filter((m) => m.kind !== 'boss' && !['flat', 'fly', 'down'].includes(m.mode))
          .sort((a, b) => gap(a, h.me) - gap(b, h.me))[0];
    const d = foe ? gap(foe, h.me) : 0;
    const go = foe && d > (open ? 70 : 44);
    const beat = t % 1600;
    stepHorde(
      h,
      {
        ...IDLE,
        x: go ? (foe.x - h.me.x) / d : 0,
        y: go ? (foe.y - h.me.y) / d : 0,
        attack: beat < DT || (beat > 1100 && beat < 1100 + DT),
        held: beat < 850,
      },
      rng,
      DT,
    );
    h.events.length = 0;
    wild ||= ![h.me.x, h.me.y, ...h.mobs.flatMap((m) => [m.x, m.y])].every(Number.isFinite);
  }
  return { done: isClear(h) || h.over === 'won', wild };
}
describe.each([
  ['cave', 0],
  ['cave', 1],
  ['cave', 2],
  ['smelt', 0],
] as const)('%s 방 %i', (site, room) => {
  it.each(Object.keys(ARMS))('%s 하나만 들고 혼자서도 끝난다', (style) => {
    expect(deeper(site, room, style, [])).toEqual({ done: true, wild: false });
  });
  it.each(Object.keys(PET_OF))('%s와 함께', (id) => {
    expect(deeper(site, room, 'sword', [id])).toEqual({ done: true, wild: false });
  });
});
