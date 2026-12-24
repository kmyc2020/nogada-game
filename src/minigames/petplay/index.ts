/**
 * 펫과 놀기(M9-04 ②, IDEAS 17다): 좋아하는 데를 찾아 쓰다듬고, 펫이 보여 준 몸짓을 되짚어 준다.
 * 질 수 없고 시간도 재지 않는다. 헤매지 않을수록 하트를 더 얻는다(1~3). 무엇을 익히는지는 코어가 정한다.
 */
import { cue } from '../../audio/cue';
import type { PetLook } from '../../core/pets';
import { isCalm } from '../../gfx/comfort';
import { drawPet } from '../../gfx/pet';
import { defineMinigame } from '../engine/host';
import type { InputFrame, Scene, SceneContext } from '../engine/types';
import { box, ribbon, write, words } from '../fair/frame';
import { WAYS, type Way } from './fate';

export interface PetPlayPlan {
  look: PetLook;
  name: string;
  sound: string;
  /** 가르치는 재주(그냥 놀면 null) */
  skill: { name: string; emoji: string } | null;
  /** 쓰다듬을 곳 넷의 좋아하는 차례와, 따라 할 몸짓 */
  spots: number[];
  moves: Way[];
}
export interface PetPlayResult {
  hearts: number;
}

const PET = { x: 180, y: 310, size: 150 };
/** 머리·등·배·턱. 펫은 왼쪽을 본다 */
const SPOTS = [
  { key: 'head', x: 128, y: 258, way: 'up' },
  { key: 'back', x: 236, y: 268, way: 'right' },
  { key: 'belly', x: 206, y: 366, way: 'down' },
  { key: 'chin', x: 112, y: 340, way: 'left' },
] as const;
/** 좋아하는 차례마다 문지른 거리에 붙는 기쁨 */
const JOY = [1, 0.35, 0, 0];
const FULL = 900;
/** 싫은 데를 이만큼 문지르면 한 번 헤맨 것 */
const WRONG = 170;
const SHOW_MS = 560;
const KEY_RUB = 0.32;
const BUTTONS: Record<Way, { x: number; y: number; arrow: string; go: [number, number] }> = {
  up: { x: 180, y: 492, arrow: '⬆️', go: [0, -34] },
  left: { x: 104, y: 552, arrow: '⬅️', go: [-40, 0] },
  right: { x: 256, y: 552, arrow: '➡️', go: [40, 0] },
  down: { x: 180, y: 602, arrow: '⬇️', go: [0, 26] },
};
const R = 32;

