/**
 * 수상한 사건 여섯 편의 자국·말·답 (M9-40f, IDEAS 28가). 뒤에서 받는 묶음에만 든다.
 *
 * - 범인은 자국이 가리키는 됨됨이(`needs`)를 모두 가진 단 하나다. 됨됨이는 사람 밑에 그대로 보인다.
 * - 말(`claim`)은 꼭 한 자국(`facts`)과만 어긋난다. 어긋난 말을 한 사람이 다 범인은 아니다.
 * - 틀린 까닭은 저마다 어느 자국(`out`)이 아니라고 말해 준다. 모두 `minigames/case/case.test.ts`가 지킨다.
 */
import type { Look } from '../data/schema';

export type SceneKind = 'belfry' | 'stall' | 'well' | 'porch' | 'field' | 'hall';
export interface Clue {
  id: string;
  /** 현장 그림 속 자리(360×400) */
  at: readonly [number, number];
  emoji: string;
  /** 손으로 그리는 자국이면 그 이름 */
  mark?: Mark;
  name: string;
  note: string;
  facts?: Readonly<Record<string, string>>;
  needs?: string;
}
export type Mark = 'steps' | 'drag' | 'hand' | 'hair' | 'plank' | 'scrape' | 'curl';
export interface Line {
  say: string;
  claim?: Readonly<Record<string, string>>;
  /** 어긋난 것을 들킨 뒤에 하는 말 */
  then?: string;
}
export interface Suspect {
  id: string;
  name: string;
  look?: Look;
  /** 짐승이면 그 그림. 말은 곁의 사람이 대신 한다 */
  beast?: string;
  traits: readonly string[];
  lines: readonly Line[];
}
export interface CaseBook {
  scene: SceneKind;
  /** 부탁하는 사람과 그 말 */
  asker: string;
  ask: readonly string[];
  clues: readonly Clue[];
  folk: readonly Suspect[];
  culprit: string;
  /** 첫째가 참이다(판에서는 섞는다) */
  whys: readonly { text: string; out?: string }[];
  /** 짚었을 때 하는 말 */
  owns: string;
  end: readonly string[];
}

const DALLAE: Look = { shirt: '#d9688a', hat: 'none' };
const MORU: Look = { shirt: '#6b5a52', hat: 'none', beard: true };
const NOEUL: Look = { shirt: '#d9803a', hat: 'straw', beard: true };
const SALPI: Look = { shirt: '#5d7a3f', hat: 'straw' };
const SSUK: Look = { shirt: '#e6e0cf', hat: 'gat', beard: true };
const DAEPAE: Look = { shirt: '#a8743a', hat: 'none' };
const NEOKSAL: Look = { shirt: '#8a3f7a', hat: 'gat' };
const DORI: Look = { shirt: '#6fa8dc', hat: 'none' };

/** 사람 밑에 적히는 됨됨이 */
export const TRAITS: Readonly<Record<string, string>> = {
  big: '발이 아주 큼',
  small: '발이 작음',
  soot: '손에 늘 숯검정',
  clean: '손이 말끔함',
  tiny: '달걀만 한 몸',
  huge: '사람만 한 몸',
  teeth: '앞니가 튼튼',
  beak: '뾰족한 부리',
  gums: '이가 다 빠짐',
  pink: '분홍 저고리',
  green: '풀빛 저고리',
  blue: '옥빛 저고리',
  spice: '손에 양념 냄새',
  flower: '손에 분꽃 냄새',
  smoke: '손에 모닥불 냄새',
  yellow: '누런 털',
  black: '까만 털',
  bald: '털옷 없음',
  low: '무릎 아래로 다님',
  tall: '문에 머리가 닿음',
  knee: '허리께 오는 키',
  wood: '옷에 대팻밥',
  herb: '옷에 쑥 냄새',
  left: '왼손잡이',
  right: '오른손잡이',
  gold: '소매에 금빛 먹',
  plain: '소매가 깨끗함',
  key: '회관 열쇠 있음',
  nokey: '회관 열쇠 없음',
};

