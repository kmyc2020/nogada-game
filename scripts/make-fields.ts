/**
 * 필드의 소품(나무·대나무·바위)을 흩어 놓는다(M8-08). 길·자리·문을 가리지 않게 비켜 심는다.
 * 실행: `npx tsx scripts/make-fields.ts <필드 ID>` — `src/data/fields.json`에서 그 필드의 props만 바꾼다.
 * 땅과 자리를 손으로 고친 뒤 돌린다. 같은 땅이면 늘 같은 결과가 나온다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRng } from '../src/core/rng';
import type { FieldsConfig } from '../src/data';

type Kind = FieldsConfig['fields'][number]['props'][number]['kind'];
/** [가운데 x, y, 반지름 x, y, 수] */
type Grove = [number, number, number, number, number];
interface Plant {
  grove: { kind: Kind; gap: number; at: Grove[] };
  /** 숲 밖에 흩어 놓는 것: 종류, 수, 서로 떨어질 거리, 적 자리에서 떨어질 거리 */
  loose: [Kind, number, number, number][];
  /** 손으로 자리를 정한 것(길 위에도 선다) */
  fixed?: [Kind, number, number][];
}

const PLANTS: Record<string, Plant> = {
  'field.bamboo': {
    grove: {
      kind: 'bamboo',
      gap: 20,
      at: [
        [60, 1180, 70, 60, 16],
        [70, 1360, 50, 70, 12],
        [360, 1350, 60, 110, 20],
        [590, 1130, 60, 40, 12],
        [890, 1130, 60, 40, 12],
        [900, 1320, 50, 80, 14],
        [620, 1310, 50, 50, 8],
        [60, 660, 60, 50, 12],
        [60, 840, 45, 60, 9],
        [350, 900, 70, 70, 18],
        [590, 790, 60, 70, 14],
        [890, 900, 60, 80, 16],
        [860, 740, 70, 30, 8],
        [70, 180, 60, 60, 12],
        [60, 340, 50, 50, 8],
        [390, 300, 60, 110, 22],
        [560, 200, 34, 80, 10],
        [730, 470, 90, 30, 12],
        [890, 300, 50, 60, 10],
        [250, 470, 110, 30, 14],
        [740, 150, 60, 30, 6],
      ],
    },
    loose: [
      ['bamboo', 34, 46, 110],
      ['tree', 5, 60, 110],
      ['rock', 7, 50, 110],
      ['bush', 10, 40, 110],
      ['flower', 26, 30, 20],
    ],
  },
  'field.flatrock': {
    grove: {
      kind: 'pine',
      gap: 44,
      at: [
        [80, 1380, 70, 90, 7],
        [900, 1360, 50, 110, 8],
        [430, 1390, 80, 70, 6],
        [60, 1060, 50, 90, 6],
        [900, 1020, 50, 80, 6],
        [90, 640, 70, 60, 6],
        [890, 620, 60, 70, 6],
        [330, 660, 60, 50, 4],
        [80, 240, 60, 90, 6],
        [890, 230, 60, 90, 6],
        [430, 190, 90, 50, 5],
      ],
    },
    loose: [
      ['rock', 26, 44, 100],
      ['bush', 14, 44, 100],
      ['tree', 4, 80, 110],
      ['flower', 22, 34, 20],
    ],
  },
  'field.mudflat': {
    grove: {
      kind: 'reed',
      gap: 22,
      at: [
        [190, 170, 70, 50, 14],
        [420, 140, 60, 24, 10],
        [640, 130, 120, 18, 16],
        [980, 150, 120, 26, 16],
        [1240, 150, 90, 30, 14],
        [300, 640, 24, 120, 12],
        [420, 760, 24, 120, 10],
        [840, 760, 26, 120, 12],
        [980, 600, 28, 60, 8],
        [90, 420, 40, 50, 8],
        [1310, 480, 34, 70, 10],
      ],
    },
    loose: [
      ['shell', 40, 54, 20],
      ['rock', 16, 70, 100],
      ['reed', 26, 46, 100],
      ['bush', 5, 80, 110],
    ],
    fixed: [
      ['boat', 1230, 900],
      ['boat', 540, 830],
    ],
  },
  'field.mossbog': {
    grove: {
      kind: 'reed',
      gap: 22,
      at: [
        [120, 1150, 100, 16, 14],
        [520, 1150, 160, 16, 18],
        [170, 940, 120, 14, 12],
        [560, 940, 140, 14, 14],
        [500, 640, 20, 80, 8],
        [840, 640, 20, 70, 8],
        [400, 240, 20, 60, 7],
        [620, 240, 22, 60, 8],
        [800, 1300, 20, 50, 6],
        [1000, 1300, 20, 50, 6],
      ],
    },
    loose: [
      ['tree', 12, 90, 110],
      ['pine', 12, 80, 110],
      ['bush', 22, 46, 100],
      ['rock', 10, 60, 100],
      ['flower', 14, 40, 20],
    ],
  },
  'field.temple': {
    grove: {
      kind: 'pine',
      gap: 46,
      at: [
        [90, 1240, 70, 80, 7],
        [910, 1240, 70, 80, 7],
        [80, 980, 60, 70, 5],
        [920, 980, 60, 70, 5],
        [90, 300, 70, 80, 6],
        [910, 300, 70, 80, 6],
        [300, 440, 24, 60, 3],
      ],
    },
    loose: [
      ['pagoda', 13, 90, 100],
      ['rock', 14, 60, 100],
      ['bush', 14, 56, 100],
      ['flower', 14, 40, 20],
    ],
    fixed: [
      ['lamp', 446, 1130],
      ['lamp', 556, 1130],
      ['lamp', 446, 800],
      ['lamp', 556, 800],
      ['lamp', 446, 420],
      ['lamp', 556, 420],
      ['pagoda', 340, 880],
      ['pagoda', 660, 880],
      ['pagoda', 400, 200],
      ['pagoda', 600, 200],
    ],
  },
  'field.den': {
    grove: {
      kind: 'pine',
      gap: 44,
      at: [
        [80, 1130, 60, 60, 5],
        [930, 1200, 50, 60, 4],
        [250, 1390, 90, 30, 5],
        [60, 760, 40, 60, 4],
        [940, 740, 40, 80, 5],
        [90, 300, 70, 60, 6],
        [910, 300, 70, 80, 6],
      ],
    },
    loose: [
      ['crate', 12, 70, 100],
      ['rock', 9, 60, 100],
      ['bush', 14, 56, 100],
    ],
    fixed: [
      ['tent', 330, 700],
      ['tent', 700, 690],
      ['tent', 790, 760],
      ['tent', 170, 250],
      ['tent', 830, 250],
      ['lamp', 440, 1048],
      ['lamp', 560, 1048],
      ['stake', 416, 1040],
      ['stake', 584, 1040],
      ['stake', 256, 580],
      ['stake', 424, 580],
      ['lamp', 390, 340],
      ['lamp', 610, 340],
      ['crate', 400, 210],
      ['crate', 600, 214],
      ['crate', 626, 236],
    ],
  },
  'field.pools': {
    grove: {
      kind: 'spike',
      gap: 34,
      at: [
        [110, 1310, 50, 40, 5],
        [900, 1210, 40, 40, 4],
        [380, 1180, 40, 40, 3],
        [100, 860, 40, 60, 5],
        [900, 700, 40, 60, 5],
        [330, 620, 50, 30, 3],
        [330, 420, 60, 40, 4],
        [600, 400, 40, 40, 4],
        [100, 160, 50, 30, 4],
        [890, 300, 40, 60, 5],
      ],
    },
    loose: [
      ['crystal', 13, 120, 70],
      ['rock', 18, 60, 100],
      ['spike', 12, 60, 100],
    ],
  },
  'field.gallery': {
    grove: {
      kind: 'rock',
      gap: 32,
      at: [
        [820, 1050, 60, 40, 6],
        [430, 1130, 80, 30, 6],
        [600, 700, 90, 30, 6],
        [900, 970, 40, 40, 4],
        [330, 440, 60, 50, 5],
        [590, 170, 80, 40, 6],
        [100, 1270, 40, 40, 4],
      ],
    },
    loose: [
      ['crystal', 12, 120, 70],
      ['rock', 14, 60, 100],
      ['spike', 12, 70, 100],
    ],
    fixed: [
      ['beam', 240, 1300],
      ['beam', 400, 1230],
      ['beam', 640, 1230],
      ['beam', 862, 1130],
      ['beam', 862, 990],
      ['beam', 700, 950],
      ['beam', 400, 950],
      ['beam', 194, 780],
      ['beam', 194, 620],
      ['beam', 194, 470],
      ['beam', 420, 360],
      ['beam', 640, 360],
    ],
  },
  'field.deerpass': {
    grove: {
      kind: 'silver',
      gap: 26,
      at: [
        [110, 1330, 80, 50, 12],
        [330, 1300, 60, 50, 8],
        [660, 1290, 70, 50, 10],
        [900, 1400, 60, 60, 10],
        [90, 1050, 60, 40, 8],
        [600, 1010, 50, 60, 8],
        [900, 560, 80, 24, 8],
        [90, 520, 60, 70, 10],
        [360, 310, 70, 50, 10],
        [620, 540, 80, 40, 10],
        [820, 330, 70, 40, 9],
      ],
    },
    loose: [
      ['pine', 22, 76, 110],
      ['tree', 5, 90, 110],
      ['moonbell', 16, 80, 40],
      ['bush', 12, 50, 100],
      ['rock', 8, 60, 100],
    ],
  },
  'field.well': {
    grove: {
      kind: 'pine',
      gap: 46,
      at: [
        [80, 1180, 60, 80, 6],
        [920, 1150, 60, 80, 6],
        [80, 720, 50, 60, 4],
        [920, 640, 50, 60, 4],
        [70, 300, 50, 90, 5],
        [930, 260, 50, 60, 4],
      ],
    },
    loose: [
      ['silver', 34, 44, 90],
      ['moonbell', 18, 70, 40],
      ['bush', 8, 60, 100],
      ['rock', 8, 60, 100],
    ],
    fixed: [
      ['moon', 500, 730],
      ['lamp', 330, 600],
      ['lamp', 670, 600],
      ['lamp', 330, 862],
      ['lamp', 670, 862],
      ['lamp', 400, 190],
      ['lamp', 600, 190],
    ],
  },
  'field.cliff': {
    grove: {
      kind: 'rock',
      gap: 34,
      at: [
        [380, 640, 40, 30, 4],
        [650, 640, 30, 20, 2],
        [1090, 720, 40, 60, 5],
        [1090, 520, 40, 40, 4],
        [560, 150, 50, 30, 4],
        [320, 220, 40, 40, 4],
      ],
    },
    loose: [
      ['pine', 16, 80, 110],
      ['silver', 40, 44, 90],
      ['moonbell', 12, 90, 40],
      ['bush', 10, 56, 100],
      ['rock', 10, 60, 100],
    ],
    fixed: [
      ['boat', 1260, 640],
      ['boat', 240, 980],
    ],
  },
  'field.snowpass': {
    grove: {
      kind: 'pine',
      gap: 42,
      at: [
        [80, 1340, 60, 60, 5],
        [900, 1340, 70, 90, 8],
        [620, 1330, 60, 60, 5],
        [340, 1250, 60, 50, 4],
        [90, 960, 60, 60, 5],
        [620, 1040, 60, 50, 4],
        [900, 1040, 60, 60, 5],
        [180, 720, 60, 40, 4],
        [900, 640, 60, 70, 6],
        [560, 560, 50, 40, 4],
        [300, 440, 60, 40, 4],
        [90, 290, 60, 60, 5],
        [880, 160, 70, 30, 4],
        [560, 300, 60, 40, 4],
      ],
    },
    loose: [
      ['pine', 14, 80, 110],
      ['rock', 16, 60, 100],
      ['bush', 12, 56, 100],
    ],
    fixed: [['icefall', 860, 106]],
  },
};

