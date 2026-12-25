/** 걸어 들어가는 전시관의 글(M9-40e). 구경꾼은 저마다 말버릇이 있다 */
import type { Look } from '../data/schema';
import { withJosa } from './format';

const ga = (n: string) => withJosa(n, '이', '가');
const eul = (n: string) => withJosa(n, '을', '를');
const eun = (n: string) => withJosa(n, '은', '는');

/** 진열장의 모양. 구경꾼의 말도 이것을 따른다 */
export type CaseKind = 'tank' | 'lord' | 'stone' | 'shelf' | 'hunt' | 'pet';

export interface Guest {
  name: string;
  look: Look;
  says: Record<CaseKind, (name: string) => string>;
}

export const GUESTS: readonly Guest[] = [
  {
    name: '코흘리개',
    look: { shirt: '#d9688a', hat: 'none' },
    says: {
      tank: (n) => `${ga(n)} 나보고 뻐끔했어! 나도 뻐끔!`,
      lord: (n) => `우와, ${eun(n)} 우리 집보다 커!`,
      stone: (n) => `${n}, 핥아 보면 안 돼요? 딱 한 번만!`,
      shelf: (n) => `${n}! 우리 할머니는 이거 보면 바로 삶아요.`,
      hunt: (n) => `${eul(n)} 방패로 쓰면 숙제도 막을 수 있어요?`,
      pet: (n) => `${ga(n)} 꼬리 흔들었어! 진짜야! 나무 인형인데!`,
    },
  },
  {
    name: '낚시꾼 허풍',
    look: { shirt: '#2f6f8a', hat: 'straw' },
    says: {
      tank: (n) => `${n}? 내가 놓친 건 이보다 두 배는 컸지.`,
      lord: (n) => `${eun(n)}... 음, 내가 놓친 것도 이만은 했지. 거의.`,
      stone: (n) => `${n}, 봉돌로 쓰면 딱이겠구먼.`,
      shelf: (n) => `${n}, 미끼로 써 봤나? 나는 써 봤네. 안 물더군.`,
      hunt: (n) => `${eul(n)} 낚싯대로 잡았다면 믿겠나?`,
      pet: (n) => `${ga(n)} 내 도시락을 보는 눈빛이 심상치 않네.`,
    },
  },
  {
    name: '깐깐 선비',
    look: { shirt: '#e6e0cf', hat: 'gat', beard: true },
    says: {
      tank: (n) => `${n}의 헤엄에 군더더기가 없군. 시를 짓겠네. 뻐끔, 뻐끔.`,
      lord: (n) => `${n} 앞에서는 절로 갓끈을 고쳐 매게 되는구먼.`,
      stone: (n) => `${eun(n)} 말이 없어 좋다. 우리 집 아이들과 다르군.`,
      shelf: (n) => `${n}, 책에서는 손톱만 했는데. 책이 틀렸군.`,
      hunt: (n) => `${n}... 무섭지 않네. 다리는 원래 떠는 걸세.`,
      pet: (n) => `${n}, 천자문을 나보다 빨리 뗄 상이로다.`,
    },
  },
  {
    name: '떡집 아주머니',
    look: { shirt: '#c9853a', hat: 'scarf' },
    says: {
      tank: (n) => `${n}, 조림이 좋을까 구이가 좋을까. 아유, 농담이야!`,
      lord: (n) => `${eul(n)} 담을 솥은 우리 마을엔 없어. 재 봤거든.`,
      stone: (n) => `${n}, 꼭 우리 집 꿀떡처럼 반들거리네.`,
      shelf: (n) => `${eul(n)} 반죽에 넣으면... 아니야, 안 넣어. 아마도.`,
      hunt: () => `이런 걸 주워 오면 빨래는 누가 해? 그래도 장하네.`,
      pet: (n) => `${n}, 너 좀 말랐다. 떡 하나 먹을래?`,
    },
  },
  {
    name: '짐꾼 덩치',
    look: { shirt: '#6b5a52', hat: 'none' },
    says: {
      tank: (n) => `이 어항, 제가 날랐습니다. ${eun(n)} 하나도 안 도와주더군요.`,
      lord: (n) => `${n} 어항은 여섯이 들었습니다. 셋은 물만 마셨고요.`,
      stone: (n) => `${n}, 작아 보여도 허리에는 큽니다.`,
      shelf: (n) => `${n}! 가볍다! 저는 이 방이 제일 좋습니다.`,
      hunt: (n) => `${ga(n)} 살아 있을 때 안 만나서 다행입니다.`,
      pet: (n) => `${n} 앞에서는 저도 목소리가 작아집니다. 우쭈쭈.`,
    },
  },
  {
    name: '점쟁이 할멈',
    look: { shirt: '#7a4f8a', hat: 'scarf' },
    says: {
      tank: (n) => `${ga(n)} 왼쪽으로 돌면 내일은 맑아. 방금 오른쪽으로 돌았나?`,
      lord: (n) => `${eun(n)} 다 알고 있어. 자네가 아침에 뭘 먹었는지도.`,
      stone: (n) => `${n} 속에 자네가 보여. 비쳐서 그런 거라고? 흥.`,
      shelf: (n) => `${n}, 꿈에 나오면 길몽이야. 먹는 꿈이면 그냥 배고픈 거고.`,
      hunt: (n) => `${n}의 기운이 세구먼. 냄새도 세고.`,
      pet: (n) => `${eun(n)} 전생에 사또였어. 저 앉은 폼을 봐.`,
    },
  },
  {
    name: '멋쟁이 도령',
    look: { shirt: '#3f8f6f', hat: 'gat' },
    says: {
      tank: (n) => `${n} 빛깔로 도포를 지어 입으면... 비린내가 나려나?`,
      lord: (n) => `${n}의 저 당당한 배! 나도 저렇게 살겠소.`,
      stone: (n) => `${n}, 내 눈빛에 비하면 조금 덜 반짝이는군.`,
      shelf: (n) => `${eul(n)} 귀 뒤에 꽂으면 어떻소? 별로요? 알겠소.`,
      hunt: (n) => `${n}, 허리에 차면 근사하겠군. 아야, 찔렸소.`,
      pet: (n) => `${ga(n)} 나보다 털 관리를 잘하는군. 자존심이 상하오.`,
    },
  },
  {
    name: '졸린 농부',
    look: { shirt: '#5d7a3f', hat: 'straw' },
    says: {
      tank: (n) => `${eul(n)} 보고 있으니 눈이 스르르... 쿨. 안 잤어.`,
      lord: (n) => `${n} 배 위에서 낮잠 한숨 자면 소원이 없겠네.`,
      stone: (n) => `밭에서 ${n} 같은 게 나오면 좋으련만. 늘 그냥 돌이야.`,
      shelf: (n) => `${n}, 잘 자랐네. 뉘 집 솜씨인고?`,
      hunt: (n) => `${n}의 주인이 우리 밭을 밟고 간 그놈이구먼!`,
      pet: (n) => `${n}, 우리 밭 좀 지켜 줄래? 품삯은 고구마야.`,
    },
  },
  {
    name: '먼 데서 온 나그네',
    look: { shirt: '#4f7a8a', hat: 'straw' },
    says: {
      tank: (n) => `산 넘고 물 건너 ${eul(n)} 보러 왔는데, 물속에 있을 줄이야.`,
      lord: (n) => `소문이 작았군요. ${eun(n)} 소문보다 큽니다.`,
      stone: (n) => `${n} 하나 보자고 사흘을 걸었습니다. 돌아가서 또 자랑해야죠.`,
      shelf: (n) => `우리 고향에서는 ${n} 앞에서 소원을 빈답니다. 안 이루어져요.`,
      hunt: (n) => `${eul(n)} 가져온 사람을 만나고 싶군요. 어? 당신이라고요?`,
      pet: (n) => `${ga(n)} 길동무라면 천 리도 가깝겠습니다.`,
    },
  },
];

