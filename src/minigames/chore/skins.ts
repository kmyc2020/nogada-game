/** 짧은 일(M9-30g) 스무 판의 빛깔과 그림. 같은 놀이판도 일마다 다르게 보인다 */
export interface Skin {
  /** 뒤 배경의 위쪽·아래쪽 */
  sky: string;
  ground: string;
  /** 판의 바탕과 테두리 */
  board: string;
  edge: string;
  /** 조각들의 빛깔 */
  tones: readonly string[];
  /** 판마다 쓰는 그림들 */
  art: readonly string[];
}

const TILE = [
  '#6f7f8c',
  '#8596a3',
  '#5f6e7a',
  '#94a5b0',
  '#788a97',
  '#69808f',
  '#9aa7ad',
  '#5a6a78',
];
const STONE = [
  '#a59a8a',
  '#8f8576',
  '#b8ad9b',
  '#7f7668',
  '#9c8f7a',
  '#c2b8a6',
  '#877c70',
  '#ada08c',
];
const MUD = [
  '#9a6b43',
  '#86582f',
  '#ac7d52',
  '#74492a',
  '#b98d5f',
  '#8f6038',
  '#a37348',
  '#7d5230',
];
const DUSK = { sky: '#3a4a78', ground: '#5b4a35' };
const DAY = { sky: '#9fd3ea', ground: '#8db36a' };

export const SKINS: Readonly<Record<string, Skin>> = {
  roof: { ...DAY, board: '#5b3d26', edge: '#3a2514', tones: TILE, art: ['🏠'] },
  wall: { ...DAY, board: '#5d6b45', edge: '#3f4a2d', tones: STONE, art: ['🧱'] },
  nest: {
    sky: '#cfe8d0',
    ground: '#b98a58',
    board: '#5a3b22',
    edge: '#3c2614',
    tones: MUD,
    art: ['🐦'],
  },
  well: {
    sky: '#4b5d6b',
    ground: '#39444c',
    board: '#17303f',
    edge: '#7d8b93',
    tones: ['#1f4a60'],
    art: ['🪣'],
  },
  straw: { ...DAY, board: '#d9b45c', edge: '#9a7526', tones: ['#e8c877'], art: ['🪡'] },
  snow: {
    sky: '#cfdcea',
    ground: '#f2f7fc',
    board: '#dfeaf4',
    edge: '#9db3c8',
    tones: ['#f7fbff'],
    art: ['🥬'],
  },
  clown: {
    sky: '#f0c98a',
    ground: '#c9834b',
    board: '#7d3f2c',
    edge: '#5a2a1c',
    tones: ['#e85d4a'],
    art: ['🤹', '🪭'],
  },
  bridge: { ...DAY, board: '#8a5f36', edge: '#5f3f20', tones: ['#4d9ac4'], art: ['🏺', '💪'] },
  raft: {
    sky: '#7f9bb0',
    ground: '#3f7fa8',
    board: '#8a5f36',
    edge: '#5f3f20',
    tones: ['#3f7fa8'],
    art: ['🛶', '🎋'],
  },
  shoes: {
    ...DUSK,
    board: '#b0793f',
    edge: '#6a4424',
    tones: ['#8c5a34'],
    art: ['👞', '👡', '👢', '🥿', '👟', '🩴', '🥾', '👠'],
  },
  lids: {
    ...DAY,
    board: '#a7683c',
    edge: '#6e4022',
    tones: ['#7a4a2c'],
    art: ['🥬', '🌶️', '🧄', '🫘', '🐟', '🥒', '🧅', '🍯'],
  },
  paddy: {
    ...DAY,
    board: '#9a7444',
    edge: '#6b4d29',
    tones: ['#c79b62', '#3d9bd4'],
    art: ['💧', '🌾'],
  },
  flood: {
    sky: '#6c7d90',
    ground: '#6b5a3e',
    board: '#6f5a3a',
    edge: '#463722',
    tones: ['#a38a5f', '#5aa9d8'],
    art: ['🌊', '🏞️'],
  },
  drum: {
    ...DUSK,
    board: '#7d3f2c',
    edge: '#5a2a1c',
    tones: ['#e0574a', '#f0b23c', '#4f9a68', '#4b7fc4'],
    art: ['덩', '덕', '쿵', '더러'],
  },
  hammer: {
    sky: '#3a2a26',
    ground: '#5a3a2a',
    board: '#46403c',
    edge: '#2a2522',
    tones: ['#d9653b', '#e0a53c', '#8d97a0', '#5c86a8'],
    art: ['꽝', '땅', '쿵', '챙'],
  },
  coin: { ...DUSK, board: '#6d4a2c', edge: '#4a3019', tones: ['#d5dce2', '#8f9aa3'], art: ['은'] },
  egg: { ...DAY, board: '#b88a55', edge: '#7d5a30', tones: ['#fbf0dc', '#c9b48f'], art: [''] },
  cake: { ...DUSK, board: '#8a5f36', edge: '#5f3f20', tones: ['#f7eee0', '#d9c6a5'], art: ['🌰'] },
  land: { ...DAY, board: '#7fa35c', edge: '#54733a', tones: ['#a37a4a', '#7d5a32'], art: ['🌳'] },
  kite: {
    sky: '#8ec9ea',
    ground: '#9cc47a',
    board: '#b9def2',
    edge: '#6d9fbd',
    tones: ['#d9574a', '#e08a2c', '#4b8a5c', '#3f6fb0', '#8a5ab0'],
    art: ['🪁'],
  },
  net: {
    sky: '#5f93b0',
    ground: '#d9c08a',
    board: '#e6d3a3',
    edge: '#a88b55',
    tones: ['#5a4630', '#7a5f3e', '#46566a', '#8a4a34', '#4f6b45'],
    art: ['🐟'],
  },
  ropes: {
    sky: '#6c7d90',
    ground: '#7f8f6a',
    board: '#8b97a3',
    edge: '#4f5b66',
    tones: ['#d9b45c', '#c98a4a', '#e3cd8f', '#b0793f', '#f0dcb0'],
    art: ['🪨'],
  },
  sheaf: {
    ...DAY,
    board: '#8a6237',
    edge: '#5f4122',
    tones: ['#e8c25a', '#d9a93c', '#f0d27a', '#c99a34', '#e3b64c', '#d1a144', '#f3dc92', '#bf8f2e'],
    art: ['🌾'],
  },
  sake: { ...DUSK, board: '#8a5f36', edge: '#5f3f20', tones: ['#e9e2c2', '#c9bd8a'], art: ['🍶'] },
  oil: {
    sky: '#2f2a3f',
    ground: '#4a3626',
    board: '#6d4a2c',
    edge: '#4a3019',
    tones: ['#e8b93c', '#c48f1f'],
    art: ['🪔'],
  },
  ricecake: { ...DAY, board: '#f0dcb0', edge: '#a88b55', tones: [], art: ['🍡', 'eat'] },
  jarbreak: { ...DAY, board: '#e6d3a3', edge: '#8a5f36', tones: [], art: ['🏺', 'break'] },
};
