import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import {
  bodyOf,
  DOUGH,
  BODY_IDS,
  gaitOf,
  HONEY,
  onHurt,
  startMove,
  stepMove,
  stepTrails,
} from './body';
import {
  AT,
  become,
  IDLE,
  ring,
  startEat,
  stepEat,
  type Eat,
  type EatInput,
} from '../minigames/eat/play';
import { blockAt, ISLE, POND } from '../minigames/eat/land';
import { openTown, stepTown, type Who } from '../minigames/eat/town';

const rng = createRng('eat');
/** 졸개 없이 그 자리에서 */
function at(body: Parameters<typeof startEat>[1], x: number, y: number, dir = 0): Eat {
  const s = startEat(rng, body);
  s.h.mobs = [];
  s.back = Array.from({ length: 12 }, () => ({ at: 1e9, kind: 'wrig' as const }));
  Object.assign(s.me, { x, y, dir });
  return s;
}
const run = (s: Eat, ms: number, input: Partial<EatInput> = {}) => {
  for (let t = 0; t < ms; t += 16)
    stepEat(s, { ...IDLE, ...input, dash: t === 0 && !!input.dash }, rng, 16);
};
const stands = (s: Eat) => blockAt(s.me.x, s.me.y, 12, gaitOf(s.me.body)) === null;