const FILE = 'src/data/fields.json';
const config = JSON.parse(readFileSync(FILE, 'utf8')) as FieldsConfig;
const id = process.argv[2] ?? '';
const field = config.fields.find((f) => f.id === id);
const plant = PLANTS[id];
if (!field || !plant) throw new Error(`필드 ID를 주세요: ${Object.keys(PLANTS).join(', ')}`);

const rng = createRng(id, 'props');
const { width: W, height: H } = field;
const props: { kind: Kind; x: number; y: number }[] = [];
const onLand = (x: number, y: number, m: number) =>
  field.areas.some(
    (a) =>
      a.kind !== 'stone' &&
      x >= a.x - m &&
      x <= a.x + a.w + m &&
      y >= a.y - m &&
      y <= a.y + a.h + m,
  );
const near = (x: number, y: number, at: readonly (readonly [number, number])[], r: number) =>
  at.some(([px, py]) => Math.hypot(x - px, y - py) < r);

function put(kind: Kind, px: number, py: number, gap: number, clear: number): boolean {
  const x = Math.round(px);
  const y = Math.round(py);
  if (x < 16 || x > W - 16 || y < 110 || y > H - 14 || onLand(x, y, 20)) return false;
  if (near(x, y, field!.foes.spots, clear) || near(x, y, field!.nodes.spots, 38)) return false;
  const quiet = [field!.fire, field!.meets.at, ...field!.doors.map((d) => d.at)];
  const hidden = (field!.secrets ?? []).flatMap((s) => [s.at, ...(s.look ? [s.look] : [])]);
  if (near(x, y, hidden, 44)) return false;
  if (near(x, y, quiet, 70)) return false;
  if (props.some((p) => Math.hypot(x - p.x, (y - p.y) * 1.3) < gap)) return false;
  props.push({ kind, x, y });
  return true;
}

