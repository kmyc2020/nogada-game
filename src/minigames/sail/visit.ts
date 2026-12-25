/** 섬에 내린 뒤(M9-60a): 주민의 말 → 짧은 놀이(누르기·따라 하기·수수께끼·던지기) → 맞바꾸기. 360×640 자리에서 셈한다 */
import type { IsleWords } from '../../ui/sailText';
import type { IsleDef } from '../../data/sail';
import { cue, type Cue } from '../../audio/cue';
import { isCalm } from '../../gfx/comfort';
import { drawFigure, type Ctx } from '../../gfx/figure';
import { createRng } from '../../core/rng';
import { disc, emojiAt, textAt } from '../duel/draw';
import type { InputFrame, StageView } from '../engine/types';
import { drawCover, drawIsle, topHat } from './art';

export interface Thing {
  emoji: string;
  name: string;
  qty: number;
}
export interface PlanIsle {
  def: IsleDef;
  words: IsleWords;
  open: boolean;
  won: boolean;
  gift: Thing | null;
  /** 오늘 귀한 것. why = 지금 못 바꾸는 까닭 */
  deal: { want: Thing; give: Thing; why: string | null } | null;
}
interface Spot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}
interface Hooks {
  label(key: string): string;
  win(): void;
  trade(): boolean;
  leave(): void;
}

const SKY: Record<string, [string, string]> = {
  'isle.gull': ['#8ecbe8', '#e3f4f7'],
  'isle.echo': ['#b7a8dc', '#f3e6ef'],
  'isle.jar': ['#f2c98a', '#fdf0d5'],
  'isle.cat': ['#f7b98e', '#fdeed8'],
  'isle.light': ['#55689c', '#e6b9a8'],
  'isle.flower': ['#9ad7e6', '#fbe6ee'],
  'isle.turtle': ['#7fcfc6', '#e6f7ee'],
  'isle.pebble': ['#a6bccb', '#eef0ec'],
  'isle.totem': ['#a3cf9b', '#f5f3d3'],
  'isle.octopus': ['#7f8fd0', '#f0dcf1'],
};
/** 눌러 노는 앞마당의 빛깔 */
const YARD: Record<string, string> = {
  'isle.gull': '#a7a199',
  'isle.echo': '#a4c27c',
  'isle.jar': '#dcc391',
  'isle.cat': '#ecd9ae',
  'isle.light': '#bdb6a6',
  'isle.flower': '#9fcf77',
  'isle.turtle': '#5f7f42',
  'isle.octopus': '#ecd6ab',
};
/** 섬에 서 있는 사람과 짐승. 없는 곳은 섬이 곧 말하는 이다 */
const HOSTS: Record<string, (g: Ctx) => void> = {
  'isle.jar': (g) => drawFigure(g, { shirt: '#8a5636', hat: 'scarf', beard: true }),
  'isle.light': (g) =>
    drawFigure(g, { shirt: '#3d5a80', hat: 'straw', beard: true }, { blink: true }),
  'isle.pebble': (g) => drawFigure(g, { shirt: '#7d8a5c', hat: 'straw' }, { look: -1 }),
  'isle.flower': (g) => emojiAt(g, '🦌', 0, -8, 40),
};
const PAD_CUES: Cue[] = ['tap', 'item', 'good', 'bell'];
const PAD_COLORS = ['#8f8aa0', '#c98b6b', '#6f9fb5', '#a9b06a'];
const LAMP_COLORS = ['#ff8787', '#ffd43b', '#69db7c', '#74c0fc'];
const FLOOR = 470;
/** 가장 센 힘. 장승 머리 위로 넉넉히 넘긴다 */
const MAX_THROW = 720;
const HAT_AT = { x: 276, y: 262 };

export class Visit {
  private now = 0;
  private step: 'hello' | 'play' | 'end' = 'hello';
  private page = 0;
  private oops = 0;
  private words = '';
  private won: boolean;
  private traded = false;
  /** 글쇠로 고르는 손가락 */
  private hand = { x: 180, y: 470 };
  private keys = false;
  private covers: { x: number; y: number; on: boolean; up: boolean }[] = [];
  private tune: number[] = [];
  private heard = 0;
  private toneAt = 0;
  private lit = -1;
  private litUntil = 0;
  private asked = 0;
  private aim: { x: number; y: number } | null = null;
  private from: { id: number; x: number; y: number } | null = null;
  private power = { a: -0.5, v: 420 };
  private shot: { x: number; y: number; vx: number; vy: number; n: number } | null = null;
  private rings: { x: number; at: number }[] = [];
  private best = 0;
  private fresh = 0;
  private view: StageView = { width: 360, height: 640 };
  private readonly rng;

