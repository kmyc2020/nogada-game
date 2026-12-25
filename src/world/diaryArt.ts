/**
 * 그림일기 한 장(M9-50a). 마을을 그리는 붓을 그대로 써서 그날의 철·날씨·옷·펫으로 작은 장면을 그린다.
 * 그림만 그리고 게임 상태는 모른다.
 */
import type { HeroWear } from '../core/outfit';
import type { Look, RegionMap } from '../data/schema';
import { drawFigure, HERO, shadow, type Ctx } from '../gfx/figure';
import { drawPet } from '../gfx/pet';
import { drawLord, type LordArt } from '../minigames/lord/fish';
import { drawGround, drawProp, drawWaves, emoji, FONT, noise } from './art';
import { drawFeteAir, type FeteKind } from './fete';
import { drawSky, windOf } from './sky';
import { drawBonfire, drawLamps } from './works';

/** 그림의 크기. 화면에는 이 비율로 늘여 붙인다 */
export const DIARY_W = 240;
export const DIARY_H = 168;

export interface DiaryScene {
  id: string;
  seasonId: string;
  weatherId: string;
  hour: number;
  wear: HeroWear;
  pets: { emoji: string; form: number; rank: number; coat: string | null }[];
  /** 그때의 그것의 그림 문자 */
  thing: string;
  /** 그때의 그 사람 */
  person?: Look | undefined;
  lord?: LordArt | undefined;
  fete?: FeteKind | undefined;
  /** 날짜를 모르는 장은 색이 바랬다 */
  faded: boolean;
}

type Area = RegionMap['areas'][number];
type Prop = RegionMap['props'][number];
const area = (kind: Area['kind'], x: number, y: number, w: number, h: number): Area => ({
  kind,
  x,
  y,
  w,
  h,
});
const at = (kind: Prop['kind'], x: number, y: number): Prop => ({ kind, x, y });

interface Stage {
  areas: Area[];
  props: Prop[];
  theme?: 'cave' | 'mist' | 'night' | undefined;
  /** 주인공이 선 자리와 보는 쪽 */
  me: [number, number, number];
}
const SHORE: Stage = {
  areas: [area('sand', 0, 58, 240, 60), area('sea', 0, 104, 240, 64), area('pier', 92, 84, 34, 60)],
  props: [at('pine', 24, 60), at('pine', 214, 56), at('boat', 196, 142), at('shell', 48, 90)],
  me: [109, 118, 0.8],
};
const TOWN: Stage = {
  areas: [area('hill', 0, 0, 240, 34), area('road', 0, 108, 240, 40)],
  props: [at('tree', 26, 84), at('tree', 216, 88), at('flower', 40, 158), at('flower', 204, 160)],
  me: [92, 134, 0.8],
};
const FIELD: Stage = {
  areas: [area('hill', 0, 0, 240, 34), area('field', 118, 70, 108, 76)],
  props: [at('tree', 24, 78), at('flower', 40, 150), at('bush', 214, 60)],
  me: [92, 126, 0.8],
};
const WOOD: Stage = {
  areas: [area('hill', 0, 0, 240, 40), area('road', 84, 40, 58, 128)],
  props: [
    at('tree', 26, 78),
    at('pine', 60, 62),
    at('pine', 178, 68),
    at('tree', 214, 92),
    at('bamboo', 34, 138),
    at('bush', 200, 146),
  ],
  me: [106, 128, 0.7],
};
const CAVE: Stage = {
  areas: [area('hill', 0, 0, 240, 48), area('road', 30, 96, 180, 46)],
  props: [
    at('spike', 24, 86),
    at('beam', 206, 90),
    at('crystal', 46, 150),
    at('crystal', 186, 154),
    at('spike', 220, 152),
  ],
  theme: 'cave',
  me: [92, 126, 0.8],
};
const PLAZA: Stage = {
  areas: [area('hill', 0, 0, 240, 34), area('plaza', 34, 74, 172, 78)],
  props: [at('tree', 18, 88), at('tree', 224, 90)],
  me: [94, 126, 0.8],
};
const PASS: Stage = {
  areas: [area('hill', 0, 0, 240, 30), area('road', 0, 104, 240, 38)],
  props: [
    at('pine', 28, 84),
    at('pine', 64, 74),
    at('pagoda', 164, 96),
    at('rock', 214, 152),
    at('pine', 212, 82),
  ],
  me: [104, 130, 0.9],
};
const STAGES: Record<string, Stage> = {
  catch: SHORE,
  big: SHORE,
  lord: SHORE,
  note: { ...SHORE, me: [80, 98, 0.8] },
  carry: {
    ...TOWN,
    props: [...TOWN.props, at('crate', 166, 140), at('crate', 188, 144), at('crate', 176, 126)],
  },
  haggle: TOWN,
  quest: TOWN,
  grade: PLAZA,
  dish: PLAZA,
  craft: PLAZA,
  shop: TOWN,
  home: TOWN,
  friend: { ...TOWN, props: [...TOWN.props, at('flower', 132, 160)] },
  birthday: PLAZA,
  fete: PLAZA,
  fair: PLAZA,
  inn: PLAZA,
  exam: PLAZA,
  legend: { ...WOOD, theme: 'mist' },
  harvest: FIELD,
  worker: FIELD,
  mine: CAVE,
  abyss: CAVE,
  path: WOOD,
  boss: WOOD,
  pet: WOOD,
  grown: WOOD,
  travel: PASS,
  watch: { ...PASS, theme: 'night' },
  goblin: { ...WOOD, theme: 'night' },
};
const VEIL: Record<string, number> = { 'weather.fog': 0.3, 'weather.blizzard': 0.35 };
/** 늘 밤인 장 */
const NIGHTS = ['watch', 'goblin'];

