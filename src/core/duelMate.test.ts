/** 펫 내보내기의 규칙(M9-70). 번호는 docs/design/jobs/pack.md §8의 시험 */
import { describe, expect, it } from 'vitest';
import { getGameData } from '../data';
import { combatOf } from '../data/foes';
import {
  ARENA,
  duelEnemy,
  IDLE_INPUT,
  startDuel,
  stepDuel,
  type DuelEvent,
  type DuelInput,
  type DuelPlan,
  type DuelState,
} from './duel';
import {
  isBehind,
  lookedAt,
  MAX_MATES,
  PACK_MATES,
  SWEEP_ID,
  type MateDef,
  type OpenKind,
} from './duelMate';
import { PUP_FORMS } from './pups';

const config = combatOf(getGameData().combat);
const STEP = 1000 / 60;
const DOG = PACK_MATES['pet.puppy'];
const GOAT = PACK_MATES['pet.goat'];
const PIG = PACK_MATES['pet.charcoal_pig'];

function planOf(
  enemyId = 'foe.raccoon',
  mates: MateDef[] = [DOG, GOAT, PIG],
  sweep = false,
): DuelPlan {
  return {
    config,
    seed: 't',
    enemyId,
    weaponId: 'style.sword',
    gearId: '',
    foe: { hp: 10, damage: 1 },
    kit: {
      hp: 1000,
      maxHp: 1000,
      attackMul: 1,
      bombs: 0,
      foods: [],
      pack: { mates: mates.map((def) => ({ def, hp: def.maxHp, down: false })), sweep },
    },
  };
}
const step = (p: DuelPlan, s: DuelState, input: Partial<DuelInput> = {}) => {
  stepDuel(p, s, STEP, { ...IDLE_INPUT, ...input });
  return s.events;
};
const run = (p: DuelPlan, s: DuelState, ms: number, input: Partial<DuelInput> = {}) => {
  const all: DuelEvent[] = [];
  for (let t = 0; t < ms; t += STEP) all.push(...step(p, s, input));
  return all;
};
const until = (p: DuelPlan, s: DuelState, ok: () => boolean, most = 20_000) => {
  const all: DuelEvent[] = [];
  for (let t = 0; t < most; t += STEP) {
    all.push(...step(p, s));
    if (ok()) return all;
  }
  throw new Error('끝내 일어나지 않았다');
};
const out = (i: number) => ({ mates: [{ i, out: true }] });
const back = (i: number) => ({ mates: [{ i, out: false }] });
/** 적을 한가운데 숨 고르는 채로 세우고 나는 바로 아래에 선다 */
function calm(p: DuelPlan, gap = 60): DuelState {
  const s = startDuel(p);
  s.foe.x = 180;
  s.foe.y = 260;
  s.me.x = 180;
  s.me.y = 260 + gap;
  s.foe.until = 1e9;
  return s;
}
/** 재주는 아직 덜 찼다 */
const tired = (s: DuelState) => s.pack!.mates.forEach((m) => (m.trickLeft = 1e9));
/** 적이 그 동작을 준비하는 중 */
function windup(_p: DuelPlan, s: DuelState, move: string, ms = 600) {
  s.foe.queue = [move];
  s.foe.phase = 'windup';
  s.foe.from = s.t;
  s.foe.until = s.t + ms;
  s.pack!.target = lookedAt(s.pack!);
}
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const toward = (s: DuelState, at: { x: number; y: number }) =>
  Math.atan2(at.y - s.foe.y, at.x - s.foe.x);
const types = (list: DuelEvent[]) => list.map((e) => e.type);

