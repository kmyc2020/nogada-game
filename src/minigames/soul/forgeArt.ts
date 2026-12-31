/** 대장간의 그림(M9-104 §6): 방, 화난 멧돼지 넋, 모루, 연장, 넋이 불룩거리는 칼. 규칙은 모른다 */
import { drawFigure, shadow, type Ctx } from '../../gfx/figure';
import { drawPup } from '../../gfx/pupArt';
import { disc, textAt } from '../duel/draw';
import type { HandId, SoulId } from '../../core/souls';
import { drawGhost, tongue, type GhostLook } from './ghostArt';
import { FORGE, KNEAD, SPOTS, TALL, type Knead, type Smithy, type Tool } from './smithy';

const TAU = Math.PI * 2;
const INK = '#1d1613';
const RED = '#ff5a4a';
const MORU: Parameters<typeof drawFigure>[1] = { shirt: '#6b3f2a', hat: 'scarf' };

/** 바닥과 벽. 안 움직이는 것만 */
export function drawFloor(g: Ctx): void {
  const { left, right, top, bottom } = FORGE;
  g.fillStyle = '#2a2022';
  g.fillRect(left - 14, top - 78, right - left + 28, bottom - top + 100);
  // 뒤 벽
  g.fillStyle = '#33272a';
  g.fillRect(left - 14, top - 78, right - left + 28, 78);
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 2;
  for (let y = top - 60; y < top; y += 18) {
    g.beginPath();
    g.moveTo(left - 14, y);
    g.lineTo(right + 14, y);
    g.stroke();
  }
  for (let i = 0; i * 26 < bottom - top; i++) {
    g.fillStyle = ['#4a3b32', '#51412f', '#463730'][i % 3]!;
    g.fillRect(left, top + i * 26, right - left, Math.min(26, bottom - top - i * 26));
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(left, top + i * 26, right - left, 2);
    g.fillRect(left + ((i * 137) % 300) + 14, top + i * 26, 2, 26);
  }
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(left, top, right - left, 9);
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.strokeRect(left - 1, top - 1, right - left + 2, bottom - top + 2);
}

/** 창문에 매달린 강아지. 넋이 덤비면 눈을 가린다 */
export function drawWindow(g: Ctx, now: number, scared: boolean): void {
  const [x, y] = [286, 40];
  g.fillStyle = '#6d8fb5';
  g.strokeStyle = '#7a5230';
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(x - 27, y - 24, 54, 44, 5);
  g.fill();
  g.save();
  g.clip();
  drawPup(g, 'pup', x, y + 25 + (scared ? 5 : Math.sin(now / 300) * 1.5), now, {
    face: -1,
    bare: true,
    k: 0.46,
  });
  if (scared)
    for (const s of [-1, 1]) {
      g.fillStyle = '#e8c48f';
      g.strokeStyle = INK;
      g.lineWidth = 1.5;
      g.beginPath();
      g.ellipse(x - 5 + s * 7, y - 1, 6.5, 8, 0, 0, TAU);
      g.fill();
      g.stroke();
    }
  g.restore();
  g.beginPath();
  g.roundRect(x - 27, y - 24, 54, 44, 5);
  g.stroke();
}

