/** 오로라의 노래(M9-60d): 하늘이 부른 차례대로 얼음 기둥을 두드린다. 틀리면 하늘이 다시 불러 준다 */
import { cue } from '../../audio/cue';
import type { Rng } from '../../core/rng';
import { FROST } from '../../data/frost';
import { frostText } from '../../ui/frostText';
import type { StageView } from '../engine/types';
import { write, type Ctx } from '../fair/frame';
import { ridge } from '../sand/art';
import { Panel, type Board } from '../sand/panel';
import {
  disc,
  drawAurora,
  drawNight,
  drawPillar,
  drawQuit,
  hitsQuit,
  say,
  sparkle,
  TONES,
} from './art';

const t = frostText.song;
const NOTE_MS = 640;
const LIT_MS = 420;
const REST_MS = 900;
const CHEER_MS = 1700;
const SOUNDS = ['ice0', 'ice1', 'ice2', 'ice3', 'ice4'] as const;

/** 가락 하나를 정해 두고 마디마다 뒤를 이어 부른다. 같은 소리가 셋 잇따르지는 않는다 */
export function makeSong(rng: Rng): number[] {
  const song: number[] = [];
  while (song.length < FROST.song.at(-1)!) {
    const n = rng.int(0, TONES.length - 1);
    if (n !== song.at(-1)) song.push(n);
  }
  return song;
}

