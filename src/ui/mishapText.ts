/** 끌려가는 배 첫 판(M9-83)의 글 */
import { common, how } from './howText';

const labels: Record<string, string> = {
  pull: '당겨!',
  oar: '노!',
  bump: '쿵!',
  graze: '휙!',
  hit1: '딱!',
  hit2: '딱!!',
  hit3: '따악!!!',
  miss: '첨벙',
  ram: '쿵!!',
  flip: '풍덩!',
  again: '다시!',
  carp: '배만 한 잉어!',
  bark: '왕!',
  rage: '날뛴다!',
  'tip.hold': '꾹 눌러 감아요',
  'tip.pull': '곧은 물에서 당겨요!',
  'tip.steer': '당기면 배가 안 꺾여요',
  'tip.oar': '머리가 나오면 노로!',
  'tip.dog': '강아지가 붙들어 줘요',
  'say.one': '좋다. 하나 더.',
  'say.huh': '어? …어어?!',
  'say.master': '그 줄 놓게! 터줏대감이야!',
  'say.tired': '지쳤다! 온다!',
  'say.pier': '내 평생 저놈 등만 봤네. 배는… 배는 어쨌나?',
  'say.crowd': '저게 고기요, 배요?',
  'say.lost': '살았으면 됐네. 노는 두고 왔나?',
  'say.let': '잘했네. 저건 놓는 거야. …한 번쯤은 잡아 보고 싶었지만.',
};

/** 진짜 낚시에서 터졌을 때 더하는 글(M9-83 ②). 놈마다 다른 말은 이름 뒤에 `.누구`를 붙인다 */
const byWho: Record<string, string> = {
  lives: '남은 기회',
  'carp.small': '팔뚝만 한 잉어!',
  'carp.big': '나만 한 잉어!',
  'say.master.small': '어이, 뭘 물었기에 배가 뛰나?',
  'say.master.big': '그놈 크다! 바위 조심하게!',
  'say.master.brother': '터줏대감네 아우다! 성질이 더 급하네!',
  'say.pier.small': '허, 낚시가 아니라 사냥이구먼.',
  'say.pier.big': '자네만 하네. 누가 누굴 잡은 겐가?',
  'say.pier.brother': '형님이 보고 웃겠구먼.',
};

const { 'how.fish': _f, 'how.fish.pc': _p, ...lessons } = how.mishap;
/** 나루 낚시의 글에 얹는 것. 끌려가는 판의 글은 앞에 `m.`을 붙이고, 설명에는 함께 다니는 펫을 부른다 */
export const mishapLabels: Readonly<Record<string, string>> = Object.fromEntries([
  ...Object.entries({ ...labels, ...byWho }).map(([k, v]) => [`m.${k}`, v]),
  ...Object.entries({ ...common, ...lessons }).map(([k, v]) => [
    k,
    v.replace('강아지를', '함께 온 펫을'),
  ]),
]);

export const mishapText = {
  title: '평범한 낚시',
  help: 'Space나 마우스를 꾹 눌러 당기기 · ← → 나 마우스로 움직이기 · 강아지는 F',
  labels,
  won: '터줏대감을 잡았다!',
  let: '그림자가 지나갔다',
  dragged: (s: number) => `${s}초 끌려감`,
  falls: (n: number) => (n ? `물에 빠진 횟수 ${n}` : '한 번도 안 빠짐'),
  letNote: '줄을 놓았어요. 계속 감으면 어떻게 될까요?',
  from: '중간부터',
  again: '처음부터',
  home: '게임으로',
  note: '맛보기예요. 저장되지 않아요.',
} as const;