  constructor(
    readonly isle: PlanIsle,
    /** 이번에 처음 닿았으면 받은 것 */
    private readonly gift: string | null,
    seed: string,
    private readonly hooks: Hooks,
  ) {
    this.won = isle.won;
    this.rng = createRng(seed, 'sail', isle.def.id);
  }

  private get hello() {
    const { words, won } = this.isle;
    return won ? [words.back] : words.hello;
  }
  private get riddle() {
    return this.isle.words.riddles?.[this.asked];
  }

  private begin() {
    const { play, id } = this.isle.def;
    this.step = 'play';
    this.words = '';
    this.asked = 0;
    this.shot = null;
    this.best = 0;
    if (play === 'poke') {
      const all = id === 'isle.flower';
      const on = Array.from({ length: 8 }, (_, i) => ({ i, k: this.rng.range(0, 1) }))
        .sort((a, b) => a.k - b.k)
        .slice(0, all ? 8 : 5)
        .map((x) => x.i);
      this.covers = Array.from({ length: 8 }, (_, i) => ({
        x: 54 + (i % 4) * 84 + (i > 3 ? 8 : -6),
        y: (i > 3 ? 494 : 422) + (i % 2) * 10,
        on: on.includes(i),
        up: false,
      }));
    }
    if (play === 'echo') {
      this.tune = [0, 1, 2].map(() => this.rng.int(0, 3));
      this.sing();
    }
  }
  private sing() {
    this.heard = -1;
    this.toneAt = this.now + 700;
    this.fresh = 0;
  }
  private done() {
    this.step = 'end';
    this.words = this.isle.words.win;
    this.won = true;
    this.hooks.win();
    cue('great');
  }
  private miss() {
    const { oops } = this.isle.words;
    this.words = oops[this.oops++ % oops.length]!;
  }
  private light(i: number) {
    this.lit = i;
    this.litUntil = this.now + 380;
    cue(PAD_CUES[i]!);
  }

  private spots(): Spot[] {
    const { play } = this.isle.def;
    const out: Spot[] = [];
    if (this.step === 'hello') return [{ id: 'next', x: 0, y: 0, w: 360, h: 640 }];
    if (this.step === 'play') {
      if (play === 'poke')
        this.covers.forEach((c, i) => {
          if (!c.up) out.push({ id: `cover-${i}`, x: c.x - 40, y: c.y - 34, w: 80, h: 68 });
        });
      if (play === 'echo' && this.heard >= 0)
        for (let i = 0; i < 4; i++)
          out.push({ id: `pad-${i}`, x: 12 + i * 85, y: 412, w: 81, h: 118 });
      if (play === 'riddle')
        this.riddle!.picks.forEach((label, i) =>
          out.push({ id: `pick-${i}`, x: 60, y: 392 + i * 54, w: 240, h: 48, label }),
        );
      out.push({
        id: 'leave',
        x: 120,
        y: 578,
        w: 120,
        h: 46,
        label: `⛵ ${this.hooks.label('boat')}`,
      });
      return out;
    }
    const { deal } = this.isle;
    if (deal && !deal.why && !this.traded)
      out.push({
        id: 'trade',
        x: 70,
        y: 508,
        w: 220,
        h: 48,
        label: `🤝 ${this.hooks.label('trade')}`,
      });
    out.push(
      { id: 'again', x: 36, y: 576, w: 138, h: 48, label: `🔁 ${this.hooks.label('again')}` },
      { id: 'leave', x: 186, y: 576, w: 138, h: 48, label: `⛵ ${this.hooks.label('boat')}` },
    );
    return out;
  }