describe('내보내기와 눈길', () => {
  it('① ② 나중에 나온 놈을 보고, 빼면 앞 놈, 다 빼면 나를 본다', () => {
    const p = planOf();
    const s = calm(p);
    tired(s);
    step(p, s, out(0));
    run(p, s, 700);
    const [dog, goat] = s.pack!.mates;
    expect(dog!.mode).toBe('stand');
    expect(angle(s.foe.dir, toward(s, dog!))).toBeLessThan(0.01);
    expect(angle(s.pack!.face, s.foe.dir)).toBeLessThan(0.1);
    expect(isBehind(s)).toBe(true);
    step(p, s, out(1));
    run(p, s, 700);
    expect(angle(s.foe.dir, toward(s, goat!))).toBeLessThan(0.01);
    step(p, s, back(1));
    run(p, s, 100);
    expect(angle(s.foe.dir, toward(s, dog!))).toBeLessThan(0.01);
    step(p, s, back(0));
    run(p, s, 900);
    expect(angle(s.foe.dir, toward(s, s.me))).toBeLessThan(0.05);
  });

  it('③ ④ 준비 중에는 노리는 것이 그대로고, 새 펫이 끼어들 때만 바뀐다', () => {
    const p = planOf();
    const s = calm(p);
    tired(s);
    step(p, s, out(0));
    run(p, s, 700);
    windup(p, s, 'move.scratch', 2000);
    run(p, s, 300);
    expect(s.pack!.target).toBe(0);
    step(p, s, out(1));
    run(p, s, 200);
    expect(s.pack!.target).toBe(0);
    run(p, s, 300);
    expect(s.pack!.target).toBe(1);
    expect(s.foe.phase).toBe('windup');
  });

  it('⑤ 멀리서도 0.4초 안에 닿는다', () => {
    const p = planOf();
    const s = calm(p, 200);
    step(p, s, out(2));
    until(p, s, () => s.pack!.mates[2]!.mode === 'stand');
    expect(s.t).toBeLessThan(400 + STEP * 2);
  });

  it('⑥ 다 빼면 적이 0.8초 동안 두리번거린다', () => {
    const p = planOf();
    const s = calm(p, 150);
    tired(s);
    step(p, s, out(0));
    run(p, s, 700);
    step(p, s, back(0));
    const { x, y } = s.foe;
    run(p, s, 760);
    expect([s.foe.x, s.foe.y]).toEqual([x, y]);
    run(p, s, 500);
    expect(Math.hypot(s.foe.x - x, s.foe.y - y)).toBeGreaterThan(5);
  });

  it('⑦ 팀이 없으면 아무것도 없다', () => {
    const p = planOf();
    delete p.kit!.pack;
    expect(startDuel(p).pack).toBeNull();
  });
});

describe('등', () => {
  const blow = (behind: boolean, open: boolean) => {
    const p = planOf();
    const s = calm(p, 45);
    s.pack!.face = s.foe.dir = behind ? -Math.PI / 2 : Math.PI / 2;
    s.foe.phase = open ? 'stunned' : 'recover';
    s.foe.queue = ['move.scratch'];
    const all = run(p, s, 200, { attackPressed: true });
    return all.find((e) => e.type === 'hit') as Extract<DuelEvent, { type: 'hit' }>;
  };
  it('⑧ 등은 1.5배, 등이면서 빈틈이면 2배', () => {
    expect(blow(false, false).amount).toBe(6);
    expect(blow(true, false)).toMatchObject({ amount: 9, back: true });
    expect(blow(false, true).amount).toBe(10);
    expect(blow(true, true).amount).toBe(12);
  });

  it('⑨ 펫을 노린 할퀴기는 등 뒤에 닿지 않고 앞에는 닿는다', () => {
    for (const side of [1, -1]) {
      const p = planOf();
      const s = calm(p, 40);
      tired(s);
      step(p, s, out(0));
      run(p, s, 700);
      windup(p, s, 'move.scratch', 300);
      s.me.y = s.foe.y + 40 * side;
      const { hp } = s.me;
      run(p, s, 400);
      expect(s.me.hp < hp).toBe(side < 0);
      expect(s.pack!.mates[0]!.hp).toBeLessThan(DOG.maxHp);
    }
  });
});

