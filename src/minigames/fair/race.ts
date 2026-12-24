/** 여름 물놀이 겨루기: 물살을 타고 바위를 비키며 배를 젓는다. 숨을 아껴 쓰는 놀이다 */
import {
  LANES,
  raceWon,
  rivalBoat,
  RIVER,
  row,
  rowBoat,
  SIGHT,
  startRace,
  STROKES,
  type FairSetup,
} from '../../core/fairPlay';
import { isCalm } from '../../gfx/comfort';
import { HERO } from '../../gfx/figure';
import type { Look } from '../../data/schema';
import {
  box,
  ease,
  person,
  ribbon,
  write,
  type Board,
  type Btn,
  type Ctx,
  type Say,
} from './frame';

const LEFT = 66;
const LANE = 84;
const CELL = 54;
const BASE = 352;
const MOVE_MS = 480;

export function raceBoard(setup: FairSetup, rival: Look, say: Say): Board {
  let game = startRace(setup);
  let before = game;
  let moved = -Infinity;
  let clock = 0;
  const go = (k: number, a: number, b: number) => a + (b - a) * k;

  return {
    won: () => raceWon(game),
    busy: (now) => now < moved + MOVE_MS,
    inspect: () => ({ game }),
    buttons: () =>
      STROKES.map((s, i): Btn => {
        const got = rowBoat(game.water, game.maxBreath, game.me, s);
        const step = got ? got.boat.pos - game.me.pos : 0;
        return {
          id: `row-${i}`,
          x: 10 + (i % 3) * 115,
          y: s.hard ? 480 : 556,
          w: 110,
          h: 68,
          tone: got?.bumped ? 'warn' : 'plain',
          label: `${['↖', '⬆', '↗'][s.side + 1]} ${say(s.hard ? 'race.hard' : 'race.soft')}`,
          sub: !got
            ? say(s.hard && game.me.breath < 2 ? 'race.noBreath' : 'race.bank')
            : got.bumped
              ? say('race.rock', { n: step })
              : say('race.step', { n: step, breath: s.hard ? '-2' : '+1' }),
          off: !got,
          press: () => {
            before = game;
            game = row(game, s);
            moved = clock;
          },
        };
      }),
    draw(g, _view, now) {
      clock = now;
      const k = ease((now - moved) / MOVE_MS);
      const cam = go(k, before.me.pos, game.me.pos);
      const y = (pos: number) => BASE - (pos - cam) * CELL;
      const x = (lane: number) => LEFT + LANE * (lane + 0.5);
      g.fillStyle = '#8fbf6a';
      g.fillRect(0, 0, 360, 640);
      g.fillStyle = '#5fb3d4';
      g.fillRect(LEFT, 0, LANE * LANES, 470);
      const flow = isCalm() ? 0 : (now / 30) % CELL;
      g.fillStyle = 'rgba(255,255,255,0.3)';
      for (let i = -1; i < 10; i++)
        for (let l = 0; l < LANES; l++)
          g.fillRect(x(l) - 14 + ((i * 7) % 11), i * CELL + flow + l * 17, 24, 2);
      for (let pos = Math.floor(cam) - 2; pos <= RIVER + 1; pos++) {
        if (pos < 0) continue;
        const top = y(pos) - CELL / 2;
        // 둑의 나무와 구경꾼
        if (pos % 3 === 0) write(g, '🌳', 24, top + 20, 30);
        if (pos % 4 === 1)
          person(
            g,
            pos % 8 === 1 ? { shirt: '#d9688a', hat: 'none' } : { shirt: '#5d7a3f', hat: 'straw' },
            336,
            top + 16,
            1,
          );
        if (pos === RIVER) {
          for (let c = 0; c < 18; c++) {
            g.fillStyle = c % 2 ? '#ffffff' : '#d8452b';
            g.fillRect(LEFT + c * 14, top + 18, 14, 10);
          }
          continue;
        }
        if (pos > cam + SIGHT + 0.5 || pos > RIVER) continue;
        for (let l = 0; l < LANES; l++) {
          const kind = game.water[pos]![l]!;
          if (kind === 'rock') rock(g, x(l), top + CELL / 2);
          if (kind === 'flow') current(g, x(l), top + CELL / 2, now);
        }
      }
      // 멀리는 물안개에 가려 안 보인다
      const mist = y(cam + SIGHT + 0.6);
      const veil = g.createLinearGradient(0, mist - 20, 0, mist + 26);
      veil.addColorStop(0, 'rgba(232,244,248,0.96)');
      veil.addColorStop(1, 'rgba(232,244,248,0)');
      g.fillStyle = veil;
      g.fillRect(LEFT, 0, LANE * LANES, mist + 26);

      const [r0, r1] = [rivalBoat(before), rivalBoat(game)];
      const rp = go(k, r0.pos, r1.pos);
      const same = Math.abs(rp - cam) < 0.8 && r1.lane === game.me.lane;
      const ry = y(rp);
      if (ry > 90 && ry < 440)
        boat(g, rival, x(go(k, r0.lane, r1.lane)) + (same ? 22 : 0), ry, '#a8433a', now);
      const bump = game.bumped && now < moved + 500 && !isCalm() ? Math.sin(now / 18) * 5 : 0;
      boat(
        g,
        HERO,
        x(go(k, before.me.lane, game.me.lane)) + bump - (same ? 14 : 0),
        BASE,
        '#2f6f8f',
        now,
      );

      drawHud(g, rp, cam);
      const gap = r1.pos - game.me.pos;
      ribbon(
        g,
        game.bumped
          ? say('race.bumped')
          : game.turn === 0
            ? say('race.how')
            : gap > 0
              ? say('race.behind', { n: gap })
              : gap < 0
                ? say('race.ahead', { n: -gap })
                : say('race.even'),
        436,
        game.bumped || gap > 3 ? 'bad' : gap < 0 ? 'good' : 'plain',
      );
    },
  };

  function drawHud(g: Ctx, rival: number, me: number) {
    box(g, 8, 44, 344, 40, 'rgba(255,250,238,0.95)', 'rgba(90,60,30,0.35)');
    // 결승까지의 길
    g.fillStyle = '#b7d8e4';
    g.fillRect(24, 58, 190, 6);
    write(g, '🏁', 222, 60, 16);
    write(g, '🔴', 24 + (190 * Math.min(RIVER, rival)) / RIVER, 53, 13);
    write(g, '🔵', 24 + (190 * me) / RIVER, 70, 13);
    write(g, say('race.breath'), 242, 64, 13, '#33261a', 'left');
    for (let i = 0; i < game.maxBreath; i++) {
      g.fillStyle = i < game.me.breath ? '#3f9fd0' : '#d9d2c2';
      g.beginPath();
      g.arc(272 + i * 11.5, 64, 4.8, 0, 7);
      g.fill();
    }
  }
}