  private press(id: string) {
    const [kind, n] = id.split('-');
    const i = Number(n);
    if (kind === 'leave') return this.hooks.leave();
    if (kind === 'again') return this.begin();
    if (kind === 'trade') {
      if (this.hooks.trade()) {
        this.traded = true;
        this.words = this.hooks.label('traded');
        cue('coin');
      }
      return;
    }
    if (kind === 'next') {
      cue('tap');
      if (++this.page >= this.hello.length) this.begin();
      return;
    }
    if (kind === 'cover') {
      const c = this.covers[i]!;
      c.up = true;
      cue(c.on ? 'item' : 'no');
      if (!c.on) this.miss();
      else if (this.covers.every((x) => x.up || !x.on)) this.done();
      return;
    }
    if (kind === 'pad') {
      this.light(i);
      if (this.tune[this.heard] !== i) {
        this.miss();
        cue('no');
        return this.sing();
      }
      if (++this.heard < this.tune.length) return;
      if (this.tune.length >= 5) return this.done();
      this.tune.push(this.rng.int(0, 3));
      this.words = '';
      return this.sing();
    }
    if (kind === 'pick') {
      if (i !== this.riddle!.answer) {
        cue('no');
        return this.miss();
      }
      cue('good');
      this.words = '';
      if (++this.asked >= this.isle.words.riddles!.length) {
        this.asked = 0;
        this.done();
      }
    }
  }

  update(dtMs: number, input: InputFrame) {
    this.now += dtMs;
    const { pad } = input;
    if (!pad || this.now < 250) return;
    if (this.step === 'play' && this.isle.def.play === 'echo' && this.heard < 0) {
      if (this.now >= this.toneAt) {
        if (this.fresh < this.tune.length) {
          this.light(this.tune[this.fresh++]!);
          this.toneAt = this.now + 620;
        } else this.heard = 0;
      }
    }
    if (this.now > this.litUntil) this.lit = -1;
    const k = this.scale();
    const at = (p: { x: number; y: number }) => ({ x: (p.x - k.x) / k.s, y: (p.y - k.y) / k.s });
    const spots = this.spots();
    const hit = (x: number, y: number) =>
      spots.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    const toss = this.step === 'play' && this.isle.def.play === 'toss';
    for (const p of pad.pressed) {
      this.keys = false;
      const q = at({ x: p.startX, y: p.startY });
      const b = hit(q.x, q.y);
      if (b) return this.press(b.id);
      if (toss && !this.shot) this.from = { id: p.id, ...q };
    }
    if (toss) this.throwing(dtMs / 1000, pad, at);
    const step = (a: 'left' | 'up', b: 'right' | 'down') =>
      (pad.keys.has(b) ? 1 : 0) - (pad.keys.has(a) ? 1 : 0);
    const [dx, dy] = [step('left', 'right'), step('up', 'down')];
    if (dx || dy) this.keys = true;
    if (toss && !this.shot) {
      this.power.a = Math.max(-1.4, Math.min(0.1, this.power.a + (dy * dtMs) / 1400));
      this.power.v = Math.max(160, Math.min(MAX_THROW, this.power.v + (dx * dtMs) / 3.5));
    } else {
      this.hand.x = Math.max(10, Math.min(350, this.hand.x + dx * dtMs * 0.28));
      this.hand.y = Math.max(300, Math.min(615, this.hand.y + dy * dtMs * 0.28));
    }
    for (const key of pad.keyPressed) {
      if (key === 'item') return this.press('leave');
      if (key !== 'attack') continue;
      this.keys = true;
      if (toss) {
        if (!this.shot) this.launch(this.power.a, this.power.v);
        continue;
      }
      const b = hit(this.hand.x, this.hand.y);
      if (b) return this.press(b.id);
    }
  }