export const CASES: Readonly<Record<string, CaseBook>> = {
  'case.bell': {
    scene: 'belfry',
    asker: '나루지기 할배',
    ask: [
      '큰일 났네! 나루 종이 밤새 없어졌어. 장정 둘이 들어도 끙끙대는 종인데.',
      '더 이상한 건 발자국일세. 들어온 것만 있고 나간 게 없어. 종을 안고 하늘로 솟았나?',
    ],
    clues: [
      {
        id: 'steps',
        at: [92, 326],
        emoji: '👣',
        mark: 'steps',
        name: '들어온 발자국',
        note: '내 발보다 한 뼘은 커요. 걸음마다 뒤꿈치가 깊은 걸 보니, 들어온 게 아니라 뒷걸음으로 나간 거예요!',
        needs: 'big',
      },
      {
        id: 'drag',
        at: [152, 352],
        emoji: '〰️',
        mark: 'drag',
        name: '끌린 자국',
        note: '무거운 것을 질질 끌었어요. 두 손으로 잡고 뒤로 걸으며 끈 모양이에요. 혼자 한 일이네요.',
      },
      {
        id: 'hand',
        at: [262, 176],
        emoji: '🖐️',
        mark: 'hand',
        name: '까만 손자국',
        note: '종틀 기둥에 숯검정 손자국이 찍혔어요. 늘 불을 만지는 손이에요.',
        needs: 'soot',
      },
      {
        id: 'chip',
        at: [196, 262],
        emoji: '🔸',
        name: '종 부스러기',
        note: '종에서 떨어진 조각이에요. 깨진 자리에 벌써 푸른 녹이 슬었어요. 종은 며칠 전부터 금이 가 있었네요.',
        facts: { bell: '금이 감' },
      },
      {
        id: 'bed',
        at: [234, 306],
        emoji: '🪝',
        name: '볏짚과 낚싯바늘',
        note: '종 바로 밑에 사람이 누웠던 볏짚이 있어요. 낚싯바늘도 하나 떨어졌어요. 뱃사람이 자고 갔나 봐요.',
        facts: { boatman: '종 밑에 있었음' },
      },
      {
        id: 'rope',
        at: [150, 104],
        emoji: '🪢',
        name: '새 밧줄',
        note: '종을 걸던 자리에 새 밧줄과 새 못이 가지런히 걸려 있어요. 종을 다시 걸어 둘 생각이에요.',
      },
    ],
    folk: [
      {
        id: 'moru',
        name: '모루',
        look: MORU,
        traits: ['big', 'soot'],
        lines: [
          {
            say: '종? 엊그제도 멀쩡하던데. 금 하나 없었네, 암.',
            claim: { bell: '멀쩡함' },
            then: '…봤구먼. 금 간 걸 알고도 말을 못 했네.',
          },
          { say: '어젯밤엔 대장간에 불을 피웠지. 손님이 급하대서.' },
        ],
      },
      {
        id: 'noeul',
        name: '노을',
        look: NOEUL,
        traits: ['big', 'clean'],
        lines: [
          {
            say: '어젯밤? 내 배에서 잤네. 종 근처엔 얼씬도 안 했어.',
            claim: { boatman: '배에서 잤음' },
            then: '실은 배에 물이 새서 종 밑에서 초저녁잠만 잤네. 사공 체면에 말을 못 했어.',
          },
          { say: '종이 없으면 나부터 곤란하네. 배 시간을 못 알리니까.' },
        ],
      },
      {
        id: 'dallae',
        name: '달래',
        look: DALLAE,
        traits: ['small', 'soot'],
        lines: [
          { say: '아궁이 재를 치우느라 손이 까매요. 종은 무거워서 꿈도 못 꿔요.' },
          { say: '새벽에 땅땅 소리가 나서 깼어요. 꿈인 줄 알았죠.' },
        ],
      },
    ],
    culprit: 'moru',
    whys: [
      { text: '금 간 종을 몰래 고치려고' },
      { text: '종을 녹여 팔아 버리려고', out: 'rope' },
      { text: '종소리가 시끄러워 없애려고', out: 'rope' },
    ],
    owns: '그 종이 내가 처음 만든 종일세. 금이 갔단 말을 차마 못 하겠더라고.',
    end: [
      '모루는 밤새 종을 때우고 있었어요. 나루지기 할배는 화내는 대신 국밥을 사 왔고요.',
      '새로 건 종은 “데엥” 하고 울다가 끝에 꼭 “…엥?” 하고 되물어요. 다들 그 소리가 더 좋대요.',
    ],
  },
  'case.scale': {
    scene: 'stall',
    asker: '저울집 아지매',
    ask: [
      '아이고, 내 저울이 아침마다 무거워져요! 빈 저울인데 바늘이 쑥 내려가 있다니까요.',
      '손님들이 나더러 속임수를 쓴대요. 누가 밤마다 손을 대는 게 틀림없어요.',
    ],
    clues: [
      {
        id: 'nuts',
        at: [176, 282],
        emoji: '🌰',
        name: '받침 속 도토리',
        note: '저울 받침이 속이 비었는데, 도토리가 그득 차 있어요! 무거워진 까닭은 이거였네요.',
      },
      {
        id: 'seal',
        at: [288, 246],
        emoji: '🔘',
        name: '저울추의 도장',
        note: '추마다 관아 도장이 또렷해요. 바꿔치기도, 갈아 낸 자국도 없어요. 하나도 안 없어졌고요.',
        facts: { weights: '그대로임' },
      },
      {
        id: 'gap',
        at: [118, 300],
        emoji: '🕳️',
        name: '좁은 틈',
        note: '받침 뒤에 난 틈이에요. 달걀 하나 겨우 들어갈 만해요. 안에 넣은 이는 이리로 드나들었어요.',
        needs: 'tiny',
      },
      {
        id: 'bite',
        at: [226, 338],
        emoji: '🥜',
        name: '깨문 껍데기',
        note: '도토리 껍데기에 나란한 앞니 자국 두 줄이 났어요. 콕 쪼은 자국은 아니에요.',
        needs: 'teeth',
      },
      {
        id: 'candy',
        at: [196, 176],
        emoji: '🍬',
        name: '엿 부스러기',
        note: '저울 접시에 끈끈한 엿 부스러기와 손가락 자국이 있어요. 누가 엿을 달아 봤어요.',
        facts: { candy: '저울에 달았음' },
      },
    ],
    folk: [
      {
        id: 'neoksal',
        name: '넉살',
        look: NEOKSAL,
        traits: ['huge', 'teeth'],
        lines: [
          {
            say: '누가 저울추를 바꿔치기했구먼! 척 보면 알지.',
            claim: { weights: '바뀜' },
            then: '추가 그대로라고? 흠흠. 아는 척해서 미안하이.',
          },
          { say: '나는 내 저울만 쓰네. 남의 저울에 관심 없어.' },
        ],
      },
      {
        id: 'candyman',
        name: '엿장수',
        look: { shirt: '#c9a04a', hat: 'straw', beard: true },
        traits: ['huge', 'gums'],
        lines: [
          {
            say: '저울이요? 손끝도 안 댔수다.',
            claim: { candy: '안 댔음' },
            then: '들켰네. 내가 엿을 하도 집어 먹어서, 얼마나 줄었나 달아 봤수.',
          },
          { say: '밤에 달그락 소리가 납디다. 사람 발소리는 아니었어.' },
        ],
      },
      {
        id: 'magpie',
        name: '까치',
        beast: '🐦‍⬛',
        traits: ['tiny', 'beak'],
        lines: [{ say: '(할매가 대신) 우리 까치는 번쩍이는 것만 물어 와. 도토리는 안 먹어.' }],
      },
      {
        id: 'squirrel',
        name: '다람이',
        beast: '🐿️',
        traits: ['tiny', 'teeth'],
        lines: [{ say: '(꼬마가 대신) 다람이 볼이 저녁마다 빵빵해요. 아침엔 홀쭉하고요!' }],
      },
    ],
    culprit: 'squirrel',
    whys: [
      { text: '겨울 양식을 숨겨 두려고' },
      { text: '무게를 속여 돈을 더 받으려고', out: 'seal' },
      { text: '번쩍이는 저울추가 탐나서', out: 'seal' },
    ],
    owns: '(볼이 빵빵해서 말을 못 한다. 도토리 하나를 슬며시 내민다.)',
    end: [
      '저울은 잘못이 없었어요. 다람이가 그 속을 곳간으로 쓰고 있었을 뿐이에요.',
      '저울집 아지매는 저울 옆에 작은 궤짝을 놓고 이렇게 써 붙였어요. “도토리 맡아 드림. 무게는 정확함.”',
    ],
  },
  'case.well': {
    scene: 'well',
    asker: '우물집 할매',
    ask: [
      '밤마다 우물이 운다네. 흐으윽, 흐윽… 하고. 물 뜨러 오던 사람들이 뚝 끊겼어.',
      '귀신이면 떡이라도 해 줄 텐데, 무엇 때문에 우는지를 알아야 말이지.',
    ],
    clues: [
      {
        id: 'song',
        at: [88, 332],
        emoji: '📜',
        name: '꼬깃한 종이',
        note: '‘배 떠난다아~ (여기서 숨!) 흐으응~ (울듯이)’라고 적혔어요. 우는 소리가 아니라 노래였어요!',
        facts: { sound: '노래' },
      },
      {
        id: 'thread',
        at: [214, 158],
        emoji: '🧵',
        name: '분홍 실오라기',
        note: '두레박 줄에 분홍 실이 걸렸어요. 우물 속으로 몸을 쑥 숙였나 봐요.',
        needs: 'pink',
      },
      {
        id: 'print',
        at: [140, 268],
        emoji: '🖐️',
        mark: 'hand',
        name: '벌건 손자국',
        note: '우물 돌에 고춧가루 묻은 손자국이에요. 코를 대니 마늘 냄새도 나요. 엣취!',
        needs: 'spice',
      },
      {
        id: 'dry',
        at: [266, 306],
        emoji: '🪣',
        name: '마른 두레박',
        note: '두레박이 바싹 말랐어요. 밤에 온 사람은 물을 한 방울도 긷지 않았어요.',
        facts: { water: '안 길었음' },
      },
      {
        id: 'arrow',
        at: [318, 204],
        emoji: '🏹',
        name: '덤불 속 화살',
        note: '덤불이 사람 모양으로 눌렸고 화살이 한 대 떨어졌어요. 사냥꾼이 밤새 숨어 있었네요.',
        facts: { hunter: '덤불에 숨음' },
      },
    ],
    folk: [
      {
        id: 'dallae',
        name: '달래',
        look: DALLAE,
        traits: ['pink', 'spice'],
        lines: [
          {
            say: '밤에 물만 길어 갔어요. 국에는 물이 많이 드니까요.',
            claim: { water: '길었음' },
            then: '두레박이 말랐다고요? …아이참. 거기까지 볼 줄은.',
          },
          { say: '콜록, 목이 좀 쉬었죠? 감기예요, 감기.' },
        ],
      },
      {
        id: 'buni',
        name: '분이',
        look: { shirt: '#e79ab4', hat: 'none' },
        traits: ['pink', 'flower'],
        lines: [
          {
            say: '귀신이에요! 엉엉 우는 소리를 똑똑히 들었다고요!',
            claim: { sound: '울음' },
            then: '그러고 보니 박자가 있었어요. 흐윽 짝, 흐윽 짝…',
          },
          { say: '무서워서 이불을 뒤집어썼어요. 저도 모르게 발장단은 쳤지만요.' },
        ],
      },
      {
        id: 'salpi',
        name: '살피',
        look: SALPI,
        traits: ['green', 'smoke'],
        lines: [
          {
            say: '우물 근처엔 안 갔어. 사냥꾼은 산에 있지.',
            claim: { hunter: '산에 있었음' },
            then: '귀신 잡으러 갔어. 그런데 무서워서 내내 눈을 감고 있었지. 비밀이야.',
          },
          { say: '산짐승 소리는 아니었어. 그건 내가 보증해.' },
        ],
      },
      {
        id: 'kimchi',
        name: '김치 아지매',
        look: { shirt: '#5fae9f', hat: 'scarf' },
        traits: ['blue', 'spice'],
        lines: [
          { say: '고춧가루요? 내 손 닿는 데는 다 벌겋지. 밤엔 곯아떨어져요, 김장이 이백 포기라.' },
        ],
      },
    ],
    culprit: 'dallae',
    whys: [
      { text: '잔치에서 부를 노래를 연습하려고' },
      { text: '우물물을 몰래 길어 가려고', out: 'dry' },
      { text: '귀신인 척 울어 겁을 주려고', out: 'song' },
    ],
    owns: '우물에 대고 부르면 제 목소리도 명창 같거든요. 울음소리로 들릴 줄은… 너무해요!',
    end: [
      '알고 보니 가장 슬픈 대목만 열흘째 연습 중이었대요.',
      '다음 날 밤, 온 마을이 우물가에 모여 노래를 들었어요. 귀신은 없었지만 우는 사람은 많았답니다. 감동해서요. 아마도요.',
    ],
  },
  'case.shoes': {
    scene: 'porch',
    asker: '서당 훈장',
    ask: [
      '에헴, 주막에서 국밥을 먹고 나오니 내 짚신 한 짝이 없네. 벌써 사흘째야!',
      '다른 손님들도 한 짝씩 잃었다네. 다들 깡충깡충 뛰어서 집에 갔지.',
    ],
    clues: [
      {
        id: 'rich',
        at: [212, 236],
        emoji: '🥾',
        name: '남은 가죽신',
        note: '가장 비싼 가죽신은 그대로예요. 없어진 건 발냄새가 푹 밴 헌 짚신뿐이에요.',
        facts: { stolen: '헌 신뿐' },
      },
      {
        id: 'hair',
        at: [108, 222],
        emoji: '🟡',
        mark: 'hair',
        name: '누런 털',
        note: '댓돌 모서리에 누런 털이 한 움큼 붙었어요. 아직 따뜻한 햇볕 냄새가 나요.',
        needs: 'yellow',
      },
      {
        id: 'scrape',
        at: [288, 174],
        emoji: '〰️',
        mark: 'scrape',
        name: '낮게 스친 자국',
        note: '문 아래쪽 먼지가 등으로 쓸고 간 듯 닦였어요. 사람 무릎보다도 낮은 자리예요.',
        needs: 'low',
      },
      {
        id: 'bone',
        at: [58, 300],
        emoji: '🦴',
        name: '안 먹은 뼈다귀',
        note: '살이 붙은 뼈다귀가 그대로 있어요. 배가 고파서 온 손님은 아니에요.',
        facts: { belly: '배부름' },
      },
      {
        id: 'card',
        at: [318, 286],
        emoji: '🎴',
        name: '딱지 한 장',
        note: '신발 놓는 자리 뒤에 딱지가 끼었어요. 뒷면에 삐뚤빼뚤 ‘돌이 꺼’라고 적혔어요.',
        facts: { kid: '주막에 왔음' },
      },
      {
        id: 'nest',
        at: [184, 348],
        emoji: '🌾',
        name: '보드라운 짚',
        note: '짚신을 곱게 비벼 푼 짚이 마루 밑으로 이어져요. 물어뜯은 게 아니라 푹신한 자리를 만들었어요.',
      },
    ],
    folk: [
      {
        id: 'junk',
        name: '고물장수',
        look: { shirt: '#caa24e', hat: 'scarf', beard: true },
        traits: ['yellow', 'tall'],
        lines: [
          {
            say: '비싼 신만 쏙 골라 갔다며? 눈 높은 도둑일세.',
            claim: { stolen: '비싼 신' },
            then: '헌 신뿐이라고? 그건 나도 안 받는데. 별일이네.',
          },
          { say: '이 털조끼? 누렇게 바랬지만 따뜻하다네.' },
        ],
      },
      {
        id: 'dori',
        name: '돌이',
        look: DORI,
        traits: ['bald', 'knee'],
        lines: [
          {
            say: '주막엔 간 적 없어요. 진짜예요!',
            claim: { kid: '안 왔음' },
            then: '딱지가 날아 들어가서 주우러 갔어요. 서당 빼먹은 거 이르지 마세요!',
          },
        ],
      },
      {
        id: 'cat',
        name: '나비',
        beast: '🐈‍⬛',
        traits: ['black', 'low'],
        lines: [{ say: '(달래가 대신) 우리 나비는 생선 말고는 거들떠보지도 않아요.' }],
      },
      {
        id: 'dog',
        name: '복실이',
        beast: '🐕',
        traits: ['yellow', 'low'],
        lines: [
          {
            say: '(할배가 대신) 요새 통 안 보여. 쫄쫄 굶고 다니는 게지.',
            claim: { belly: '굶음' },
            then: '(할배가 대신) 뼈다귀도 두고 갔어? 그럼 뭐가 그리 바쁜 게야?',
          },
          { say: '(할배가 대신) 배가 불룩하더니 며칠 새 홀쭉해졌어.' },
        ],
      },
    ],
    culprit: 'dog',
    whys: [
      { text: '새끼들 잠자리를 만들어 주려고' },
      { text: '배가 고파 씹어 먹으려고', out: 'bone' },
      { text: '비싼 값에 팔아넘기려고', out: 'rich' },
    ],
    owns: '(꼬리를 살랑이며 마루 밑을 돌아본다. 낑낑 소리가 넷이나 들린다.)',
    end: [
      '마루 밑에는 짚신을 침대 삼아 강아지 네 마리가 자고 있었어요. 한 짝에 한 마리씩요.',
      '훈장님은 남은 한 짝도 벗어 주고 맨발로 돌아갔어요. “에헴, 짝을 맞춰 줘야지.”',
    ],
  },
  'case.crow': {
    scene: 'field',
    asker: '보리밭 아재',
    ask: [
      '내 허수아비가 밤마다 걸어 다녀! 어제는 여기, 오늘은 저기. 벌써 세 걸음째야.',
      '밭이 질척한데 사람 발자국이 하나도 없어. 그러니 제 발로 걸은 거지 뭐겠나!',
    ],
    clues: [
      {
        id: 'plank',
        at: [104, 318],
        emoji: '🟫',
        mark: 'plank',
        name: '네모난 자국',
        note: '길쭉한 네모 자국이 줄줄이 났어요. 널빤지를 깔고 건넌 거예요! 그래서 발자국이 없었네요.',
        facts: { tracks: '널빤지' },
      },
      {
        id: 'curl',
        at: [228, 306],
        emoji: '🪵',
        mark: 'curl',
        name: '돌돌 말린 부스러기',
        note: '허수아비 발치에 나무 부스러기가 돌돌 말려 있어요. 대패로 깎을 때 나오는 거예요.',
        needs: 'wood',
      },
      {
        id: 'knot',
        at: [230, 196],
        emoji: '🪢',
        name: '거꾸로 감긴 매듭',
        note: '새로 묶은 새끼줄이 왼쪽으로 감겼어요. 왼손잡이 솜씨예요. 버팀목까지 대서 더 튼튼해졌네요.',
        needs: 'left',
      },
      {
        id: 'nest',
        at: [70, 238],
        emoji: '🪺',
        name: '보리 사이 둥지',
        note: '허수아비가 처음 서 있던 자리 바로 곁에 종다리 둥지가 있어요. 알이 네 개나 돼요!',
      },
      {
        id: 'seeds',
        at: [306, 338],
        emoji: '🌱',
        name: '그대로인 싹',
        note: '줄 맞춰 심은 싹이 하나도 안 비었어요. 훔쳐 간 것은 없어요.',
        facts: { crop: '그대로임' },
      },
      {
        id: 'herb',
        at: [322, 226],
        emoji: '🌿',
        name: '떨어진 쑥 한 줌',
        note: '갓 뜯은 쑥이에요. 이슬이 묻은 걸 보니 간밤에 누가 여기서 약초를 캤어요.',
        facts: { herbs: '밤에 캤음' },
      },
    ],
    folk: [
      {
        id: 'daepae',
        name: '대패',
        look: DAEPAE,
        traits: ['wood', 'left'],
        lines: [
          {
            say: '허수아비가 걸었으면 외발 자국이 콩콩 났겠네. 하하!',
            claim: { tracks: '외발 자국' },
            then: '…널빤지 자국이라. 그거, 내 널빤지에 딱 맞겠는데.',
          },
          { say: '요즘 바빠. 새집 짓는 일이 있거든. 아주 작은 집이야.' },
        ],
      },
      {
        id: 'ssuk',
        name: '쑥뜸',
        look: SSUK,
        traits: ['herb', 'left'],
        lines: [
          {
            say: '간밤엔 약방에만 있었네. 밭에서 약초를 캐다니, 이 나이에?',
            claim: { herbs: '안 캤음' },
            then: '허허, 달빛 받은 쑥이 약이 되거든. 남의 밭둑이라 말을 못 했네.',
          },
        ],
      },
      {
        id: 'ongi',
        name: '나무꾼 옹이',
        look: { shirt: '#7a8a5a', hat: 'scarf' },
        traits: ['wood', 'right'],
        lines: [
          {
            say: '보나 마나 씨앗 도둑이죠. 싹이 남아났겠어요?',
            claim: { crop: '없어짐' },
            then: '싹이 그대로예요? 그럼 난 모르겠네. 나무나 하러 갈래요.',
          },
          { say: '옷에 붙은 건 대팻밥 맞아요. 목공소에서 장작을 얻어 오거든요.' },
        ],
      },
    ],
    culprit: 'daepae',
    whys: [
      { text: '둥지의 어미 새가 놀라지 않게' },
      { text: '새를 불러 씨앗을 훔치려고', out: 'seeds' },
      { text: '허수아비를 땔감으로 쓰려고', out: 'knot' },
    ],
    owns: '어미 새가 허수아비 때문에 둥지에 못 들어가더라고. 한 번에 옮기면 들킬까 봐 조금씩 옮겼지.',
    end: [
      '보리밭 아재는 한참 말이 없더니, 허수아비를 저 끝으로 직접 옮겨 주었어요.',
      '얼마 뒤 종다리 네 마리가 날아올랐고, 허수아비 어깨에는 대패가 만든 작은 새집이 앉았어요. 이제 손님을 쫓는 게 아니라 받아요.',
    ],
  },
  'case.beard': {
    scene: 'hall',
    asker: '촌장',
    ask: [
      '에헴! 회관에 건 내 초상화에 하룻밤 새 수염이 났네. 아주 멋진, 아니, 고약한 수염이야!',
      '마을 사람들이 하도 궁금해하니 어쩌겠나. 자네가 좀 알아봐 주게. 너무 열심히는 말고. 에헴.',
    ],
    clues: [
      {
        id: 'high',
        at: [178, 126],
        emoji: '🖌️',
        name: '높은 붓 자국',
        note: '그림은 높이 걸린 그대로인데 디딤대를 놓은 자국이 없어요. 문에 머리가 닿을 만큼 큰 사람이에요.',
        needs: 'tall',
      },
      {
        id: 'ink',
        at: [96, 298],
        emoji: '✨',
        name: '금빛 먹물',
        note: '바닥에 떨어진 먹에 금가루가 반짝여요. 이 먹을 쓰면 소매에 금빛이 남아요.',
        needs: 'gold',
      },
      {
        id: 'door',
        at: [320, 224],
        emoji: '🔐',
        name: '멀쩡한 자물쇠',
        note: '문은 잠겨 있었고 긁힌 자국도 없어요. 열쇠로 얌전히 열고 들어왔어요.',
        facts: { lock: '열쇠로 열림' },
        needs: 'key',
      },
      {
        id: 'practice',
        at: [214, 334],
        emoji: '📃',
        name: '연습한 종이',
        note: '수염만 서른 개 넘게 그려 본 종이예요. 한 올 한 올 정성이 가득해요. 하나엔 ‘이게 제일 잘생김’이래요.',
        facts: { brush: '정성껏' },
      },
      {
        id: 'sticky',
        at: [44, 206],
        emoji: '🍯',
        name: '병풍 뒤 꿀 손자국',
        note: '병풍 뒤에 조그만 꿀 손자국이 있어요. 꿀떡을 든 꼬마가 숨어 있었네요.',
        facts: { kid: '숨어 있었음' },
      },
      {
        id: 'boots',
        at: [298, 344],
        emoji: '🥾',
        name: '젖은 가죽신',
        note: '비는 한밤중에만 왔는데 신이 푹 젖었어요. 안쪽에 ‘촌장’이라고 수가 놓였네요. 어라?',
        facts: { chief: '밤에 나왔음' },
      },
    ],
    folk: [
      {
        id: 'chief',
        name: '촌장',
        look: { shirt: '#6a4f9a', hat: 'gat' },
        traits: ['tall', 'gold', 'key'],
        lines: [
          {
            say: '나는 초저녁부터 쭉 잤네. 한 발짝도 안 나왔어. 에헴!',
            claim: { chief: '집에서 잤음' },
            then: '에헴… 에헴! 그 신을 거기 벗어 뒀구먼….',
          },
          { say: '그 수염, 자네가 보기엔 어떤가? 어울리나? 그냥 묻는 걸세.' },
        ],
      },
      {
        id: 'painter',
        name: '화공',
        look: { shirt: '#4d8f86', hat: 'none', beard: true },
        traits: ['tall', 'gold', 'nokey'],
        lines: [
          {
            say: '내 그림에 낙서를! 아무렇게나 휘갈긴 장난이오!',
            claim: { brush: '휘갈김' },
            then: '한 올 한 올 그렸다고? …분하지만 솜씨가 제법이오.',
          },
        ],
      },
      {
        id: 'keeper',
        name: '회관지기',
        look: { shirt: '#7a6a5a', hat: 'scarf', beard: true },
        traits: ['tall', 'plain', 'key'],
        lines: [
          {
            say: '누가 문을 부수고 들어온 게야! 틀림없어!',
            claim: { lock: '부서짐' },
            then: '멀쩡하다고? 열쇠는 나하고 또 한 분뿐인데… 으잉?',
          },
        ],
      },
      {
        id: 'dori',
        name: '돌이',
        look: DORI,
        traits: ['knee', 'plain', 'nokey'],
        lines: [
          {
            say: '저는 어제 회관에 안 갔어요. 꿀떡도 안 먹었어요!',
            claim: { kid: '안 갔음' },
            then: '병풍 뒤에서 먹었어요. 누가 촛불을 들고 와서 “에헴” 하더니 한참 그렸어요!',
          },
        ],
      },
    ],
    culprit: 'chief',
    whys: [
      { text: '수염 난 제 모습이 보고 싶어서' },
      { text: '미운 그림을 망쳐 놓으려고', out: 'practice' },
      { text: '그림을 몰래 떼어 가려고', out: 'high' },
    ],
    owns: '예순이 넘도록 수염이 안 나지 뭔가. 그림에서라도 한번… 에헴. 부탁은 내가 했으니 물릴 수도 없고!',
    end: [
      '아무도 웃지 않았어요. 딱 셋을 셀 동안만요. 그러고는 온 회관이 뒤집어졌지요.',
      '화공은 수염을 더 멋지게 고쳐 그려 주었고, 다음 날 마을 아이들은 모두 먹으로 수염을 그리고 나타났어요. 촌장님이 제일 기뻐했답니다.',
    ],
  },
};