function boat(g: Ctx, look: Look, x: number, y: number, color: string, now: number) {
  const bob = isCalm() ? 0 : Math.sin(now / 260 + x) * 1.5;
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath();
  g.ellipse(x, y + 26, 22, 7, 0, 0, 7);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - 28 + bob);
  g.quadraticCurveTo(x + 23, y - 4, x + 15, y + 25 + bob);
  g.lineTo(x - 15, y + 25 + bob);
  g.quadraticCurveTo(x - 23, y - 4, x, y - 28 + bob);
  g.fill();
  g.strokeStyle = '#fff3d8';
  g.lineWidth = 2;
  g.stroke();
  g.save();
  g.translate(x, y + 2 + bob);
  g.strokeStyle = '#8a5a30';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-32, 8 + bob * 2);
  g.lineTo(32, 8 - bob * 2);
  g.stroke();
  g.restore();
  person(g, look, x, y + bob, 0.95, { back: true });
}
function rock(g: Ctx, x: number, y: number) {
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.ellipse(x, y + 12, 32, 12, 0, 0, 7);
  g.fill();
  g.fillStyle = '#6f6a66';
  g.beginPath();
  g.moveTo(x - 27, y + 14);
  g.lineTo(x - 18, y - 12);
  g.lineTo(x + 2, y - 20);
  g.lineTo(x + 21, y - 8);
  g.lineTo(x + 28, y + 14);
  g.fill();
  g.fillStyle = '#918a84';
  g.beginPath();
  g.moveTo(x - 18, y - 12);
  g.lineTo(x + 2, y - 20);
  g.lineTo(x + 5, y - 5);
  g.lineTo(x - 13, y + 2);
  g.fill();
}
function current(g: Ctx, x: number, y: number, now: number) {
  const slide = isCalm() ? 0 : (now / 40) % 16;
  g.fillStyle = 'rgba(214,246,255,0.5)';
  g.fillRect(x - 32, y - 25, 64, 50);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    const cy = y + 18 - i * 16 - slide * 0.5;
    g.beginPath();
    g.moveTo(x - 13, cy + 7);
    g.lineTo(x, cy - 4);
    g.lineTo(x + 13, cy + 7);
    g.stroke();
  }
}
