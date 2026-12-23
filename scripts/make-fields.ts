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
field.props = props
  .filter((p) => !TALL.includes(p.kind) || !near(p.x, p.y, [camp], 84))
  .sort((a, b) => a.y - b.y);
writeFileSync(FILE, JSON.stringify(config));
console.log(`${field.name}: 소품 ${field.props.length}개`);