describe('재주와 틈', () => {
  it('⑩ 닿는 순간 틈이 열린다. 적이 움직이는 중이면 끝나자마자', () => {
    const p = planOf();
    const s = calm(p);
    step(p, s, out(0));
    const all = until(p, s, () => s.pack!.mates[0]!.mode === 'stand');
    expect(types(all)).toContain('opening');
    expect(s.pack!.opening).toMatchObject({ kind: 'turn', links: 0 });
    expect(s.foe.phase).toBe('stunned');
    run(p, s, 200);
    expect(isBehind(s)).toBe(true);

    const q = calm(p);
    q.foe.queue = ['move.leap'];
    q.foe.phase = 'act';
    q.foe.from = 0;
    q.foe.until = 1e9;
    q.foe.sx = q.foe.tx = 180;
    q.foe.sy = q.foe.ty = 260;
    q.t = 0;
    q.foe.from = 300;
    step(p, q, out(0));
    until(p, q, () => q.pack!.mates[0]!.mode === 'stand');
    expect(q.pack!.opening).toBeNull();
    until(p, q, () => q.foe.phase !== 'act');
    run(p, q, 40);
    expect(q.pack!.opening?.kind).toBe('turn');
  });

  it('⑪ 다른 틈이면 겹이 늘고, 같은 틈이면 그대로', () => {
    const p = planOf('foe.raccoon', [DOG, GOAT, DOG]);
    const s = calm(p);
    step(p, s, out(0));
    run(p, s, 500);
    step(p, s, out(1));
    run(p, s, 500);
    expect(s.pack!.opening).toMatchObject({ kind: 'slip', links: 1 });
    step(p, s, out(2));
    run(p, s, 500);
    expect(s.pack!.opening).toMatchObject({ kind: 'turn', links: 2 });
    const again = planOf('foe.raccoon', [DOG, DOG]);
    const q = calm(again);
    step(again, q, out(0));
    run(again, q, 500);
    step(again, q, out(1));
    run(again, q, 500);
    expect(q.pack!.opening).toMatchObject({ kind: 'turn', links: 0 });
  });

  it('⑫ 합은 틈 하나에 한 번. 세게는 바로, 가볍게는 셋째에', () => {
    const p = planOf();
    const s = calm(p, 45);
    step(p, s, out(0));
    run(p, s, 500);
    let all: DuelEvent[] = [];
    for (let i = 0; i < 2; i++) all.push(...run(p, s, 330, { attackPressed: i >= 0 }));
    // 누르고 있는 채로 세 대를 넘긴다
    all.push(...run(p, s, 900, { attackPressed: true }));
    expect(types(all).filter((x) => x === 'team')).toHaveLength(1);
    const hits = all.filter((e) => e.type === 'hit');
    expect(hits.slice(0, 4).map((e) => e.amount)).toEqual([12, 12, 24, 12]);

    const q = calm(p, 45);
    step(p, q, out(0));
    run(p, q, 500);
    step(p, q, { attackPressed: true, attackHeld: true });
    all = run(p, q, 1000, { attackHeld: true });
    all.push(...run(p, q, 300));
    expect(types(all)).toContain('team');
    expect(q.pack!.tally.team).toBe(1);
  });

  it('⑬ ⑭ 때리면 눈치채고 나를 친다. 새로 들이대면 눈치가 빠진다', () => {
    const p = planOf('foe.rooster', [DOG, GOAT]);
    const s = calm(p, 45);
    tired(s);
    step(p, s, out(0));
    run(p, s, 700);
    s.pack!.notice = 0.95;
    s.pack!.hitAt = s.t;
    const all = run(p, s, 200, { attackPressed: true });
    expect(all).toContainEqual({ type: 'notice', level: 'turn' });
    expect(s.pack!.onMe).toBe(true);
    s.foe.queue = ['move.flutter_last'];
    s.foe.until = s.t;
    step(p, s);
    expect(s.pack!.target).toBe(-1);
    expect(s.foe.until - s.foe.from).toBe(550);
    until(p, s, () => s.foe.phase === 'act');
    expect(s.pack!).toMatchObject({ onMe: false, notice: 0 });

    const q = calm(p, 45);
    tired(q);
    step(p, q, out(0));
    run(p, q, 700);
    q.pack!.notice = 0.9;
    q.pack!.hitAt = q.t + 5000;
    step(p, q, out(1));
    run(p, q, 500);
    expect(q.pack!.notice).toBeCloseTo(0.4);
  });

  it('⑮ 염소에게 받혀 벽에 박히면 틈이 1초 늘고 합이 2.6배', () => {
    const p = planOf('foe.raccoon', [GOAT]);
    const s = calm(p, 45);
    step(p, s, out(0));
    let all = run(p, s, 900);
    expect(types(all)).not.toContain('bump');
    const q = calm(p, 45);
    q.foe.y = ARENA.bottom - duelEnemy(p).radius - 60;
    q.me.y = q.foe.y + 45;
    step(p, q, out(0));
    all = until(p, q, () => q.pack!.opening !== null);
    const was = q.pack!.opening!.until;
    all = run(p, q, 700);
    expect(types(all)).toContain('bump');
    expect(q.pack!.opening).toMatchObject({ wall: true, until: was + 1000 });
    q.me.x = q.foe.x;
    q.me.y = q.foe.y - 40;
    q.pack!.face = Math.PI / 2;
    step(p, q, { attackPressed: true, attackHeld: true });
    all = run(p, q, 1000, { attackHeld: true });
    all.push(...run(p, q, 200));
    const hit = all.find((e) => e.type === 'hit' && e.heavy);
    expect(hit).toMatchObject({ amount: Math.round(17 * 2 * 2.6) });
  });

  it('⑯ 스스로 쓰는 재주는 틈이 없고 적이 동작 둘을 끝낸 뒤에만', () => {
    const p = planOf();
    const s = calm(p, 180);
    step(p, s, out(0));
    run(p, s, 3200);
    expect(s.pack!.opening).toBeNull();
    s.pack!.mates[0]!.trickLeft = 0;
    const kinds: OpenKind[] = [];
    const note = (all: DuelEvent[]) =>
      all.forEach((e) => e.type === 'opening' && kinds.push(e.kind));
    note(run(p, s, 2000));
    expect(kinds).toEqual([]);
    s.pack!.sinceOpen = 2;
    s.foe.phase = 'gap';
    s.foe.until = 1e9;
    note(run(p, s, 300));
    expect(s.pack!.mates[0]!.glowUntil).not.toBeNull();
    note(run(p, s, 400));
    expect(kinds).toEqual(['turn']);
  });
});

