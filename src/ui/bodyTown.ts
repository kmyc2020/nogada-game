/** 바뀐 몸을 본 마을 사람의 말(M9-107). 이웃마다 몸 여섯, 이름 없는 사람은 몸마다 셋 */
import type { BodyId } from '../core/body';

type Lines = Readonly<Record<BodyId, string>>;
export const townSays: Readonly<Record<string, Lines>> = {
  'neighbor.dallae': {
    fire: '잠깐만 그대로! 고구마 가져올게요.',
    dough: '콩고물 어디 뒀더라.',
    puff: '내려와요. 빨래 걷어야 해요.',
    ice: '주막 바닥은 안 돼요!',
    honey: '거기 손자국. 거기도.',
    toot: '…창문 좀 열게요.',
  },
  // 말을 놓은 뒤(M9-76)
  'neighbor.dallae.close': {
    fire: '잠깐 그대로 있어! 고구마 가져올게.',
    dough: '콩고물 어디 뒀더라.',
    puff: '내려와. 빨래 걷어야 돼.',
    ice: '주막 바닥은 안 돼!',
    honey: '거기 손자국. 거기도. 다 네 거야.',
    toot: '…너 당분간 밖에 앉아.',
  },
  'neighbor.moru': {
    fire: '풀무보다 낫군. 내일도 그걸 먹게.',
    dough: '두드리면 늘어나는 건 쇠도 그렇지.',
    puff: '모루에 묶어 줄까?',
    ice: '담금질 물이 얼었잖나!',
    honey: '내 망치 돌려주게. 등에 붙었네.',
    toot: '불가로는 오지 말게. 절대로.',
  },
  'neighbor.salpi': {
    fire: '멧돼지가 십 리 밖에서 보겠다.',
    dough: '그 몸이면 덫에 걸려도 안 아프겠네.',
    puff: '쏘면 안 되는 거지? 확인한 거야.',
    ice: '발자국이 안 남네. 좋은데?',
    honey: '곰이 좋아하겠어. 조심해.',
    toot: '바람 냄새가 바뀌었어. 많이.',
  },
  'neighbor.ssuktteum': {
    fire: '열이 있구먼. 아주 많이.',
    dough: '맥이… 안 잡히네. 쑥 들어가네.',
    puff: '체했나? 바늘을 가져오겠네.',
    ice: '손발이 찬 정도가 아니구먼.',
    honey: '약에 쓸 테니 한 숟갈만 덜어 가겠네.',
    toot: '속이 편하다는 뜻일세. 좋은 거야. 저리 가게.',
  },
  'neighbor.noeul': {
    fire: '밤배에 등불 대신 태우고 싶구먼.',
    dough: '그물에 붙으면 못 떼네. 물러서게.',
    puff: '낚싯줄 매 줄까? 멀리 가면 감아 주지.',
    ice: '물 위로 걸어왔나? 나는 평생 노를 저었는데.',
    honey: '물고기가 아니라 벌이 오겠어.',
    toot: '물고기 다 도망갔네.',
  },
  'neighbor.mulgyeol': {
    fire: '물에 들어가면 치이익 하겠다!',
    dough: '물에 들어가면 붇는다, 너.',
    puff: '그 몸으로는 못 가라앉겠네. 부럽다!',
    ice: '바다는 얼리지 마. 나 거기서 일해.',
    honey: '내 망사리 붙었어! 가만있어 봐!',
    toot: '물속에서도 그러면 거품 올라온다.',
  },
  'neighbor.daepae': {
    fire: '대팻밥! 대팻밥 있어! 멈춰!',
    dough: '사포질 한 번 해 보고 싶다.',
    puff: '천장 높이 좀 재 줄래?',
    ice: '마루가 이렇게 미끄러우면 좋겠다.',
    honey: '아교보다 잘 붙네! 의자 다리 좀 잡고 있어.',
    toot: '톱질 소리인 줄 알았네. 아니었네.',
  },
  'neighbor.neoksal': {
    fire: '손님, 눈썹이… 아니, 내 눈썹이!',
    dough: '한 덩이에 두 냥! 아, 자네였나.',
    puff: '저건 덤일세! 큰 걸 사면 저걸 주네!',
    ice: '부채가 필요 없는 날이구먼.',
    honey: '내 엽전! 자네한테 붙은 건 자네 게 아닐세!',
    toot: '손님 다 갔네. 이것도 장사 수단인가?',
  },
};
export const strangersSay: Readonly<Record<BodyId, readonly string[]>> = {
  fire: ['앗 뜨거!', '밤에 다니면 환하겠네.', '눈썹 있죠? 나 눈썹 있죠?'],
  dough: ['만져 봐도 돼요?', '방앗간에서 도망쳤나?', '쫀득해 보인다…'],
  puff: ['누가 끈 좀 묶어요!', '바람 불면 큰일이겠네.', '바늘 조심해요!'],
  ice: ['으, 추워!', '여름에 또 와요.', '어어, 미끄러!'],
  honey: ['벌! 벌 온다!', '악수는 다음에 해요.', '한 입만….'],
  toot: ['…누구야?', '나 아니에요.', '바람 부는 쪽으로 가요, 우리.'],
};
/** 우물이 내는 소리 */
export const wellSays: Partial<Record<BodyId, string>> = {
  fire: '보글보글',
  ice: '쩌적!',
  toot: '뿡… 뿡…',
};