const { kind, gap, at } = plant.grove;
for (const [cx, cy, rx, ry, count] of at) {
  let left = count;
  for (let i = 0; i < count * 6 && left > 0; i++) {
    const a = rng.range(0, Math.PI * 2);
    const q = Math.sqrt(rng.next());
    if (put(kind, cx + Math.cos(a) * q * rx, cy + Math.sin(a) * q * ry, gap, 78)) left -= 1;
  }
}
for (const [looseKind, count, looseGap, clear] of plant.loose) {
  let left = count;
  for (let i = 0; i < 600 && left > 0; i++)
    if (put(looseKind, rng.range(24, W - 24), rng.range(120, H - 20), looseGap, clear)) left -= 1;
}
// 야영한 아침에 서 있는 모닥불 앞은 키 큰 것이 가리지 않게 비운다(다른 자리는 그대로 둔다)
const TALL: readonly Kind[] = ['bamboo', 'tree', 'pine'];
const camp = [field.fire[0], field.fire[1] + 84] as const;
field.props = [...props, ...(plant.fixed ?? []).map(([kind, x, y]) => ({ kind, x, y }))]
  .filter((p) => !TALL.includes(p.kind) || !near(p.x, p.y, [camp], 84))
  .sort((a, b) => a.y - b.y);
writeFileSync(FILE, JSON.stringify(config));
console.log(`${field.name}: 소품 ${field.props.length}개`);