describe('맞기와 빼기와 휩쓸기', () => {
  const struck = (move: string, i: number) => {
    const p = planOf('foe.raccoon', [DOG, GOAT, PIG]);
    const s = calm(p, 150);
    tired(s);
    step(p, s, out(i));
    run(p, s, 700);
    windup(p, s, move, 200);
    return s.pack!.mates[i]!.def.maxHp - (run(p, s, 800), s.pack!.mates[i]!.hp);
  };
  it('⑰ 준비가 눈썰미보다 길면 스치고 짧으면 제대로 맞는다', () => {
    // 할퀴기 700ms·10, 도토리 650ms·8
    expect(struck('move.scratch', 0)).toBe(Math.round(10 * 0.35));
    expect(struck('move.scratch', 1)).toBe(Math.round(10 * 0.85));
    expect(struck('move.acorns', 2)).toBe(Math.round(8 * 0.6));
  });

  it('⑱ 준비 중에 빼면 헛손질하고 비틀거린다. 아닐 때 빼면 그냥 온다', () => {
    const p = planOf();
    const s = calm(p, 150);
    tired(s);
    step(p, s, out(0));
    run(p, s, 700);
    const plain = step(p, s, back(0));
    expect(plain).toContainEqual({ type: 'mateBack', i: 0, clean: false });
    run(p, s, 2600);
    step(p, s, out(0));
    run(p, s, 700);
    windup(p, s, 'move.scratch', 300);
    const clean = step(p, s, back(0));
    expect(clean).toContainEqual({ type: 'mateBack', i: 0, clean: true });
    const all = until(p, s, () => s.foe.phase === 'stunned');
    expect(types(all)).toContain('whiff');
    expect(s.foe.until - s.foe.from).toBe(900);
    expect(s.pack!.mates[0]!.hp).toBe(DOG.maxHp);
  });

  it('⑲ 돌진을 준비할 때 빼면 벽을 받는다', () => {
    const p = planOf('foe.boar');
    const s = calm(p, 100);
    tired(s);
    step(p, s, out(0));
    run(p, s, 700);
    windup(p, s, 'move.charge', 300);
    step(p, s, back(0));
    const all = until(p, s, () => s.foe.phase === 'stunned');
    expect(types(all)).toEqual(expect.arrayContaining(['wall', 'whiff']));
    expect(s.pack!.mates[0]!.hp).toBe(DOG.maxHp);
  });

  const swept = (sweep: boolean, who: number[]) => {
    const p = planOf('foe.boar', [DOG, GOAT, PIG], sweep);
    const s = calm(p, 190);
    tired(s);
    step(p, s, { mates: who.map((i) => ({ i, out: true })) });
    run(p, s, 700);
    s.pack!.sinceSweep = 3;
    s.foe.queue = ['move.snort'];
    s.foe.phase = 'recover';
    s.foe.until = s.t;
    step(p, s);
    return { p, s };
  };
  it('⑳ 휩쓸기 한 번에 약한 둘은 빨강까지, 전설은 조금만 닳는다', () => {
    const { p, s } = swept(true, [0, 1, 2]);
    expect(s.foe.queue[0]).toBe(SWEEP_ID);
    s.pack!.mates.forEach((m) => (m.biteAt = 1e9));
    until(p, s, () => s.foe.phase === 'recover');
    expect(s.pack!.mates.map((m) => m.hp)).toEqual([6, 12, 160]);
  });

  it('⑳ 끊긴 동작도 세고, 하나만 나가 있으면 휩쓸지 않으며, 남은 놈만 맞는다', () => {
    expect(swept(true, [0]).s.foe.queue[0]).not.toBe(SWEEP_ID);
    const { p, s } = swept(true, [0, 2]);
    step(p, s, back(0));
    until(p, s, () => s.foe.phase === 'recover');
    expect(s.pack!.mates.map((m) => m.hp)).toEqual([46, 46, 160]);
  });

  it('㉑ 휩쓸 때 다 빼면 제풀에 넘어진다', () => {
    const { p, s } = swept(true, [0, 2]);
    step(p, s, { mates: [back(0).mates[0]!, back(2).mates[0]!] });
    const all = until(p, s, () => s.pack!.opening !== null);
    expect(types(all)).toContain('topple');
    expect(s.pack!.opening!.kind).toBe('fall');
    expect(s.foe.phase).toBe('stunned');
  });

  it('㉒ 쓰러진 펫은 못 나간다', () => {
    const p = planOf();
    const s = calm(p, 150);
    tired(s);
    s.pack!.mates[0]!.hp = 1;
    step(p, s, out(0));
    run(p, s, 700);
    windup(p, s, 'move.scratch', 100);
    const all = run(p, s, 200);
    expect(types(all)).toContain('mateDown');
    run(p, s, 5000);
    step(p, s, out(0));
    run(p, s, 500);
    expect(s.pack!.mates[0]!.mode).toBe('down');
    expect(s.pack!.tally.down).toBe(1);
  });

  it('㉔ 조련 고렙이면 쓰러질 한 대에 체력 1로 살아 물러나고, 쉬면 다시 나간다', () => {
    const p = planOf();
    p.kit!.pack = { ...p.kit!.pack!, retreat: true };
    const s = calm(p, 150);
    tired(s);
    s.pack!.mates[0]!.hp = 1;
    step(p, s, out(0));
    run(p, s, 700);
    windup(p, s, 'move.scratch', 100);
    const all = run(p, s, 200);
    const m = s.pack!.mates[0]!;
    expect(types(all)).toContain('mateFlee');
    expect(types(all)).not.toContain('mateDown');
    expect(m.hp).toBeGreaterThan(0);
    expect(s.pack!.tally).toMatchObject({ down: 0, fled: 1 });
    run(p, s, 4000);
    step(p, s, out(0));
    expect(m.mode).toBe('home');
    run(p, s, 4500);
    expect(m.hp).toBe(DOG.maxHp / 2);
    step(p, s, out(0));
    expect(m.mode).toBe('rush');
  });

  it('㉓ 휩쓸지 않는 적은 셋이 나가 있어도 안 휩쓴다', () => {
    expect(swept(false, [0, 1, 2]).s.foe.queue[0]).not.toBe(SWEEP_ID);
  });
});