/** 문은 널빤지 셋. 금이 갈수록 빛이 샌다. 모루가 등을 대고 막는다 */
export function drawDoor(g: Ctx, cracks: number, open: boolean): void {
  const { x, y, half } = FORGE.door;
  g.fillStyle = open ? '#ffe9b0' : '#7a5230';
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(x - half, y - 66, half * 2, 67, [8, 8, 0, 0]);
  g.fill();
  g.stroke();
  if (open) return;
  for (const i of [-1, 1]) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x + i * half * 0.34 - 1, y - 63, 2, 63);
  }
  g.fillStyle = '#4a3020';
  g.fillRect(x - half, y - 50, half * 2, 6);
  g.fillRect(x - half, y - 18, half * 2, 6);
  for (let i = 0; i < cracks; i++) {
    const s = i ? 1 : -1;
    const path = () => {
      g.beginPath();
      g.moveTo(x + s * 8, y - 60);
      g.lineTo(x + s * 17, y - 44);
      g.lineTo(x + s * 6, y - 30);
      g.lineTo(x + s * 19, y - 14);
      g.lineTo(x + s * 11, y - 1);
      g.stroke();
    };
    g.strokeStyle = 'rgba(255,220,130,0.55)';
    g.lineWidth = 9 + cracks * 2;
    path();
    g.strokeStyle = '#fff3c4';
    g.lineWidth = 2.5 + cracks;
    path();
  }
}
export function drawMoru(g: Ctx, now: number, bump: number, wave: boolean): void {
  const { x, y } = FORGE.door;
  g.save();
  g.translate(x, y + 5 + bump * 9);
  g.scale(1.45, 1.45);
  if (wave) {
    // 두 팔을 휘저어 부른다
    g.strokeStyle = '#d9a779';
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      const a = -1.1 + Math.sin(now / 70) * 0.5;
      g.beginPath();
      g.moveTo(s * 8, -3);
      g.lineTo(s * (8 + Math.cos(a) * 13), -3 + Math.sin(a) * 13);
      g.stroke();
    }
  }
  drawFigure(g, MORU, { blink: !wave, look: 0 });
  // 수염과 앞치마
  g.fillStyle = '#5b4636';
  g.beginPath();
  g.ellipse(0, -9, 7, 4.5, 0, 0, Math.PI);
  g.fill();
  g.fillStyle = '#3d2f2a';
  g.beginPath();
  g.roundRect(-6, -1, 12, 11, 3);
  g.fill();
  g.restore();
}