function figure(
  g: Ctx,
  look: Look,
  x: number,
  y: number,
  dir: number,
  wear?: HeroWear,
  arms = false,
) {
  shadow(g, x, y + 14, 11);
  g.save();
  g.translate(x, y);
  if (arms) {
    // 번쩍 든 두 팔
    g.strokeStyle = wear?.shirt ?? look.shirt;
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-8, -3);
    g.lineTo(-15, -17);
    g.moveTo(8, -3);
    g.lineTo(15, -17);
    g.stroke();
    g.fillStyle = '#f7d9b9';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * 15, -18, 3, 0, 7);
      g.fill();
    }
  }
  drawFigure(g, look, { look: dir, ...(wear && { wear }) });
  // 웃는 볼과 입
  g.fillStyle = 'rgba(240,120,110,0.55)';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(dir * 2.5 + s * 5, -9.5, 1.7, 0, 7);
    g.fill();
  }
  g.strokeStyle = '#7a3b2a';
  g.lineWidth = 1.2;
  g.beginPath();
  g.arc(dir * 2.5, -10, 2.2, 0.2, Math.PI - 0.2);
  g.stroke();
  g.restore();
}

/** 크레용으로 그은 햇살: 자랑스러운 것 뒤에 */
function shine(g: Ctx, x: number, y: number, r: number) {
  g.strokeStyle = 'rgba(255,226,110,0.9)';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.15;
    const k = r + noise(i, r) * 5;
    g.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    g.lineTo(x + Math.cos(a) * (k + 8), y + Math.sin(a) * (k + 8));
  }
  g.stroke();
}

const post = (g: Ctx, x: number, y: number, w: number, h: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, 3);
  g.fill();
};

/** 지붕이 있는 작은 집 */
function hut(g: Ctx, x: number, y: number, s: DiaryScene, wide = 1) {
  const w = 74 * wide;
  g.fillStyle = 'rgba(60,50,20,0.2)';
  g.beginPath();
  g.ellipse(x, y, w / 2 + 5, 7, 0, 0, 7);
  g.fill();
  post(g, x - w / 2 + 5, y - 36, w - 10, 36, '#f0e2c2');
  post(g, x - 10, y - 26, 20, 26, '#8a5f36');
  g.fillStyle = s.seasonId === 'season.winter' ? '#f4f8fb' : '#5f7a86';
  g.beginPath();
  g.moveTo(x - w / 2 - 6, y - 32);
  g.quadraticCurveTo(x - w / 2 + 8, y - 40, x - w / 2 + 14, y - 60);
  g.lineTo(x + w / 2 - 14, y - 60);
  g.quadraticCurveTo(x + w / 2 - 8, y - 40, x + w / 2 + 6, y - 32);
  g.fill();
  g.strokeStyle = 'rgba(40,40,50,0.28)';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = x - w / 2 + 16; i < x + w / 2 - 10; i += 11) {
    g.moveTo(i, y - 58);
    g.lineTo(i, y - 34);
  }
  g.stroke();
}

/** 갈아 둔 밭 */
function soil(g: Ctx, a: Area) {
  post(g, a.x, a.y, a.w, a.h, '#a37a4a');
  for (let y = a.y + 8; y < a.y + a.h - 4; y += 12) post(g, a.x + 6, y, a.w - 12, 5, '#8a6238');
}