describe('자란 강아지의 싸움법(M9-71)', () => {
  const { friend, guard, sled } = PUP_FORMS;
  /** 적이 펫을 물려고 하는 순간을 만든다 */
  const bitten = (ms: number) => {
    const p = planOf('foe.raccoon', [friend]);
    const s = calm(p);
    tired(s);
    run(p, s, 600, out(0));
    const hp = s.foe.hp;
    windup(p, s, duelEnemy(p).moves.find((m) => m.kind !== 'rest')!.id, 50);
    s.pack!.due = { at: s.t, damage: 5, windup: ms };
    s.pack!.mates[0]!.biteAt = 1e9;
    return { list: step(p, s), lost: hp - s.foe.hp };
  };

  it('① 스치면 한 입의 세 배로 되문다', () => {
    const { list, lost } = bitten(friend.keen + 1);
    expect(types(list)).toContain('mateSnap');
    expect(lost).toBe(friend.bite * 3);
  });
  it('② 제대로 맞으면 되물지 못한다', () => {
    const { list, lost } = bitten(friend.keen - 1);
    expect(types(list)).toContain('mateHurt');
    expect(types(list)).not.toContain('mateSnap');
    expect(lost).toBe(0);
  });

  const charging = () => {
    const p = planOf('foe.boar', [guard]);
    const s = calm(p, 120);
    s.foe.queue = ['move.charge'];
    s.foe.until = s.t;
    return { p, s };
  };
  it('③ 나를 노리면 24px 앞에 서고, 내 체력은 안 깎인다', () => {
    const { p, s } = charging();
    until(p, s, () => s.foe.phase === 'windup');
    run(p, s, 300);
    const m = s.pack!.mates[0]!;
    expect(Math.hypot(m.x - s.me.x, m.y - s.me.y)).toBeCloseTo(24, 0);
    expect(m.y).toBeLessThan(s.me.y);
    const list = until(p, s, () => m.hp < guard.maxHp);
    expect(types(list)).toContain('guarded');
    expect(s.me.hp).toBe(1000);
    // 닿아 있어도 한 번만
    const { hp } = m;
    run(p, s, 200);
    expect(m.hp).toBe(hp);
    expect(s.me.hp).toBe(1000);
  });
  it('③-2 구르는 동안에는 문지기개도 안 맞는다', () => {
    const { p, s } = charging();
    until(p, s, () => s.foe.phase === 'act');
    s.me.safeUntil = s.t + 1500;
    run(p, s, 700);
    expect(s.pack!.mates[0]!.hp).toBe(guard.maxHp);
  });
  it('④ 한 번 막아선 뒤에는 쉬었다가 다시 막는다', () => {
    const { p, s } = charging();
    s.me.safeUntil = 1e9;
    const ups: number[] = [];
    for (let t = 0; t < 22_000; t += STEP) if (types(step(p, s)).includes('guardUp')) ups.push(s.t);
    expect(ups.length).toBeGreaterThanOrEqual(2);
    for (const [i, at] of ups.slice(1).entries())
      expect(at - ups[i]!).toBeGreaterThanOrEqual(guard.guard!.every);
  });

  it('⑤ 스쳐 지나가면 반대쪽에 서고 적이 60px 밀린다', () => {
    const p = planOf('foe.raccoon', [sled]);
    const s = calm(p);
    tired(s);
    run(p, s, 500, out(0));
    s.pack!.mates[0]!.biteAt = 1e9;
    const from = { x: s.foe.x, y: s.foe.y };
    const [side, hp] = [s.pack!.mates[0]!.y, s.foe.hp];
    until(p, s, () => s.events.some((e) => e.type === 'dashed'));
    run(p, s, 400);
    expect(hp - s.foe.hp).toBe(sled.bite);
    // 숨 고르며 조금 걷는 만큼은 다를 수 있다
    const pushed = Math.hypot(s.foe.x - from.x, s.foe.y - from.y);
    expect(Math.abs(pushed - 60)).toBeLessThan(2);
    expect(side < from.y && s.pack!.mates[0]!.y > from.y).toBe(true);
  });
  it('⑥ 벽에 박히면 0.9초 무너지고, 바로 이어서는 안 난다', () => {
    const p = planOf('foe.raccoon', [sled]);
    const s = calm(p);
    tired(s);
    s.foe.y = ARENA.bottom - duelEnemy(p).radius - 10;
    s.me.y = s.foe.y - 120;
    s.pack!.sinceOpen = 1;
    s.pack!.slide = { dx: 0, dy: 1, left: 60, by: 0 };
    const list = run(p, s, 100);
    expect(types(list)).toContain('bump');
    expect(s.pack!.opening).toMatchObject({ kind: 'slip' });
    expect(s.pack!.opening!.until - s.pack!.opening!.from).toBeCloseTo(900, 0);
    until(p, s, () => !s.pack!.opening);
    s.foe.y = ARENA.bottom - duelEnemy(p).radius - 10;
    s.pack!.slide = { dx: 0, dy: 1, left: 60, by: 0 };
    run(p, s, 100);
    expect(s.pack!.opening).toBeNull();
  });
});