/** 여기로 꾀어라 */
function callRing(g: Ctx, x: number, y: number, r: number, now: number): void {
  g.strokeStyle = `rgba(255,190,90,${(0.55 + Math.sin(now / 90) * 0.35).toFixed(2)})`;
  g.lineWidth = 5;
  g.beginPath();
  g.ellipse(x, y, r + 16, (r + 16) * 0.62, 0, 0, TAU);
  g.stroke();
}
/** 쇠받침은 검은 T자, 윗면이 벌겋다. hop: 튀어 오른 높이 */
export function drawAnvil(g: Ctx, now: number, hop: number, call: boolean): void {
  const { x, y, r } = FORGE.anvil;
  shadow(g, x, y + 20, 32);
  if (call) callRing(g, x, y + 12, r, now);
  g.save();
  g.translate(x, y - hop);
  g.fillStyle = '#2b2a30';
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-34, -18);
  g.lineTo(30, -18);
  g.lineTo(34, -12);
  g.quadraticCurveTo(22, 0, 11, 2);
  g.lineTo(13, 13);
  g.lineTo(21, 22);
  g.lineTo(-21, 22);
  g.lineTo(-13, 13);
  g.lineTo(-11, 2);
  g.quadraticCurveTo(-28, -2, -34, -18);
  g.fill();
  g.stroke();
  const k = 0.75 + Math.sin(now / 260) * 0.2;
  g.fillStyle = `rgba(255,110,50,${k.toFixed(2)})`;
  g.beginPath();
  g.roundRect(-29, -20, 58, 7, 3);
  g.fill();
  g.fillStyle = 'rgba(255,220,150,0.6)';
  g.fillRect(-20, -19, 34, 2);
  g.restore();
}
export function drawHearth(g: Ctx, now: number, call = false): void {
  const { x, y, r } = FORGE.fire;
  if (call) callRing(g, x, y + 6, r, now);
  shadow(g, x, y + 14, r + 2);
  disc(g, x, y, r + 2, INK);
  disc(g, x, y, r - 1, '#5d5560');
  for (const [i, c] of ['#d9480f', '#ff922b', '#ffe066'].entries())
    disc(g, x, y, (r - 6 - i * 6) * (0.92 + Math.sin(now / (170 + i * 40) + i) * 0.09), c);
  disc(g, x, y, r + 16, 'rgba(255,140,60,0.12)');
}
export function drawTub(g: Ctx, tipped: boolean): void {
  const { x, y, r } = FORGE.tub;
  if (tipped) {
    g.save();
    g.translate(x + 8, y + 4);
    g.rotate(1.35);
    g.fillStyle = '#7a5230';
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(-15, -17, 30, 32, 6);
    g.fill();
    g.stroke();
    g.restore();
    return;
  }
  shadow(g, x, y + 14, r);
  disc(g, x, y, r + 1, INK);
  disc(g, x, y, r - 2, '#8a5f38');
  disc(g, x, y, r - 6, '#4aa3d8');
  disc(g, x - 5, y - 5, 5, 'rgba(255,255,255,0.5)');
}
export function drawPuddle(g: Ctx, left: number, now: number): void {
  if (left <= 0) return;
  g.globalAlpha = Math.min(0.55, left / 1500);
  g.fillStyle = '#5fb6e6';
  for (const [x, y, w] of [
    [250, 190, 70],
    [160, 230, 62],
    [230, 280, 66],
    [120, 330, 58],
    [220, 380, 64],
  ] as const) {
    g.beginPath();
    g.ellipse(x, y, w, w * 0.42, Math.sin(now / 900 + x) * 0.05, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}
export function drawShelf(g: Ctx, tipped: boolean): void {
  const { x, y, r } = FORGE.rack;
  g.save();
  g.translate(x, y);
  if (tipped) g.rotate(-1.2);
  else shadow(g, 0, 18, r);
  g.fillStyle = '#6b4527';
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(-r, -16, r * 2, 32, 4);
  g.fill();
  g.stroke();
  g.fillStyle = '#3d2818';
  g.fillRect(-r + 4, -1, r * 2 - 8, 3);
  if (!tipped)
    for (let i = 0; i < 5; i++) {
      g.save();
      g.translate(-18 + i * 9, -4);
      g.rotate(-Math.PI / 2);
      g.scale(0.7, 0.7);
      tool(g, i);
      g.restore();
    }
  g.restore();
}
/** 망치·집게·정 */
function tool(g: Ctx, i: number): void {
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-11, 0);
  g.lineTo(9, 0);
  g.stroke();
  g.strokeStyle = i % 3 === 0 ? '#a9713f' : '#aeb6c0';
  g.lineWidth = 3;
  g.stroke();
  if (i % 3 === 0) {
    g.fillStyle = '#8f98a3';
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(6, -8, 8, 16, 2);
    g.fill();
    g.stroke();
  } else if (i % 3 === 1) {
    g.strokeStyle = '#aeb6c0';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(12, 0, 5, 0.6, TAU - 0.6);
    g.stroke();
  }
}
export function drawTool(g: Ctx, t: Tool): void {
  shadow(g, t.x, t.y + 5, 9);
  if (t.foul) disc(g, t.x, t.y, 13, 'rgba(255,90,74,0.4)');
  g.save();
  g.translate(t.x, t.y);
  g.rotate(t.spin * 5);
  tool(g, t.id);
  g.restore();
}

/** 덤벼 올 길: 붉은 띠가 차오른다 */
export function drawPath(g: Ctx, s: Smithy, q: number): void {
  const { soul } = s;
  const w = s.kind === 'tongue' ? 11 : 17;
  g.save();
  g.beginPath();
  g.rect(FORGE.left, FORGE.top, FORGE.right - FORGE.left, FORGE.bottom - FORGE.top);
  g.clip();
  g.translate(soul.x, soul.y);
  g.rotate(soul.dir);
  g.fillStyle = 'rgba(255,90,74,0.22)';
  g.fillRect(0, -w, 420, w * 2);
  g.fillStyle = 'rgba(255,90,74,0.38)';
  g.fillRect(0, -w * q, 420, w * 2 * q);
  g.restore();
}

/** 내 손의 망치. k: 모은 정도 */
export function drawHammer(
  g: Ctx,
  dir: number,
  swing: number | null,
  k: number,
  heavy: boolean,
): void {
  g.save();
  const left = Math.cos(dir) < 0 ? -1 : 1;
  const turn = swing === null ? -0.7 - k * 1.2 : -2 + swing * 2.7;
  g.translate(9 * left, -2);
  g.scale(left, 1);
  g.rotate(turn);
  const big = heavy || k > 0.95 ? 1.35 : 1;
  g.scale(big, big);
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-3, 0);
  g.lineTo(21, 0);
  g.stroke();
  g.strokeStyle = '#a9713f';
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = k > 0.95 ? '#ffe066' : '#9aa4b0';
  g.strokeStyle = INK;
  g.lineWidth = 2.4;
  g.beginPath();
  g.roundRect(17, -11, 12, 22, 3);
  g.fill();
  g.stroke();
  g.restore();
}