export const museumText = {
  title: '나루 전시관',
  go: '🚶 안으로 들어가기',
  intro: '도감에 오른 것이 저절로 전시돼요. 따로 바칠 것도, 드는 돈과 시간도 없어요.',
  count: (n: number, all: number) => `전시품 ${n} / ${all}`,
  guests: (n: number) => (n > 0 ? `지금 구경꾼 ${n}명` : '아직 구경꾼이 없어요'),
  opensAt: (n: number, have: number) => `전시품 ${n}점이면 열려요 (지금 ${have}점)`,
  full: '다 채웠어요!',
  fame: (n: number, now: number) => `소문이 나서 평판이 ${n} 올랐어요. (지금 ${now})`,
  bye: '또 오게나. 빈자리가 자네를 기다린다네.',
  help: {
    touch: '왼쪽 스틱이나 끌기로 걷고, 보고 싶은 것을 누르면 그 앞으로 가요.',
    pointer: '방향키나 WASD로 걷고, 보고 싶은 것을 누르면 그 앞으로 가요. 스페이스로 말을 걸어요.',
  },
  out: '🚪 나가기',
  room: (name: string, n: number, all: number) => `${name}  ${n}/${all}`,
  shut: (name: string) => `🔒 ${name}`,
  more: (n: number) => `전시품 ${n}점을 더 채우면 문이 열려요.`,
  unknown: '이름 없는 빈자리',
  unheard: '아직 소문도 못 들은 것이에요. 어딘가에 실마리가 있어요.',
  hint: (places: string) => `여기서 만나요: ${places}`,
  hintNone: '아직 아무도 어디서 났는지 몰라요.',
  held: '내가 직접 찾아낸 것이에요.',
  times: (n: number) => `지금까지 ${n}개를 손에 넣었어요.`,
  wins: (n: number) => `${n}번 이겼어요.`,
  size: (cm: number) => `가장 컸던 것 ${cm}cm`,
  sizeOf: '물의 주인',
  met: '친해진 적이 있는 동물이에요.',
  keeper: {
    name: '전시관지기',
    empty: '첫 손님이군! 낚시든 뭐든 하나만 해 보게. 빈자리가 저절로 찬다네.',
    some: '바칠 것 없네. 자네가 겪은 것이 저절로 와서 앉거든.',
    many: '요즘은 구경꾼 발소리에 내가 잠을 못 자. 기분 좋은 일이지.',
    all: '한 자리도 안 비었어... 내 평생 처음 보네. 눈에 먼지가 들어갔나.',
  },
  trying: {
    note: '전시관을 걸어서 구경해요. 저장에는 아무것도 남지 않아요.',
    first: '처음 온 날처럼',
    half: '반쯤 채운 전시관',
    full: '다 채운 전시관',
  },
};