type Extra = (g: Ctx, s: DiaryScene) => void;
const hold: Extra = (g, s) => {
  const [x, y] = STAGES[s.id]!.me;
  shine(g, x, y - 42, 19);
  emoji(g, s.thing, x, y - 42, 28);
};
const guest =
  (x: number, y: number): Extra =>
  (g, s) => {
    if (s.person) figure(g, s.person, x, y, -0.8);
  };
const CREW: Look = { shirt: '#8a6d3b', hat: 'none' };
const CROWD: Look[] = [
  { shirt: '#b5574a', hat: 'none' },
  { shirt: '#5b7f55', hat: 'gat' },
  { shirt: '#c9973f', hat: 'scarf' },
];

/** 사람보다 뒤에 놓이는 것 */
const BEHIND: Record<string, Extra> = {
  haggle(g) {
    post(g, 126, 84, 4, 44, '#7a5434');
    post(g, 200, 84, 4, 44, '#7a5434');
    for (let i = 0; i < 6; i++) post(g, 122 + i * 14, 76, 15, 14, i % 2 ? '#fff6e0' : '#d9604a');
    post(g, 124, 114, 82, 18, '#a9794a');
    ['🐟', '🥬', '🧺', '🍠'].forEach((e, i) => emoji(g, e, 136 + i * 19, 112, 15));
  },
  quest(g) {
    post(g, 136, 92, 5, 42, '#7a5434');
    post(g, 196, 92, 5, 42, '#7a5434');
    post(g, 130, 70, 78, 42, '#a9794a');
    for (const [x, y, r] of [
      [137, 76, -0.05],
      [160, 74, 0.04],
      [184, 77, -0.03],
    ] as const) {
      g.save();
      g.translate(x, y);
      g.rotate(r);
      post(g, 0, 0, 18, 27, '#fffaf0');
      g.fillStyle = '#a99';
      for (let i = 0; i < 4; i++) g.fillRect(3, 5 + i * 5, 12, 1.5);
      g.restore();
    }
    g.strokeStyle = '#d9402f';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(169, 88, 9, 0, 7);
    g.stroke();
  },
  shop(g, s) {
    hut(g, 164, 118, s, 1.15);
    post(g, 138, 60, 52, 16, '#d9a441');
    emoji(g, '🏪', 150, 68, 11);
    g.strokeStyle = '#5a3d1e';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(160, 68);
    g.lineTo(184, 68);
    g.stroke();
  },
  home(g, s) {
    hut(g, 170, 116, s, 1.5);
    hut(g, 126, 124, s, 0.7);
    emoji(g, '🔨', 122, 92, 16);
  },
  grade(g, s) {
    hut(g, 164, 102, s, 1.5);
    CROWD.forEach((l, i) => figure(g, l, 142 + i * 25, 122 + (i % 2) * 6, -0.6));
  },
  exam(g, s) {
    BEHIND.grade!(g, s);
    drawLamps(g, 42, 104, 0, true);
  },
  dish(g) {
    drawBonfire(g, 160, 132, 0, true);
    g.fillStyle = '#3a3532';
    g.beginPath();
    g.ellipse(160, 112, 22, 15, 0, 0, Math.PI);
    g.fill();
    post(g, 136, 108, 48, 5, '#54504c');
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 3;
    g.beginPath();
    for (const x of [150, 161, 172]) {
      g.moveTo(x, 102);
      g.quadraticCurveTo(x + 7, 94, x, 86);
      g.quadraticCurveTo(x - 6, 78, x + 1, 70);
    }
    g.stroke();
  },
  craft(g) {
    drawBonfire(g, 186, 120, 0, true);
    post(g, 134, 118, 34, 9, '#59626b');
    post(g, 143, 126, 16, 14, '#434a52');
    emoji(g, '🔨', 152, 108, 18);
  },
  harvest(g, s) {
    for (let i = 0; i < 9; i++)
      emoji(g, s.thing, 136 + (i % 3) * 34, 86 + Math.floor(i / 3) * 24, 17);
  },
  worker(g) {
    for (let i = 0; i < 6; i++) emoji(g, '🌱', 132 + (i % 3) * 36, 84 + Math.floor(i / 3) * 50, 15);
  },
  fair(g) {
    drawLamps(g, 46, 96, 0, true);
    drawLamps(g, 198, 96, 0, true);
    CROWD.forEach((l, i) => figure(g, l, 88 + i * 30, 72, i - 1));
  },
  inn(g) {
    g.strokeStyle = '#d9b66a';
    g.lineWidth = 7;
    g.beginPath();
    g.ellipse(118, 122, 66, 32, 0, 0, 7);
    g.stroke();
    CROWD.forEach((l, i) => figure(g, l, 88 + i * 30, 70, i - 1));
  },
  watch(g) {
    drawBonfire(g, 152, 134, 0, true);
    CROWD.forEach((l, i) => figure(g, l, 136 + i * 28, 102 - (i % 2) * 5, 0));
  },
  goblin(g) {
    drawLamps(g, 46, 106, 0, true);
    drawLamps(g, 204, 106, 0, true);
    figure(g, { shirt: '#5a4a86', hat: 'horn' }, 152, 124, -0.8);
  },
  abyss(g) {
    g.fillStyle = '#1b2028';
    g.beginPath();
    g.ellipse(166, 114, 36, 22, 0, 0, 7);
    g.fill();
    g.strokeStyle = '#5b6875';
    g.lineWidth = 5;
    g.stroke();
    g.fillStyle = '#ffe27a';
    for (const [x, y] of [
      [156, 110],
      [166, 110],
      [176, 118],
      [183, 118],
    ] as const) {
      g.beginPath();
      g.arc(x, y, 1.8, 0, 7);
      g.fill();
    }
  },
  lord(g, s) {
    // 물 위로 솟구친 큰 몸
    if (s.lord) drawLord(g, s.lord, 178, 98, { size: 92, now: 0, turn: -0.5, flip: true });
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.arc(140 + i * 5, 136 - noise(i, 4) * 22, 1.5 + noise(4, i) * 2.5, 0, 7);
      g.fill();
    }
    g.strokeStyle = '#fffdf4';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(124, 88);
    g.quadraticCurveTo(144, 74, 150, 104);
    g.stroke();
  },
  boss(g, s) {
    // 뻗어 버린 우두머리
    shadow(g, 172, 126, 30);
    g.save();
    g.translate(172, 104);
    g.rotate(Math.PI * 0.86);
    emoji(g, s.thing, 0, 0, 56);
    g.restore();
    emoji(g, '💫', 196, 74, 18);
  },
  travel(g) {
    post(g, 146, 92, 5, 34, '#7a5434');
    g.fillStyle = '#b98a52';
    g.beginPath();
    g.moveTo(128, 76);
    g.lineTo(166, 76);
    g.lineTo(176, 85);
    g.lineTo(166, 94);
    g.lineTo(128, 94);
    g.fill();
  },
  birthday(g) {
    post(g, 114, 126, 30, 8, '#a9794a');
    emoji(g, '🎂', 129, 118, 22);
  },
};
/** 사람보다 앞에 */
const FRONT: Record<string, Extra> = {
  catch: hold,
  big: hold,
  mine: hold,
  harvest: hold,
  craft: hold,
  dish: hold,
  legend: hold,
  carry(g) {
    const [x, y] = STAGES.carry!.me;
    post(g, x - 15, y - 46, 30, 20, '#b98a52');
    post(g, x - 12, y - 62, 24, 17, '#a37440');
    g.fillStyle = '#e8d5a8';
    g.fillRect(x - 2, y - 62, 4, 36);
    emoji(g, '💦', x + 24, y - 28, 13);
  },
  note(g) {
    shine(g, 128, 96, 15);
    emoji(g, '🍾', 128, 96, 22);
    emoji(g, '📜', 80, 56, 24);
  },
  travel(g, s) {
    emoji(g, s.thing, 148, 85, 14);
    emoji(g, '🎒', 90, 132, 13);
  },
  worker: guest(150, 118),
  friend: guest(130, 134),
  birthday: guest(160, 124),
  inn: (g, s) => figure(g, s.person ?? CREW, 146, 128, -0.8),
  fair: (g, s) => emoji(g, s.thing, 146, 112, 30),
  exam: (g) => emoji(g, '📿', 94, 78, 24),
  grade: (g) => emoji(g, '🎖️', 94, 78, 24),
  pet: (g, s) => companion(g, s, 26),
  grown: (g, s) => companion(g, s, 44),
};
function companion(g: Ctx, s: DiaryScene, size: number) {
  drawPet(g, s.thing, 152, 128 - (size - 26) / 3, 0, { face: -1, size });
  emoji(g, '❤️', 130, 96, 14);
}