export const caseText = {
  tabs: { look: '현장', talk: '이야기', blame: '짚기' },
  start: '현장 살펴보기',
  resume: '이어서 살펴보기',
  later: '나중에',
  close: '닫기',
  promise: '기한은 없어요. 틀려도 잃는 것이 없고, 언제든 다시 볼 수 있어요.',
  help: {
    pointer: '돋보기를 움직여 수상한 곳에 잠깐 멈추기 · 방향키로도 움직여요 · Space 누르기',
    touch: '손가락으로 끌면 돋보기가 따라와요. 수상한 곳에 잠깐 멈추세요',
  },
  look: {
    guide: '돋보기를 대고 잠깐 멈추면 자국이 보여요.',
    left: (n: number) => `아직 못 찾은 자국이 ${n}개 있어요.`,
    all: '자국을 다 찾았어요! 이제 이야기를 들어 봐요.',
    go: '이야기 들으러 가기',
  },
  talk: {
    who: '말을 하나 고르고, 그 말과 어긋나는 자국을 짚어요.',
    left: (n: number) => `수상한 말이 ${n}개 남았어요.`,
    all: '어긋난 말을 다 짚었어요! 이제 누가 왜 그랬는지 짚어 봐요.',
    pair: '이 자국과 어긋나요!',
    pick: '말과 자국을 하나씩 골라요',
    wrong: '흠, 그 말과 그 자국은 둘 다 참일 수 있어요. 다시 맞춰 봐요.',
    go: '짚으러 가기',
  },
  blame: {
    ask: '자국이 가리키는 됨됨이를 모두 가진 이는 누구일까요?',
    why: '왜 그랬을까요?',
    go: '바로 당신이에요!',
    pick: '누가, 왜 그랬는지 골라요',
    wrongWho: (who: string, clue: string) => `${who}라면 ‘${clue}’ 자국과 안 맞아요. 다시 봐요.`,
    wrongWhy: (clue: string) => `사람은 맞아요! 그런데 까닭이 ‘${clue}’ 자국과 안 맞아요.`,
  },
  right: '맞았어요!',
  tap: '눌러서 이야기 끝을 봐요',
  solved: '사건 해결',
  book: {
    title: '사건 수첩',
    count: (n: number, all: number) => `푼 사건 ${n} / ${all}`,
    empty: '아직 푼 사건이 없어요.',
    waiting: (name: string) => `“${name}” 일로 누가 기다려요. 마을에서 🔍 표시를 찾아가 봐요.`,
    known: '가게 주인쯤으로 이름이 알려지면 이웃이 부탁해 올 거예요.',
    rest: '요 며칠은 조용해요. 곧 또 무슨 일이 생기겠죠.',
    folk: '아직 낯선 이웃이 있어요. 여러 일을 하며 이웃을 더 사귀어 봐요.',
    all: '마을의 수상한 일을 모두 풀었어요!',
    read: '다시 읽기',
    again: '다시 풀어 보기',
    who: '누가',
    why: '왜',
  },
  closer: (name: string) => `${name}의 호감`,
  prize: '집에 놓을 수 있어요',
  try: '수상한 사건 맛보기',
  tryNote: '저장하지 않는 맛보기예요. 여섯 편 가운데 아무거나 풀어 보세요.',
};