export function createPetPlayScene(
  plan: PetPlayPlan,
  ctx: SceneContext<PetPlayResult>,
): Scene<PetPlayResult> {
  const say = words(ctx.labels);
  let now = 0;
  let phase: 'rub' | 'show' | 'copy' | 'over' = 'rub';
  let phaseAt = 0;
  let joy = 0;
  let wrong = 0;
  let missed = 0;
  let at = 0;
  let spot: number | null = null;
  let keySpot = 0;
  let last: { x: number; y: number } | null = null;
  /** 글쇠로 하는 중인지. 손가락이나 마우스가 움직이면 풀린다 */
  let keyed = true;
  let was = { x: 180, y: 320 };
  let hand = { x: 300, y: 430, on: false };
  /** 방금 한 몸짓 */
  let move: { way: Way; at: number; bad: boolean } | null = null;
  let press: { x: number; y: number } | null = null;
  let finished = false;
  let rubbed = 0;
  const bits: { s: string; x: number; y: number; at: number }[] = [];
  const found = new Map<number, number>();

  const hearts = () =>
    1 + (phase !== 'rub' && wrong < WRONG * 2 ? 1 : 0) + (phase === 'over' && !missed ? 1 : 0);
  const to = (next: typeof phase) => {
    phase = next;
    phaseAt = now;
  };
  const float = (s: string, x: number, y: number) => {
    bits.push({ s, x, y, at: now });
    if (bits.length > 14) bits.shift();
  };

  function rub(i: number, d: number) {
    const rank = plan.spots.indexOf(i);
    found.set(i, rank);
    spot = i;
    joy = Math.min(FULL, joy + d * JOY[rank]!);
    if (JOY[rank] === 0) wrong += d;
    rubbed += d;
    if (rubbed > 60) {
      rubbed = 0;
      const { x, y } = SPOTS[i]!;
      float(rank === 0 ? '❤️' : rank === 1 ? '🎵' : '💨', x, y - 14);
      cue(rank === 0 ? 'good' : rank === 1 ? 'tap' : 'dash');
    }
    if (joy < FULL) return;
    cue('great');
    to('show');
  }

  function stepRub(input: InputFrame, dt: number) {
    spot = null;
    if (input.x !== was.x || input.y !== was.y) keyed = false;
    was = { x: input.x, y: input.y };
    for (const e of input.events) {
      if (e.type === 'command') {
        keyed = true;
        keySpot = SPOTS.findIndex((s) => s.way === e.command);
        if (keySpot < 0) keySpot = 0;
        hand = { ...SPOTS[keySpot]!, on: false };
        last = null;
      }
    }
    if (!input.isDown) {
      last = null;
      hand.on = false;
      return;
    }
    // 글쇠로는 고른 데를 저절로 문지른다
    if (keyed) {
      const s = SPOTS[keySpot]!;
      hand = { x: s.x + Math.sin(now / 90) * 16, y: s.y, on: true };
      return rub(keySpot, KEY_RUB * dt);
    }
    hand = { x: input.x, y: input.y, on: true };
    const d = last ? Math.hypot(input.x - last.x, input.y - last.y) : 0;
    last = { x: input.x, y: input.y };
    const near = SPOTS.map((s, i) => ({ i, d: Math.hypot(s.x - input.x, s.y - input.y) })).sort(
      (a, b) => a.d - b.d,
    )[0]!;
    if (near.d < 80) rub(near.i, Math.min(40, d));
  }

  function copy(way: Way) {
    const right = plan.moves[at] === way;
    move = { way, at: now, bad: !right };
    if (!right) {
      missed += 1;
      at = 0;
      cue('no');
      return to('show');
    }
    at += 1;
    cue('tap');
    if (at < plan.moves.length) return;
    cue('great');
    to('over');
  }

  function stepCopy(input: InputFrame) {
    for (const e of input.events) {
      if (phase !== 'copy') return;
      if (e.type === 'command' && WAYS.includes(e.command as Way)) copy(e.command as Way);
      else if (e.type === 'press') press = { x: e.x, y: e.y };
      else if (e.type === 'release' && press) {
        const [dx, dy] = [e.x - press.x, e.y - press.y];
        const hit = WAYS.find((w) => Math.hypot(BUTTONS[w].x - e.x, BUTTONS[w].y - e.y) < R + 6);
        // 쓸어도 되고 화살표를 눌러도 된다
        if (Math.hypot(dx, dy) > 36)
          copy(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
        else if (hit) copy(hit);
        press = null;
      }
    }
  }

  /** 보여 주는 중이면 몇째 몸짓인지 */
  const shown = () => Math.floor((now - phaseAt - 700) / SHOW_MS);

  return {
    update(dt, input, t) {
      now = t;
      if (phase === 'rub') stepRub(input, dt);
      else if (phase === 'show') {
        const before = shown();
        if (before >= plan.moves.length) to('copy');
      } else if (phase === 'copy') stepCopy(input);
      else if (now > phaseAt + 900 && !finished && input.events.some((e) => e.type === 'tap')) {
        finished = true;
        ctx.finish({ hearts: hearts() });
      }
    },
    render(g) {
      // 마당
      const sky = g.createLinearGradient(0, 0, 0, 640);
      sky.addColorStop(0, '#bfe3f5');
      sky.addColorStop(0.42, '#eaf5dc');
      sky.addColorStop(0.43, '#a9d18a');
      sky.addColorStop(1, '#7db565');
      g.fillStyle = sky;
      g.fillRect(-400, -200, 1160, 1040);
      g.fillStyle = '#c99a62';
      for (let i = 0; i < 9; i++) g.fillRect(i * 44 + 6, 226, 9, 46);
      g.fillRect(-10, 238, 380, 7);
      g.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 12; i++) g.fillRect((i * 97) % 350, 420 + ((i * 61) % 200), 4, 4);

      // 펫: 좋으면 기대고, 싫으면 물러난다
      let [dx, dy, turn] = [0, 0, 0];
      const calm = isCalm();
      const rank = spot === null ? null : plan.spots.indexOf(spot);
      if (phase === 'rub' && spot !== null) {
        const s = SPOTS[spot]!;
        const k = rank === 0 ? 0.12 : rank === 1 ? 0.04 : -0.1;
        dx = (s.x - PET.x) * k;
        dy = (s.y - PET.y) * k;
        if (rank! > 1 && !calm) turn = Math.sin(now / 40) * 0.04;
      }
      const i = phase === 'show' ? shown() : -1;
      const act =
        i >= 0 && i < plan.moves.length
          ? { way: plan.moves[i]!, k: ((now - phaseAt - 700) % SHOW_MS) / SHOW_MS }
          : move && !move.bad && now - move.at < 420
            ? { way: move.way, k: (now - move.at) / 420 }
            : null;
      if (act) {
        const wave = Math.sin(act.k * Math.PI);
        dx = BUTTONS[act.way].go[0] * wave;
        dy = BUTTONS[act.way].go[1] * wave;
      }
      const over = phase === 'over' ? now - phaseAt : -1;
      if (over >= 0 && over < 900 && !calm) {
        turn = (over / 900) * Math.PI * 2;
        dy = -Math.sin((over / 900) * Math.PI) * 70;
      }
      g.save();
      g.translate(PET.x + dx, PET.y + dy);
      g.rotate(turn);
      drawPet(g, plan.look.emoji, 0, 0, now, { ...plan.look, size: PET.size });
      g.restore();
      if (phase === 'rub') {
        SPOTS.forEach((s, n) => {
          const known = found.get(n);
          const on = n === spot;
          g.globalAlpha = on ? 0.9 : 0.55;
          g.setLineDash([5, 5]);
          g.lineWidth = on ? 4 : 2.5;
          g.strokeStyle = known === 0 ? '#e64980' : known === undefined ? '#ffffff' : '#8a8f98';
          g.beginPath();
          g.arc(s.x, s.y, 30, 0, 7);
          g.stroke();
          g.setLineDash([]);
          g.globalAlpha = 1;
        });
        g.font = '40px system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#000';
        g.fillText('🤚', hand.x + 6, hand.y + 12);
      }
      for (const b of bits) {
        const k = (now - b.at) / 900;
        if (k > 1) continue;
        g.globalAlpha = 1 - k;
        write(g, b.s, b.x + Math.sin(b.at) * 14, b.y - k * 56, 24, '#000');
        g.globalAlpha = 1;
      }

      // 위: 무엇을 하는지
      box(g, -4, -8, 368, 52, 'rgba(58,36,18,0.88)');
      write(g, plan.name, 12, 22, 17, '#ffe9b8', 'left', true, 150);
      if (plan.skill)
        write(g, `${plan.skill.emoji} ${plan.skill.name}`, 348, 22, 15, '#fff', 'right', true, 180);
      const line = say(
        phase === 'rub'
          ? rank === null
            ? 'rub'
            : `rub.${rank === 0 ? 'love' : rank === 1 ? 'like' : 'no'}`
          : phase === 'show'
            ? missed
              ? 'again'
              : 'show'
            : phase === 'copy'
              ? 'copy'
              : 'over',
        { name: plan.name, sound: plan.sound },
      );
      ribbon(g, line, 54, phase === 'over' || rank === 0 ? 'good' : 'plain');
      if (phase === 'rub') {
        box(g, 60, 458, 240, 26, 'rgba(255,255,255,0.75)', '#b98a5a', 13);
        if (joy > 0)
          box(g, 62, 460, Math.max(22, (236 * joy) / FULL), 22, '#ff7aa8', undefined, 11);
        write(g, `💗 ${say('joy')}`, 180, 471, 14, '#5b2440');
      } else if (phase !== 'over') {
        plan.moves.forEach((w, n) => {
          const lit = phase === 'show' ? n <= i : n < at;
          const x = 180 + (n - (plan.moves.length - 1) / 2) * 54;
          box(g, x - 22, 100, 44, 44, lit ? '#fff3bf' : 'rgba(255,255,255,0.6)', '#b98a5a');
          write(g, lit ? BUTTONS[w].arrow : '❔', x, 123, 22);
        });
        for (const w of WAYS) {
          const b = BUTTONS[w];
          const on = act?.way === w || (move?.way === w && now - move.at < 200);
          g.globalAlpha = phase === 'copy' || on ? 1 : 0.5;
          box(g, b.x - R, b.y - 26, R * 2, 52, on ? '#ffe08a' : '#fff8e8', '#b59a72', 16);
          write(g, b.arrow, b.x, b.y + 1, 26);
          g.globalAlpha = 1;
        }
      } else {
        const n = hearts();
        box(g, 40, 452, 280, 132, '#fff3c4', '#d0862a', 18);
        for (let h = 0; h < 3; h++) write(g, h < n ? '❤️' : '🤍', 126 + h * 54, 494, 38);
        write(g, say('tap'), 180, 552, 15, '#6b5a45', 'center', false);
        if (!calm)
          for (let c = 0; c < 22; c++) {
            g.fillStyle = [plan.look.glow ?? '#ff8f6b', '#ffd45e', '#8fe3c7', '#ff9fd0'][c % 4]!;
            g.fillRect((c * 53) % 360, ((now / 7 + c * 71) % 460) - 20, 7, 10);
          }
      }
    },
    currentResult: () => ({ hearts: hearts() }),
    inspect: () => ({ phase, joy, wrong, missed, at, spots: plan.spots, moves: plan.moves }),
  };
}

export const petPlayMinigame = defineMinigame<PetPlayPlan, PetPlayResult>(
  'pet.play',
  createPetPlayScene,
);