const heart = (id: string) => ['friend', 'birthday'].includes(id);

export function drawDiary(g: Ctx, s: DiaryScene): void {
  const stage = STAGES[s.id]!;
  const rect = { x: 0, y: 0, w: DIARY_W, h: DIARY_H };
  const def = {
    width: DIARY_W,
    height: DIARY_H,
    areas: stage.areas,
    ...(stage.theme && { theme: stage.theme }),
  };
  const cave = stage.theme === 'cave';
  const wind = windOf(s.weatherId);
  g.save();
  g.beginPath();
  g.rect(0, 0, DIARY_W, DIARY_H);
  g.clip();
  drawGround(g, def, s.seasonId, rect);
  drawWaves(g, def, rect, 900);
  for (const a of stage.areas) if (a.kind === 'field') soil(g, a);
  const props = [...stage.props].sort((a, b) => a.y - b.y);
  const [x, y, dir] = stage.me;
  for (const p of props) if (p.y < y) drawProp(g, p, s.seasonId, 700, wind);
  if (s.id === 'fete') {
    CROWD.forEach((l, i) =>
      figure(g, l, 142 + i * 25, 104 + (i % 2) * 24, i % 2 ? 0.6 : -0.6, undefined, true),
    );
    if (s.fete === 'fire') drawBonfire(g, 124, 118, 0, true);
    else for (const lx of [44, 120, 200]) drawLamps(g, lx, 84, 0, true);
  }
  BEHIND[s.id]?.(g, s);
  const mine = ['pet', 'grown'].includes(s.id);
  (mine ? [] : s.pets).forEach((p, i) =>
    drawPet(g, p.emoji, x - 32 - i * 23, y + 6 + (i % 2) * 9, 0, {
      face: 1,
      size: 20,
      form: p.form,
      rank: p.rank,
      coat: p.coat,
    }),
  );
  figure(
    g,
    HERO,
    x,
    y,
    dir,
    s.wear,
    FRONT[s.id] === hold ||
      ['fete', 'boss', 'fair', 'exam', 'home', 'shop', 'goblin', 'watch', 'lord'].includes(s.id),
  );
  FRONT[s.id]?.(g, s);
  if (heart(s.id)) emoji(g, '💛', (x + (s.id === 'friend' ? 130 : 160)) / 2, y - 34, 17);
  for (const p of props) if (p.y >= y) drawProp(g, p, s.seasonId, 700, wind);
  if (s.fete) drawFeteAir(g, s.fete, rect, 4200);
  if (!cave) {
    // 작은 그림이라 안개와 눈보라, 밤빛은 옅게 덮는다
    g.globalAlpha = VEIL[s.weatherId] ?? 0.7;
    drawSky(
      g,
      {
        hour: NIGHTS.includes(s.id) ? 20 : s.hour,
        weatherId: s.weatherId,
        seasonId: s.seasonId,
        moon: s.id === 'watch' ? 'new' : null,
        skies: [],
      },
      {
        rect,
        now: 0,
        calm: false,
        def: { props: [], places: [] } as unknown as RegionMap,
        me: { x, y },
      },
    );
    g.globalAlpha = 1;
  }
  crayon(g, s.faded);
  g.restore();
}