/** 말풍선. 꼬리는 아래의 (x, y) 쪽 */
export function talk(g: Ctx, text: string, x: number, y: number, size = 15): void {
  g.font = `800 ${size}px system-ui, sans-serif`;
  const w = g.measureText(text).width + 20;
  const at = Math.max(FORGE.left + w / 2 - 8, Math.min(FORGE.right - w / 2 + 8, x));
  g.fillStyle = '#fff6e0';
  g.strokeStyle = '#3b2a1e';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x - 6, y - 12);
  g.lineTo(x, y);
  g.lineTo(x + 6, y - 12);
  g.stroke();
  g.beginPath();
  g.roundRect(at - w / 2, y - 12 - size * 1.9, w, size * 1.9, 11);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x - 5, y - 14);
  g.lineTo(x, y - 1);
  g.lineTo(x + 5, y - 14);
  g.fill();
  textAt(g, text, at, y - 11.5 - size * 0.95, size, '#3b2a1e', false);
}
export const alarm = (g: Ctx, x: number, y: number, now: number): void =>
  textAt(g, '!', x, y + Math.sin(now / 60) * 2, 34, RED);

/** 졌을 때: 넋이 지붕에 앉아 혀를 내민다 */
export function drawRoof(
  g: Ctx,
  w: number,
  h: number,
  ms: number,
  now: number,
  kind: SoulId,
): void {
  g.fillStyle = '#243250';
  g.fillRect(0, 0, w, h);
  disc(g, w * 0.78, h * 0.16, 26, '#ffeec2');
  const ground = h * 0.74;
  g.fillStyle = '#3d5a3a';
  g.fillRect(0, ground, w, h - ground);
  const house = (x: number, k: number, wall: string) => {
    g.fillStyle = wall;
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.beginPath();
    g.rect(x - 48 * k, ground - 56 * k, 96 * k, 58 * k);
    g.fill();
    g.stroke();
    g.fillStyle = '#6b5030';
    g.beginPath();
    g.moveTo(x - 66 * k, ground - 52 * k);
    g.quadraticCurveTo(x, ground - 124 * k, x + 66 * k, ground - 52 * k);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#ffd98a';
    g.fillRect(x - 26 * k, ground - 38 * k, 18 * k, 16 * k);
  };
  house(w / 2 - 150, 0.8, '#8d7a62');
  house(w / 2 + 156, 0.85, '#97866d');
  house(w / 2, 1.2, '#a58f70');
  const RUN = 1900;
  const mad: GhostLook = {
    kind,
    tall: 1,
    dir: 0,
    mood: 'puff',
    burning: false,
    shiver: 0,
    fast: true,
    hit: 1e9,
  };
  if (ms < RUN) {
    // 마을을 한 바퀴: 왼쪽으로 나갔다 오른쪽에서 뛰어든다
    const q = ms / RUN;
    const back = q < 0.45;
    const k = back ? q / 0.45 : (q - 0.45) / 0.55;
    const x = back ? w / 2 - k * (w / 2 + 60) : w + 50 - k * (w / 2 + 50);
    const y = back
      ? ground - 6 - Math.abs(Math.sin(k * 9)) * 24
      : ground - 6 - Math.sin((k * Math.PI) / 2) * 128;
    drawGhost(g, x, y, now, { ...mad, dir: Math.PI });
    return;
  }
  const y = ground - 128 + Math.sin(now / 160) * 2;
  drawGhost(g, w / 2, y, now, { ...mad, fast: false });
  // 메롱
  tongue(g, w / 2 + (kind === 'tusk' ? 16 : 13), y + 11, 17 + Math.sin(now / 90) * 4);
}