export function createSong(
  rng: Rng,
  touch: boolean,
  sung: (length: number) => void,
  done: () => void,
): Board {
  const song = makeSong(rng);
  let verse = 0;
  let phase: 'listen' | 'play' | 'cheer' = 'listen';
  /** 부르기 시작한 때. 음 하나하나가 이 뒤로 차례로 울린다 */
  let from = -1;
  let heard = 0;
  let step = 0;
  let cursor = 2;
  let keys = false;
  let wrong = false;
  const lit = TONES.map(() => -9999);
  let panel: Panel | null = null;
  let spots: { x: number; y: number; size: number }[] = [];

  const long = () => FROST.song[verse]!;
  const ring = (i: number, now: number) => {
    lit[i] = now;
    cue(SOUNDS[i]!);
  };
  const listen = (now: number, wait: number) => {
    phase = 'listen';
    from = now + wait;
    heard = 0;
    step = 0;
  };

  function strike(i: number, now: number): void {
    ring(i, now);
    wrong = false;
    if (i !== song[step]) {
      wrong = true;
      cue('no');
      return listen(now, REST_MS + 500);
    }
    step += 1;
    if (step < long()) return;
    sung(long());
    phase = 'cheer';
    from = now;
    cue(verse === FROST.song.length - 1 ? 'great' : 'good');
  }

  return {
    update(_dt, pad, now) {
      if (panel) return panel.update(pad, now);
      if (from < 0) listen(now, REST_MS);
      const p = pad.pressed[0];
      if (p && hitsQuit(p)) return done();
      if (phase === 'listen') {
        if (now >= from + heard * NOTE_MS) {
          if (heard < long()) ring(song[heard]!, now);
          else {
            phase = 'play';
            wrong = false;
          }
          heard += 1;
        }
        return;
      }
      if (phase === 'cheer') {
        if (now - from < CHEER_MS) return;
        if (verse < FROST.song.length - 1) {
          verse += 1;
          return listen(now, 200);
        }
        panel = new Panel(
          { who: t.who, say: t.end, choices: [{ label: frostText.ok, do: done }] },
          done,
          now,
        );
        return;
      }
      for (const q of pad.pressed) {
        const i = spots.findIndex(
          (s) => Math.abs(q.x - s.x) < 30 * s.size && q.y > s.y - 130 * s.size && q.y < s.y + 50,
        );
        if (i < 0) continue;
        keys = false;
        cursor = i;
        return strike(i, now);
      }
      for (const k of pad.keyPressed) {
        const way = k === 'right' ? 1 : k === 'left' ? -1 : 0;
        if (way) {
          keys = true;
          cursor = (cursor + way + TONES.length) % TONES.length;
        } else if (k === 'attack') {
          keys = true;
          return strike(cursor, now);
        }
      }
    },
    render(g, view, now) {
      draw(g, view, now);
      panel?.render(g, view);
    },
    inspect: () => ({
      board: 'song',
      phase,
      verse,
      step,
      want: phase === 'play' ? song[step] : null,
      pillars: spots.map((s) => ({ x: s.x, y: s.y - 30 })),
      choices: panel?.inspect() ?? null,
    }),
  };

  function draw(g: Ctx, { width: w, height: h }: StageView, now: number): void {
    const size = Math.max(1, Math.min(1.7, h / 480, w / 350));
    const gap = Math.min(66 * size, (w - 20) / 5);
    const floor = h - Math.max(70, h * 0.15);
    spots = TONES.map((_, i) => ({ x: w / 2 + (i - 2) * gap, y: floor, size }));
    drawNight(g, w, h, now);
    const cheer = phase === 'cheer' ? Math.max(0, 1 - (now - from) / CHEER_MS) : 0;
    const power = panel ? 1 : Math.min(1, 0.35 + verse * 0.1 + cheer * 0.5);
    drawAurora(g, w, h * 0.95, now, power, panel || cheer ? TONES : undefined);
    ridge(g, w, h * 0.66, 50, 120, '#2a4a80', h);
    ridge(g, w, h * 0.74, 34, 500, '#5f86b8', h);
    const snow = g.createLinearGradient(0, h * 0.74, 0, h);
    snow.addColorStop(0, '#a9c4e4');
    snow.addColorStop(1, '#e8f2fb');
    g.fillStyle = snow;
    g.fillRect(0, h * 0.75, w, h);
    // 울리는 음마다 기둥 위로 빛줄기가 내려온다
    spots.forEach((s, i) => {
      const glow = Math.max(0, 1 - (now - lit[i]!) / LIT_MS);
      if (glow > 0) {
        const beam = g.createLinearGradient(0, 0, 0, s.y);
        beam.addColorStop(0, `${TONES[i]}00`);
        beam.addColorStop(0.35, `${TONES[i]}cc`);
        beam.addColorStop(1, `${TONES[i]}55`);
        g.globalAlpha = glow;
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(s.x - 34 * size, 0);
        g.lineTo(s.x + 34 * size, 0);
        g.lineTo(s.x + 14 * size, s.y);
        g.lineTo(s.x - 14 * size, s.y);
        g.fill();
        disc(g, s.x, s.y - 20 * size, 34 * size, 34 * size, `${TONES[i]}66`);
        g.globalAlpha = 1;
      }
      g.save();
      g.translate(s.x, s.y);
      drawPillar(g, i, size, glow);
      g.restore();
      if (keys && phase === 'play' && cursor === i) {
        const y = s.y + 22 * size;
        g.fillStyle = '#d8483c';
        g.beginPath();
        g.moveTo(s.x, y);
        g.lineTo(s.x - 11, y + 16);
        g.lineTo(s.x + 11, y + 16);
        g.fill();
      }
    });
    // 이 마디의 음. 채운 것이 두드린 것
    const n = long();
    const dots = w > 500 ? 74 : 122;
    for (let i = 0; i < n; i++) {
      const x = w / 2 + (i - (n - 1) / 2) * 24;
      const full = phase === 'cheer' || (phase === 'play' && i < step);
      disc(g, x, dots, 8, 8, full ? '#ffe48a' : 'rgba(255,255,255,0.3)');
      if (full) sparkle(g, x, dots, 6);
    }
    if (panel) return;
    if (cheer)
      for (let i = 0; i < 16; i++)
        sparkle(
          g,
          w * ((i * 0.618) % 1),
          h * (0.2 + ((i * 0.37) % 0.4)) + (1 - cheer) * 60,
          9 * cheer,
          TONES[i % 5],
        );
    drawQuit(g, frostText.quit);
    write(g, `${verse + 1}/${FROST.song.length}`, w - 40, 33, 18, '#ffffff');
    say(
      g,
      w,
      phase === 'cheer'
        ? t.good
        : phase === 'listen'
          ? wrong
            ? t.wrong
            : t.listen
          : keys || !touch
            ? t.playKey
            : t.play,
      undefined,
      phase === 'play' ? '#2f7d5a' : undefined,
    );
  }
}