describe('다 자란 전설 넷 (M9-70b)', () => {
  const base = combatOf(getGameData().combat);
  const lump = base.enemies.find((e) => e.id === 'foe.charcoal')!;
  const config = {
    ...base,
    enemies: [...base.enemies, { ...lump, id: 'foe.max_lump', radius: 46, hp: 20000 }],
  };
  const maxPlan = (seed = 'max'): DuelPlan => ({
    config,
    seed,
    enemyId: 'foe.max_lump',
    weaponId: 'style.sword',
    gearId: '',
    foe: { hp: 1, damage: 1.3 },
    kit: {
      hp: 1e6,
      maxHp: 1e6,
      attackMul: 1,
      bombs: 0,
      foods: [],
      pack: {
        mates: MAX_MATES.map((def) => ({ def, hp: def.maxHp, down: false })),
        sweep: false,
        retreat: true,
        boss: true,
      },
    },
  });
  const everyone = { mates: [0, 1, 2, 3].map((i) => ({ i, out: true })) };
  const big = (...list: number[]) => ({
    mates: list.map((i) => ({ i, out: true, big: true as const })),
  });
  const gold = (s: DuelState) => s.pack!.mates.forEach((m) => (m.zeal = 1));

  it('② 하나만 재주를 부려도 저희끼리 합을 내고 겹을 넷까지 잇는다', () => {
    const p = maxPlan();
    const s = calm(p);
    // 하나만 재주가 차 있고 나머지는 나간 뒤에 찬다
    for (const m of s.pack!.mates.slice(1)) m.trickLeft = 800;
    step(p, s, everyone);
    const all = run(p, s, 4500);
    expect(all.filter((e) => e.type === 'opening').map((e) => e.links)).toEqual([0, 1, 2, 3]);
    expect(all.some((e) => e.type === 'team' && e.by !== undefined)).toBe(true);
  });

  it('③ 네 겹 뒤에는 적이 동작 둘을 마친 다음에야 다시 연다', () => {
    const p = maxPlan();
    const s = startDuel(p);
    step(p, s, everyone);
    until(p, s, () => s.pack!.opening?.links === 3);
    until(p, s, () => !s.pack!.opening);
    // 끊긴 동작도 한 번으로 치므로 규칙이 세는 것을 그대로 본다
    let moves = 0;
    until(p, s, () => {
      if (!s.pack!.opening) moves = s.pack!.sinceOpen;
      return s.pack!.opening !== null;
    });
    expect(s.pack!.opening).not.toBeNull();
    expect(moves).toBeGreaterThanOrEqual(2);
  });

  it('④ 1.5초 안에 누른 것만 이어지고, 도는 동안 나는 안 다치고 적은 굳는다', () => {
    const p = maxPlan();
    const s = calm(p);
    s.foe.phase = 'windup';
    s.foe.queue = ['move.roll'];
    s.foe.from = 0;
    s.foe.until = 300;
    gold(s);
    step(p, s, big(0));
    run(p, s, 1400);
    expect(s.foe).toMatchObject({ phase: 'windup', hp: s.foe.maxHp });
    step(p, s, big(1));
    const two = until(p, s, () => !s.pack!.all);
    expect(two).toContainEqual(expect.objectContaining({ type: 'allEnd', n: 2 }));
    expect(s.me.hp).toBe(s.me.maxHp);
    gold(s);
    step(p, s, big(0));
    const one = run(p, s, 1700);
    expect(one).toContainEqual(expect.objectContaining({ type: 'allEnd', n: 1, amount: 360 }));
  });

  it('⑤ 넷이면 합한 피해의 두 배. 기운이 덜 찼으면 안 나간다', () => {
    const p = maxPlan();
    const s = calm(p);
    step(p, s, big(0));
    expect(s.pack!.all).toBeNull();
    gold(s);
    step(p, s, big(0, 1, 2, 3));
    const all = until(p, s, () => !s.pack!.all);
    const amount = 2 * (360 + 225 + 310 + 480);
    expect(all).toContainEqual(expect.objectContaining({ type: 'allEnd', n: 4, amount }));
    expect(s.foe.maxHp - s.foe.hp).toBe(amount);
    expect(s.t).toBeLessThan(3000);
    expect(s.pack!.mates.every((m) => m.zeal < 0.1)).toBe(true);
  });

  it('⑥ 손을 놓고 있어도 50~90초에 이긴다', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const p = maxPlan(seed);
      const s = startDuel(p);
      while (s.outcome === 'playing' && s.t < 120000) {
        const mates = s.pack!.mates.flatMap((m, i) =>
          m.mode === 'home' && s.t >= m.readyAt ? [{ i, out: true }] : [],
        );
        step(p, s, { mates });
      }
      expect(s.outcome).toBe('won');
      expect(s.t).toBeGreaterThan(50000);
      expect(s.t).toBeLessThan(90000);
      expect(s.pack!.tally.links).toBe(4);
    }
  });
});