  private launch(a: number, v: number) {
    this.shot = { x: 64, y: 432, vx: Math.cos(a) * v, vy: Math.sin(a) * v, n: 0 };
    this.rings = [];
    this.words = '';
    cue('throw');
  }
  private throwing(
    dt: number,
    pad: NonNullable<InputFrame['pad']>,
    at: (p: { x: number; y: number }) => { x: number; y: number },
  ) {
    const { from } = this;
    if (from) {
      const p = pad.pointers.find((x) => x.id === from.id);
      if (p) {
        const q = at(p);
        this.aim = { x: from.x - q.x, y: from.y - q.y };
        const d = Math.hypot(this.aim.x, this.aim.y);
        this.power = {
          a: Math.max(-1.4, Math.min(0.1, Math.atan2(this.aim.y, Math.max(1, this.aim.x)))),
          v: Math.min(MAX_THROW, d * 4.6),
        };
      } else {
        this.from = this.aim = null;
        if (this.power.v > 120) this.launch(this.power.a, this.power.v);
        this.power.v = Math.max(160, this.power.v);
      }
    }
    const s = this.shot;
    if (!s) return;
    const skip = this.isle.def.id === 'isle.pebble';
    const was = s.y;
    s.vy += 640 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (!skip) {
      if (s.vy > 0 && was <= HAT_AT.y && s.y >= HAT_AT.y && Math.abs(s.x - HAT_AT.x) < 34) {
        this.shot = null;
        return this.done();
      }
      if (s.y < FLOOR && s.x < 420) return;
      cue('splash');
      this.shot = null;
      return this.miss();
    }
    if (s.y < FLOOR || s.vy < 0) return;
    this.rings.push({ x: s.x, at: this.now });
    if (s.vx > 90 && s.vy < s.vx * 0.58) {
      s.n++;
      s.y = FLOOR;
      s.vy *= -0.66;
      s.vx *= 0.84;
      cue('nibble');
      return;
    }
    cue('splash');
    this.best = s.n;
    this.shot = null;
    if (s.n >= 7) this.done();
    else this.miss();
  }

  private scale() {
    const { width: w, height: h } = this.view;
    const s = Math.min(w / 360, h / 640, 1.7);
    return { s, x: (w - 360 * s) / 2, y: (h - 640 * s) / 2 };
  }

  // ── 그림 ────────────────────────────────────────────