describe('몸', () => {
  it('① 가장 많은 것이 되고, 셋이 다르면 처음 넣은 것', () => {
    expect(bodyOf(['ice', 'fire', 'fire'])).toBe('fire');
    expect(bodyOf(['toot', 'fire', 'ice'])).toBe('toot');
    expect(bodyOf([])).toBeNull();
  });
  it('②③ 찰떡은 세 번 튕기고 끝나며, 어느 쪽으로 굴러도 벽 밖으로 안 나간다', () => {
    for (let i = 0; i < 40; i++) {
      const dir = (i / 40) * Math.PI * 2;
      const s = at('dough', 620, 330, dir);
      const m = startMove(s.world, 'dough', dir, 0);
      for (let t = 0; t < 1600 && !m.done; t += 16) {
        stepMove(s.world, m, { mx: 0, my: 0, tap: false }, t, 16);
        expect(blockAt(s.me.x, s.me.y, 12, gaitOf('dough'))).toBeNull();
      }
      expect(m.done).toBe(true);
      expect(m.bounces).toBeLessThanOrEqual(DOUGH.bounces);
    }
  });
  it('④ 뻥튀기가 못 위에서 시간이 다 되면 땅으로 돌아온다', () => {
    const s = at('puff', 690, 415, Math.PI / 2);
    run(s, 2200, { dash: true, y: 0.42 });
    expect(s.me.move).toBeNull();
    expect(stands(s)).toBe(true);
  });
  it('뻥튀기는 못을 건너 섬에 내릴 수 있다', () => {
    const s = at('puff', 690, 415, Math.PI / 2);
    run(s, 640, { dash: true, y: 1 });
    stepEat(s, { ...IDLE, dash: true }, rng, 16);
    expect(Math.hypot(s.me.x - ISLE.x, s.me.y - ISLE.y)).toBeLessThan(ISLE.r);
    expect(s.bells[0]!.rung).toBe(true);
  });
  it('⑤ 구름에 불이 닿으면 한 번만 터진다', () => {
    const s = at('toot', 700, 320);
    startMove(s.world, 'toot', 0, 0);
    const fire = [{ x: 690, y: 320, r: 13 }];
    expect(stepTrails(s.world, fire, 16)).toHaveLength(1);
    expect(stepTrails(s.world, fire, 32)).toHaveLength(0);
  });
  it('모닥불에 대고 뀌면 장작까지 불꽃이 가고, 나는 더 멀리 날아간다', () => {
    const s = at('toot', 828, 262, 0);
    // 장작을 등지고 왼쪽으로 날아간다: 구름은 모닥불과 장작 사이에 남는다
    run(s, 1800, { dash: true, x: 0, y: 1 });
    expect(s.pile).toBeGreaterThan(0);
    expect(s.bells[2]!.rung).toBe(true);
  });
  it('방귀는 골짜기를 넘고, 그냥 걸어서는 못 간다', () => {
    const s = at('toot', 830, 540, 0);
    run(s, 900, { x: 1 });
    expect(s.me.x).toBeLessThan(850);
    run(s, 900, { x: 1, dash: true });
    expect(s.me.x).toBeGreaterThan(900);
    expect(s.bells[4]!.rung).toBe(true);
  });
  it('⑥ 얼음은 못 위를 걷고, 몸이 돌아오면 가까운 땅으로 밀려난다', () => {
    const s = at('ice', 640, 415, Math.PI / 2);
    run(s, 500, { y: 1 });
    expect(s.me.y).toBeGreaterThan(POND.y + 20);
    become(s, null);
    expect(stands(s)).toBe(true);
    const plain = at(null, 640, 415);
    run(plain, 1000, { y: 1 });
    expect(plain.me.y).toBeLessThan(POND.y);
  });
  it('⑦ 꿀에 붙는 것은 셋까지고, 구르면 모두 떨어진다', () => {
    const s = startEat(rng, 'honey');
    for (const m of s.h.mobs.slice(0, 4)) onHurt(s.world, 'honey', m.id);
    expect(s.world.stuck).toHaveLength(HONEY.most);
    startMove(s.world, 'honey', 0, 0);
    expect(s.world.stuck).toHaveLength(0);
  });
  it('꿀은 벼랑을 타고 올라 턱의 종을 울린다', () => {
    const s = at('honey', 830, 190, -Math.PI / 2);
    run(s, 1200, { y: -1 });
    expect(s.bells[3]!.rung).toBe(true);
  });
  it('바위 사이의 종은 튕겨 와야 울린다', () => {
    const s = at('dough', 606, 190);
    run(s, 100);
    expect(s.bells[1]!.rung).toBe(false);
    // 둘레 어디서든 종 쪽으로 아무렇게나 굴려도 세 번에 한 번은 울린다
    let rung = 0;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const o = at('dough', 606 + Math.cos(a) * 110, 190 + Math.sin(a) * 110, a + Math.PI);
      run(o, 1700, { dash: true });
      if (o.bells[1]!.rung) rung++;
    }
    expect(rung).toBeGreaterThanOrEqual(8);
  });
  it('여섯을 다 울리면 모두 춤춘다', () => {
    const s = startEat(rng);
    for (let i = 0; i < 6; i++) ring(s, i);
    expect(s.party).toBeGreaterThan(0);
  });
  it('졸개는 땅 밖으로 나가지 않고, 쓰러지면 5초 뒤에 다시 온다', () => {
    const s = startEat(rng, 'fire');
    s.me.x = 700;
    for (let t = 0; t < 40_000; t += 16)
      stepEat(s, { ...IDLE, attack: t % 304 === 0, dash: t % 1600 === 0 }, rng, 16);
    const alive = s.h.mobs.filter((m) => m.mode !== 'flat').length;
    expect(alive + s.back.length).toBe(12);
    expect(s.h.downed).toBeGreaterThan(6);
  });

  it('마을의 반응 서른이 모두 나오고, 끝나면 내가 땅에 멀쩡히 서 있다', () => {
    const near: Record<Who, [number, number]> = {
      dalle: [196, 340],
      kong: [300, 240],
      hani: [380, 450],
      well: [320, 485],
      inn: [120, 190],
    };
    const seen = new Set<string>();
    for (const body of BODY_IDS)
      for (const [x, y] of Object.values(near)) {
        const s = at(body, x, y, -Math.PI / 2);
        const w = openTown();
        for (let t = 0; t < 7000; t += 16) {
          stepEat(s, { ...IDLE, dash: t === 0 }, rng, 16);
          stepTown(s, w, t === 0, 16);
        }
        for (const k of w.seen) seen.add(k);
        expect(w.pose.hidden, `${body} ${x}`).toBe(false);
        expect(stands(s), `${body} ${x},${y} → ${s.me.x},${s.me.y}`).toBe(true);
      }
    expect(seen.size).toBe(30);
  });
  it('물에 빠지고 문에 들어가는 동안에도 땅 밖으로 나가지 않는다', () => {
    const s = startEat(rng, 'dough');
    const w = openTown();
    s.me.x = 300;
    for (let t = 0; t < 60_000; t += 16) {
      const a = Math.floor(t / 700) * 2.4;
      stepEat(
        s,
        {
          ...IDLE,
          x: Math.cos(a) - 0.3,
          y: Math.sin(a),
          dash: t % 1500 < 16,
          attack: t % 400 < 16,
        },
        rng,
        16,
      );
      stepTown(s, w, t % 1500 < 16, 16);
      expect(s.me.x).toBeGreaterThan(0);
      expect(s.me.y).toBeGreaterThan(0);
      if (!s.me.move && s.t >= s.me.heldUntil) expect(stands(s)).toBe(true);
    }
  });

  it('꿀에 붙어 마을까지 온 졸개는 떨어뜨리고 멀어지면 숲으로 돌아간다', () => {
    const s = startEat(rng, 'honey');
    const m = s.h.mobs[0]!;
    Object.assign(m, { x: 200 - AT.x, y: 500 - AT.y, mode: 'come' });
    Object.assign(s.me, { x: 200, y: 380 });
    stepEat(s, IDLE, rng, 16);
    expect(m.mode).not.toBe('flat');
    s.me.x = 420;
    for (let t = 0; t < 7000; t += 16) stepEat(s, IDLE, rng, 16);
    const live = s.h.mobs.filter((o) => o.mode !== 'flat');
    expect(live).toHaveLength(12);
    expect(live.every((o) => o.x + AT.x > 440)).toBe(true);
  });
});
