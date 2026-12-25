/** 붓으로 모래 털기(M9-60c): 문지른 자리의 모래가 걷히며 옛 도읍의 한 자리가 드러난다. 굳은 덩이는 몇 번 두드린다 */
import { cue } from '../../audio/cue';
import { createRng } from '../../core/rng';
import { SAND } from '../../data/sand';
import { sandText } from '../../ui/sandText';
import { write, type Ctx } from '../fair/frame';
import { drawSky, INK, RUIN_ART, speck } from './art';
import { banner, Panel, type Board } from './panel';

const t = sandText.dig;
const N = 20;
/** 붓과 덩이의 반지름. 판을 1로 본다 */
const BRUSH = 0.1;
const LUMP = 0.085;
const TAPS = 3;
const ENOUGH = 0.9;
const KEY_SPEED = 0.00075;

interface Spot {
  x: number;
  y: number;
}

/** won은 다 턴 순간, done은 쪽지를 닫을 때. 쪽지에서 바로 나가도 한 일이 남는다 */
export function createDig(
  ruin: number,
  seed: string,
  touch: boolean,
  won: () => void,
  done: () => void,
): Board {
  const rng = createRng(seed, 'sand.dig');
  const { id, name, found } = SAND.ruins[ruin]!;
  /** 칸마다 남은 모래 */
  const sand = Array.from({ length: N * N }, () => true);
  const lumps = [
    [0.24, 0.3],
    [0.74, 0.26],
    [0.34, 0.74],
    [0.7, 0.68],
  ].map(([x, y]) => ({
    x: x! + (rng.next() - 0.5) * 0.14,
    y: y! + (rng.next() - 0.5) * 0.14,
    left: TAPS,
    hitAt: -9999,
  }));
  /** 아직 그림에 옮기지 않은 붓자국 */
  let fresh: Spot[] = [];
  let brush: Spot = { x: 0.5, y: 0.5 };
  let area = { x: 20, y: 130, size: 320 };
  let last = new Map<number, Spot>();
  let sheet: HTMLCanvasElement | null = null;
  let clearAt: number | null = null;
  let panel: Panel | null = null;
  let puffs: { x: number; y: number; from: number }[] = [];
  let heard = 0;

  const share = () => sand.filter((v) => !v).length / sand.length;
  const lumpAt = (p: Spot, r = LUMP) =>
    lumps.find((l) => l.left > 0 && Math.hypot(l.x - p.x, l.y - p.y) < r);

  function sweep(p: Spot, now: number): void {
    if (p.x < -0.1 || p.x > 1.1 || p.y < -0.1 || p.y > 1.1) return;
    let some = false;
    for (let i = 0; i < sand.length; i++) {
      if (!sand[i]) continue;
      const c = { x: ((i % N) + 0.5) / N, y: (Math.floor(i / N) + 0.5) / N };
      if (Math.hypot(c.x - p.x, c.y - p.y) > BRUSH || lumpAt(c)) continue;
      sand[i] = false;
      some = true;
    }
    fresh.push(p);
    if (!some) return;
    puffs.push({ ...p, from: now });
    if (now - heard < 150) return;
    heard = now;
    cue('dig');
  }
  /** 끊기지 않게 지난 자리에서 이어 턴다 */
  function drag(from: Spot, to: Spot, now: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (BRUSH / 2)));
    for (let i = 1; i <= n; i++)
      sweep({ x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n }, now);
  }
  function tap(p: Spot, now: number): void {
    const l = lumpAt(p, LUMP * 1.35);
    if (!l) return;
    l.left -= 1;
    l.hitAt = now;
    cue(l.left ? 'thud' : 'crack');
    if (l.left) return;
    for (let i = 0; i < 6; i++)
      puffs.push({
        x: l.x + (rng.next() - 0.5) * 0.14,
        y: l.y + (rng.next() - 0.5) * 0.14,
        from: now,
      });
    sweep({ x: l.x, y: l.y }, now);
  }
  const local = (p: Spot): Spot => ({
    x: (p.x - area.x) / area.size,
    y: (p.y - area.y) / area.size,
  });

  return {
    update(dt, pad, now) {
      if (panel) return panel.update(pad, now);
      puffs = puffs.filter((p) => now - p.from < 500);
      if (clearAt !== null) {
        if (now - clearAt < 1500) return;
        const say = ruin === SAND.ruins.length - 1 ? `${found} ${t.fin}` : found;
        panel = new Panel(
          { who: name, say, choices: [{ label: sandText.ok, do: done }] },
          done,
          now,
        );
        return;
      }
      for (const p of pad.pressed) tap(local(p), now);
      const next = new Map<number, Spot>();
      for (const p of pad.pointers) {
        const at = local(p);
        drag(last.get(p.id) ?? at, at, now);
        next.set(p.id, at);
        brush = at;
      }
      last = next;
      const k = pad.keys;
      const dx = Number(k.has('right')) - Number(k.has('left'));
      const dy = Number(k.has('down')) - Number(k.has('up'));
      if (dx || dy) {
        const v = (KEY_SPEED * dt) / Math.hypot(dx, dy);
        const to = {
          x: Math.max(0, Math.min(1, brush.x + dx * v)),
          y: Math.max(0, Math.min(1, brush.y + dy * v)),
        };
        drag(brush, to, now);
        brush = to;
      }
      if (pad.keyPressed.includes('attack')) tap(brush, now);
      if (share() >= ENOUGH && lumps.every((l) => l.left === 0)) {
        clearAt = now;
        won();
        cue('great');
      }
    },
    render(g, view, now) {
      const { width: w, height: h } = view;
      const size = Math.min(w - 32, h - 190, 420);
      area = { x: (w - size) / 2, y: (h - size) / 2 + 26, size };
      drawSky(g, w, h, false, now);
      g.fillStyle = '#d9a866';
      g.fillRect(0, area.y + size * 0.4, w, h);
      g.save();
      g.beginPath();
      g.roundRect(area.x, area.y, size, size, 16);
      g.fillStyle = '#f3dcae';
      g.fill();
      g.clip();
      g.fillStyle = '#e2bd80';
      g.fillRect(area.x, area.y + size * 0.86, size, size * 0.14);
      g.save();
      g.translate(area.x + size / 2, area.y + size * 0.92);
      g.scale(size / 126, size / 126);
      RUIN_ART[id]!(g, now);
      g.restore();
      cover(g, now);
      if (clearAt === null) for (const l of lumps) if (l.left > 0) lump(g, l, now);
      for (const p of puffs) {
        const k = (now - p.from) / 500;
        g.fillStyle = `rgba(245,215,155,${0.55 * (1 - k)})`;
        g.beginPath();
        g.arc(at(p).x, at(p).y - k * 16, size * (0.03 + k * 0.05), 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      g.strokeStyle = '#a86b3c';
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(area.x, area.y, size, size, 16);
      g.stroke();
      if (clearAt === null) {
        broom(g, now);
        banner(g, w, touch ? t.how : t.howKey, 12);
        const n = lumps.filter((l) => l.left > 0).length;
        const s = `${t.left(Math.min(100, Math.floor((share() / ENOUGH) * 100)))}${n ? ` · ${t.lumps(n)}` : ''}`;
        write(g, s, w / 2, area.y - 16, 16, INK);
      } else banner(g, w, name, 12);
      panel?.render(g, view);
    },
    inspect: () => ({
      board: 'dig',
      share: share(),
      area,
      lumps: lumps.filter((l) => l.left > 0).map((l) => ({ x: l.x, y: l.y })),
      choices: panel?.inspect() ?? null,
    }),
  };

  function at(p: Spot): Spot {
    return { x: area.x + p.x * area.size, y: area.y + p.y * area.size };
  }

  /** 덮인 모래. 따로 그려 둔 한 장에서 붓자국만큼 지운다 */
  function cover(g: Ctx, now: number): void {
    const SIDE = 420;
    if (!sheet) {
      sheet = document.createElement('canvas');
      sheet.width = sheet.height = SIDE;
      const s = sheet.getContext('2d')!;
      const tone = s.createLinearGradient(0, 0, 0, SIDE);
      tone.addColorStop(0, '#edc684');
      tone.addColorStop(1, '#d9a35c');
      s.fillStyle = tone;
      s.fillRect(0, 0, SIDE, SIDE);
      s.lineWidth = 3;
      for (let i = 0; i < 16; i++) {
        s.strokeStyle = i % 2 ? 'rgba(160,100,50,0.2)' : 'rgba(255,240,200,0.4)';
        s.beginPath();
        for (let x = 0; x <= SIDE; x += 14)
          s.lineTo(x, i * 28 + Math.sin(x / 34 + i * 0.7) * 7 + speck(i) * 9);
        s.stroke();
      }
      for (let i = 0; i < 260; i++) {
        s.fillStyle = i % 3 ? 'rgba(150,95,50,0.3)' : 'rgba(255,245,215,0.5)';
        s.fillRect(speck(i) * SIDE, speck(i, 2) * SIDE, 2.4, 2.4);
      }
    }
    const s = sheet.getContext('2d')!;
    s.globalCompositeOperation = 'destination-out';
    for (const p of fresh) {
      const r = BRUSH * 1.25 * SIDE;
      const soft = s.createRadialGradient(
        p.x * SIDE,
        p.y * SIDE,
        r * 0.5,
        p.x * SIDE,
        p.y * SIDE,
        r,
      );
      soft.addColorStop(0, 'rgba(0,0,0,1)');
      soft.addColorStop(1, 'rgba(0,0,0,0)');
      s.fillStyle = soft;
      s.beginPath();
      s.arc(p.x * SIDE, p.y * SIDE, r, 0, Math.PI * 2);
      s.fill();
    }
    fresh = [];
    if (clearAt !== null) g.globalAlpha = Math.max(0, 1 - (now - clearAt) / 700);
    g.drawImage(sheet, area.x, area.y, area.size, area.size);
    g.globalAlpha = 1;
  }

  function lump(g: Ctx, l: (typeof lumps)[number], now: number): void {
    const p = at(l);
    const r = area.size * LUMP;
    const shake = now - l.hitAt < 180 ? Math.sin(now / 16) * 3 : 0;
    g.fillStyle = '#b9834a';
    g.strokeStyle = '#7d4f28';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const k = r * (0.92 + speck(i, Math.round(l.x * 50)) * 0.3);
      g.lineTo(p.x + shake + Math.cos(a) * k, p.y + Math.sin(a) * k * 0.86);
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,235,195,0.45)';
    g.beginPath();
    g.ellipse(p.x + shake - r * 0.3, p.y - r * 0.35, r * 0.34, r * 0.16, -0.5, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i < TAPS - l.left; i++) {
      g.moveTo(p.x + shake + (i ? 5 : -4), p.y - r * 0.6);
      g.lineTo(p.x + shake + (i ? -4 : 6), p.y);
      g.lineTo(p.x + shake + (i ? 12 : -9), p.y + r * 0.6);
    }
    g.stroke();
  }

  function broom(g: Ctx, now: number): void {
    const p = at(brush);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(0.5 + (last.size ? Math.sin(now / 70) * 0.16 : 0));
    g.fillStyle = '#8a5a34';
    g.beginPath();
    g.roundRect(-5, -72, 10, 48, 5);
    g.fill();
    g.fillStyle = '#c9603a';
    g.fillRect(-13, -28, 26, 9);
    g.fillStyle = '#f7ead0';
    g.beginPath();
    g.moveTo(-13, -19);
    g.lineTo(13, -19);
    g.quadraticCurveTo(15, -2, 0, 8);
    g.quadraticCurveTo(-15, -2, -13, -19);
    g.fill();
    g.strokeStyle = '#b99a66';
    g.lineWidth = 1.5;
    g.stroke();
    g.restore();
  }
}