/** 무기의 몸. 불룩거리는 자리 셋(SPOTS)이 저마다 가장자리에 온다 */
function ironBody(g: Ctx, hand: HandId): void {
  g.beginPath();
  if (hand === 'spear') {
    g.moveTo(112, 300);
    g.quadraticCurveTo(130, 262, 184, 260);
    g.quadraticCurveTo(262, 262, 324, 300);
    g.quadraticCurveTo(262, 338, 184, 340);
    g.quadraticCurveTo(130, 338, 112, 300);
  } else if (hand === 'club') {
    g.moveTo(104, 280);
    g.quadraticCurveTo(140, 262, 190, 260);
    g.lineTo(270, 254);
    g.quadraticCurveTo(312, 258, 314, 300);
    g.quadraticCurveTo(312, 342, 270, 346);
    g.lineTo(190, 340);
    g.quadraticCurveTo(140, 338, 104, 320);
  } else {
    g.moveTo(92, 262);
    g.lineTo(268, 262);
    g.quadraticCurveTo(300, 270, 320, 300);
    g.quadraticCurveTo(290, 330, 262, 338);
    g.lineTo(92, 338);
  }
  g.closePath();
  g.fill();
  g.stroke();
}
function grip(g: Ctx, hand: HandId): void {
  g.strokeStyle = INK;
  g.lineWidth = 4;
  const bar = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
    g.stroke();
  };
  if (hand === 'sword') {
    bar(78, 246, 16, 108, 6, '#c98a2b');
    bar(34, 284, 46, 32, 8, '#5b3a24');
  } else if (hand === 'spear') {
    bar(-20, 289, 124, 22, 4, '#a9713f');
    bar(100, 280, 18, 40, 5, '#c98a2b');
  } else {
    bar(24, 285, 82, 30, 8, '#5b3a24');
    bar(16, 279, 14, 42, 6, '#c98a2b');
  }
}
/** 가로로 누운 무기. 넋이 속에서 불룩거린다. 가운데가 (180, 300), 길이 280 */
export function drawKnead(
  g: Ctx,
  k: Knead,
  now: number,
  done: number,
  key: string | null,
  hand: HandId = 'sword',
): void {
  const bulge = SPOTS[k.spot]!;
  const old = SPOTS[k.from]!;
  const q = Math.min(1, (k.t - k.at) / KNEAD.move);
  const at = { x: old.x + (bulge.x - old.x) * q, y: old.y + (bulge.y - old.y) * q };
  const glow = Math.min(1, k.done / KNEAD.need + done);
  const mix = (a: number, b: number) => Math.round(a + (b - a) * glow);
  const iron = `rgb(${mix(214, 255)},${mix(104, 255)},${mix(58, 250)})`;
  disc(g, 180, 300, 150, `rgba(255,140,60,${(0.16 + glow * 0.12).toFixed(2)})`);
  if (done <= 0) {
    const r = KNEAD.r * (0.82 + Math.sin(now / 110) * 0.08) * (0.7 + q * 0.3);
    disc(g, at.x, at.y, r + 3.5, INK);
    disc(g, at.x, at.y, r, iron);
  }
  // 칼몸
  g.fillStyle = iron;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  ironBody(g, hand);
  if (done <= 0) {
    // 몸 안의 불룩과 그 속의 얼굴
    const r = KNEAD.r * (0.82 + Math.sin(now / 110) * 0.08) * (0.7 + q * 0.3);
    disc(g, at.x, at.y, r, iron);
    disc(g, at.x - 5, at.y - 7, r * 0.45, 'rgba(255,255,255,0.35)');
    g.strokeStyle = '#7a1f0a';
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(at.x + s * 10, at.y - 6);
      g.lineTo(at.x + s * 4, at.y - 2);
      g.stroke();
      disc(g, at.x + s * 6, at.y + 2, 2, '#7a1f0a');
    }
    if (k.pushed && k.t - k.pushed.at < 260) {
      // 누른 자리는 쑥 들어가 있다
      const p = SPOTS[k.pushed.spot]!;
      const w = 1 - (k.t - k.pushed.at) / 260;
      g.fillStyle = `rgba(90,20,8,${(0.6 * w).toFixed(2)})`;
      g.beginPath();
      g.ellipse(p.x, p.y, 24 * w + 5, 13 * w + 3, 0, 0, TAU);
      g.fill();
    }
    if (key && q >= 1) {
      disc(g, at.x, at.y - r - 21, 14, '#2a2632');
      textAt(g, key, at.x, at.y - r - 20, 17, '#ffffff', false);
    }
  }
  grip(g, hand);
  if (done > 0) {
    // 칼등에 눈이 떴다 감긴다
    const eye = done < 0.25 ? done / 0.25 : done < 0.75 ? 1 : (1 - done) / 0.25;
    for (const x of [214, 246]) {
      g.fillStyle = '#ffffff';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(x, 292, 12, Math.max(0.5, 11 * eye), 0, 0, TAU);
      g.fill();
      g.stroke();
      if (eye > 0.4) disc(g, x + 2, 293, 5, '#1c7ab0');
      g.beginPath();
      const s = x < 230 ? 1 : -1;
      g.moveTo(x - 12, 292 - 13 * eye - s * 4);
      g.lineTo(x + 12, 292 - 13 * eye + s * 4);
      g.stroke();
    }
  }
}
export const tallOf = (flat: number): number => TALL[Math.min(3, flat)]!;