/** 크레용으로 칠한 듯한 결. 날짜를 모르는 장은 누렇게 바랜다 */
function crayon(g: Ctx, faded: boolean) {
  g.strokeStyle = 'rgba(255,255,255,0.13)';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = -DIARY_H; i < DIARY_W; i += 5) {
    const k = noise(i, 3) * 4;
    g.moveTo(i + k, 0);
    g.lineTo(i + DIARY_H + k, DIARY_H);
  }
  g.stroke();
  if (faded) {
    g.fillStyle = 'rgba(214,178,112,0.34)';
    g.fillRect(0, 0, DIARY_W, DIARY_H);
  }
  // 종이 가장자리의 칠하다 만 자국
  g.strokeStyle = '#fffaf0';
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i <= 24; i++) g.lineTo((i / 24) * DIARY_W, noise(i, 1) * 4);
  for (let i = 0; i <= 16; i++) g.lineTo(DIARY_W - noise(i, 2) * 4, (i / 16) * DIARY_H);
  for (let i = 24; i >= 0; i--) g.lineTo((i / 24) * DIARY_W, DIARY_H - noise(i, 5) * 4);
  for (let i = 16; i >= 0; i--) g.lineTo(noise(i, 6) * 4, (i / 16) * DIARY_H);
  g.closePath();
  g.stroke();
}

/** 아직 빈 장: 연필로 그린 물음표 */
export function drawBlank(g: Ctx): void {
  g.fillStyle = '#fbf4e2';
  g.fillRect(0, 0, DIARY_W, DIARY_H);
  g.strokeStyle = 'rgba(120,100,70,0.35)';
  g.lineWidth = 2;
  g.setLineDash([7, 6]);
  g.strokeRect(14, 14, DIARY_W - 28, DIARY_H - 28);
  g.setLineDash([]);
  g.font = `700 64px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(120,100,70,0.35)';
  g.fillText('?', DIARY_W / 2, DIARY_H / 2 + 4);
}