  render(g: Ctx, view: StageView) {
    this.view = view;
    const { def } = this.isle;
    const { now } = this;
    const calm = isCalm();
    const k = this.scale();
    const { width: w, height: h } = view;
    const sea = k.y + 372 * k.s;
    const [top, low] = SKY[def.id]!;
    const sky = g.createLinearGradient(0, 0, 0, sea);
    sky.addColorStop(0, top);
    sky.addColorStop(1, low);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, sea);
    g.fillStyle = '#4fa3c4';
    g.fillRect(0, sea, w, h - sea);
    g.fillStyle = 'rgba(255,255,255,0.3)';
    for (let i = 0; i < 26; i++) {
      const x = ((i * 137 + (calm ? 0 : now / 60)) % (w + 80)) - 40;
      g.fillRect(x, sea + 8 + ((i * 53) % (h - sea)), 26, 2.5);
    }
    g.save();
    g.translate(k.x, k.y);
    g.scale(k.s, k.s);
    const play = this.step === 'play' ? def.play : null;
    const pebble = play === 'toss' && def.id === 'isle.pebble';
    // 던지는 놀이만 아니면 섬이 한가운데 크게 선다
    g.save();
    if (play === 'toss') {
      g.translate(pebble ? 40 : 324, pebble ? 470 : 402);
      g.scale(pebble ? 0.7 : 1.34, pebble ? 0.7 : 1.34);
    } else {
      g.translate(180, 372);
      g.scale(1.42, 1.42);
    }
    drawIsle(g, def.id, { now: calm ? 0 : now, won: this.won, lit: this.lit });
    g.restore();
    const yard = YARD[def.id];
    if (yard) {
      // 화면이 넓어도 끝까지 이어진다
      const side = k.x / k.s;
      const line = (up: number) => {
        g.beginPath();
        g.moveTo(-side, 700);
        for (let x = -side; x <= 360 + side + 30; x += 30)
          g.lineTo(x, 392 + up + Math.sin(x / 38) * 4);
        g.lineTo(360 + side + 30, 700);
        g.fill();
      };
      g.fillStyle = 'rgba(255,255,255,0.7)';
      line(-6);
      g.fillStyle = yard;
      line(0);
    }
    const host = HOSTS[def.id];
    if (host) {
      g.save();
      g.translate(pebble ? 28 : 308, pebble ? 430 : 368);
      g.scale(1.7, 1.7);
      host(g);
      g.restore();
    }
    if (play === 'poke') this.drawPoke(g);
    if (play === 'echo') this.drawEcho(g);
    if (play === 'toss') this.drawToss(g);
    if (this.step === 'end') this.drawDeal(g);
    this.bubble(g);
    for (const b of this.spots()) if (b.label) button(g, b, this.keys && this.over(b));
    if (this.keys && this.step !== 'hello' && play !== 'toss') {
      g.fillStyle = '#2b2b33';
      emojiAt(g, '👆', this.hand.x, this.hand.y + 14, 30);
    }
    if (this.gift && now < 4200) {
      g.globalAlpha = Math.min(1, (4200 - now) / 600);
      const y = 226 - Math.min(26, now / 60);
      g.font = '800 19px system-ui, sans-serif';
      const wide = g.measureText(this.gift).width + 36;
      g.fillStyle = '#ebfbee';
      g.beginPath();
      g.roundRect(180 - wide / 2, y - 19, wide, 38, 19);
      g.fill();
      textAt(g, this.gift, 180, y + 1, 19, '#2b8a3e', false);
      g.globalAlpha = 1;
    }
    g.restore();
  }
  private over(b: Spot) {
    const { x, y } = this.hand;
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  private bubble(g: Ctx) {
    const { def, words } = this.isle;
    let str = this.words;
    if (this.step === 'hello') str = this.hello[this.page] ?? '';
    else if (!str && this.step === 'play')
      str =
        this.riddle?.ask ??
        (def.play === 'echo' && this.heard < 0 ? this.hooks.label('listen') : words.task);
    g.font = '700 16px system-ui, sans-serif';
    // 틀린 말을 들은 뒤에도 물음은 보이게 함께 적는다
    if (this.step === 'play' && this.riddle && this.words) str += `\n${this.riddle.ask}`;
    const lines = str.split('\n').flatMap((s) => wrap(g, s, 290));
    const h = lines.length * 23 + 44 + (this.step === 'hello' ? 18 : 0);
    g.fillStyle = 'rgba(255,253,246,0.96)';
    g.strokeStyle = '#6b4a30';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(18, 16, 324, h, 16);
    g.fill();
    g.stroke();
    textAt(g, `${def.emoji} ${def.name}`, 180, 36, 15, '#a0522d', false);
    lines.forEach((s, i) => textAt(g, s, 180, 62 + i * 23, 16, '#3a2c22', false));
    if (this.step === 'hello')
      textAt(g, this.hooks.label('next'), 180, h + 2, 13, '#8a6f58', false);
  }

  private drawPoke(g: Ctx) {
    const { id } = this.isle.def;
    this.covers.forEach((c, i) => {
      g.save();
      g.translate(c.x, c.y);
      drawCover(g, id, i, { on: c.on, up: c.up, now: isCalm() ? 0 : this.now });
      g.restore();
    });
  }
  private drawEcho(g: Ctx) {
    const lamp = this.isle.def.id === 'isle.light';
    for (let i = 0; i < 4; i++) {
      const on = this.lit === i;
      const x = 52 + i * 85;
      g.save();
      g.translate(x, 474);
      if (on) g.scale(1.12, 1.12);
      if (lamp) {
        if (on) disc(g, 0, 0, 46, 'rgba(255,240,170,0.75)');
        g.fillStyle = '#4a3b4f';
        g.fillRect(-26, -38, 52, 8);
        g.fillRect(-26, 30, 52, 10);
        g.globalAlpha = on ? 1 : 0.42;
        g.fillStyle = LAMP_COLORS[i]!;
        g.beginPath();
        g.roundRect(-22, -30, 44, 60, 12);
        g.fill();
        g.globalAlpha = 1;
      } else {
        g.fillStyle = PAD_COLORS[i]!;
        g.beginPath();
        g.moveTo(-36, 44);
        g.bezierCurveTo(-40, -58 - (i % 2) * 14, 34, -62, 36, 44);
        g.fill();
        disc(g, -11, -12, 4, '#3a2c22');
        disc(g, 11, -12, 4, '#3a2c22');
        g.fillStyle = '#4a2f2a';
        g.beginPath();
        g.ellipse(0, 12, on ? 13 : 8, on ? 15 : 3, 0, 0, 7);
        g.fill();
        if (on) emojiAt(g, '🎵', 20, -56, 22);
      }
      g.restore();
    }
    for (let i = 0; i < this.tune.length; i++)
      disc(
        g,
        180 + (i - (this.tune.length - 1) / 2) * 20,
        550,
        6,
        i < this.heard ? '#ffd43b' : 'rgba(255,255,255,0.55)',
      );
  }
  private drawToss(g: Ctx) {
    const skip = this.isle.def.id === 'isle.pebble';
    for (const r of this.rings) {
      const q = (this.now - r.at) / 1200;
      if (q > 1) continue;
      g.strokeStyle = `rgba(255,255,255,${(1 - q).toFixed(2)})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(this.far(r.x), FLOOR + 6, 8 + q * 20, 3 + q * 6, 0, 0, 7);
      g.stroke();
    }
    const item = (x: number, y: number, a: number) => {
      if (!skip) return topHat(g, x, y, a);
      g.fillStyle = '#59636b';
      g.beginPath();
      g.ellipse(x, y, 11, 5, 0, 0, 7);
      g.fill();
    };
    const s = this.shot;
    if (s) {
      item(skip ? this.far(s.x) : s.x, s.y, skip ? 0 : Math.sin(this.now / 90) * 0.5);
      if (skip && s.n > 0) textAt(g, `${s.n}`, this.far(s.x), s.y - 30, 26, '#1c5d8c');
      return;
    }
    const { a, v } = this.power;
    let [x, y] = [64, 432];
    const vx = Math.cos(a) * v;
    let vy = Math.sin(a) * v;
    if (this.aim || this.keys)
      for (let i = 0; i < 14; i++) {
        x += vx * 0.045;
        vy += 640 * 0.045;
        y += vy * 0.045;
        if (y < FLOOR) disc(g, skip ? this.far(x) : x, y, 5 - i * 0.28, 'rgba(255,255,255,0.9)');
      }
    item(64, 432, 0);
    if (this.best > 0)
      textAt(g, `${this.best}${this.hooks.label('skips')}`, 220, 520, 18, '#1c5d8c');
  }
  /** 물수제비는 멀리 가니 줄여서 그린다 */
  private far(x: number) {
    return 64 + (x - 64) * 0.3;
  }
  private drawDeal(g: Ctx) {
    const { deal } = this.isle;
    if (!deal) return;
    g.fillStyle = 'rgba(255,253,246,0.96)';
    g.beginPath();
    g.roundRect(30, 406, 300, 92, 14);
    g.fill();
    textAt(g, this.hooks.label('rare'), 180, 424, 15, '#a0522d', false);
    const one = (t: Thing, x: number) => {
      emojiAt(g, t.emoji, x, 452, 28);
      textAt(g, `${t.name} ×${t.qty}`, x, 480, 14, '#3a2c22', false);
    };
    one(deal.want, 104);
    one(deal.give, 256);
    textAt(g, '➡', 180, 454, 22, '#8a6f58', false);
    const why =
      this.traded || deal.why === 'already-done'
        ? 'tomorrow'
        : deal.why === 'storage-full'
          ? 'full'
          : deal.why
            ? 'fresh'
            : '';
    if (why) textAt(g, this.hooks.label(why), 180, 530, 15, '#ffffff', false);
  }

  inspect() {
    const k = this.scale();
    return {
      isle: this.isle.def.id,
      step: this.step,
      play: this.isle.def.play,
      tune: this.heard < 0 ? null : this.tune.slice(this.heard),
      hits: this.covers.flatMap((c, i) => (c.on && !c.up ? [`cover-${i}`] : [])),
      answer: this.riddle?.answer ?? null,
      spots: this.spots().map((b) => ({
        id: b.id,
        x: k.x + (b.x + b.w / 2) * k.s,
        y: k.y + (b.y + b.h / 2) * k.s,
      })),
      busy: this.shot !== null,
    };
  }
}

function button(g: Ctx, b: Spot, on: boolean) {
  g.fillStyle = on ? '#fff3bf' : '#fffdf6';
  g.strokeStyle = '#a0522d';
  g.lineWidth = on ? 4 : 2.5;
  g.beginPath();
  g.roundRect(b.x, b.y, b.w, b.h, 14);
  g.fill();
  g.stroke();
  textAt(g, b.label!, b.x + b.w / 2, b.y + b.h / 2 + 1, 17, '#5a3420', false);
}
function wrap(g: Ctx, str: string, width: number): string[] {
  const out: string[] = [];
  let row = '';
  for (const word of str.split(' ')) {
    const next = row ? `${row} ${word}` : word;
    if (row && g.measureText(next).width > width) {
      out.push(row);
      row = word;
    } else row = next;
  }
  return [...out, row];
}
