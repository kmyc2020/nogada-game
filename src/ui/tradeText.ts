/** 큰장 자리·이웃 밑천·내 상단의 글(M9-30f). 창과 함께 뒤에서 받는다 */
import { withJosa } from './format';

export const grandText = {
  title: '큰장 자리 짜기',
  help: '장사꾼을 불러 여덟 자리에 앉히면 밤마다 자릿세가 들어옵니다. 옆자리나 길 건너 마주 보는 자리에 어울리는 짝을 두면 손님이 늘고, 사이가 나쁜 이를 맞대면 줄어듭니다. 장사꾼의 말에 누구와 어울리는지가 숨어 있습니다. 자리는 언제든 거저 바꿀 수 있습니다.',
  guests: (n: number) => `손님 ${n}명`,
  rent: (money: string) => `밤마다 ${money}`,
  next: (left: number) => `손님이 ${left}명 더 늘면 별 하나`,
  full: '별을 다 모은 큰장입니다!',
  empty: '빈자리',
  spot: (n: number, name: string) => `${n}번 자리: ${name}`,
  pick: '누구를 앉힐까요?',
  clear: '자리 비우기',
  draw: (n: number) => `혼자서 손님 ${n}명`,
  book: (n: number, all: number) => `찾은 짝 ${n}/${all}`,
  pair: (a: string, b: string) =>
    `${withJosa(a, '과', '와')} ${withJosa(b, '이', '가')} 잘 어울려요!`,
  clash: (a: string, b: string) =>
    `${withJosa(a, '과', '와')} ${withJosa(b, '은', '는')} 사이가 나빠요…`,
  star: (n: number, gift: string) => `큰장에 별이 ${n}개! 온 고장이 ${gift}을 모아 주었어요`,
  come: '새 장사꾼들이 찾아왔어요.',
};

/** 장사꾼의 말. 어울리는 이와 싫은 이가 숨어 있다 */
export const MERCHANT_SAYS: Record<string, string> = {
  tteok: '떡은 목이 메어서요. 옆에서 마실 것을 내주면 딱인데. 단것 파는 이도 반갑고요.',
  tea: '조용한 손님과 향이 좋은 곳이 좋아요. 떡이나 책을 들고 오시면 더 좋고, 비린내만은 못 참아요.',
  soup: '국은 그릇에 담아야 국이지! 간을 맞출 장도 가까우면 좋겠고. 국물이 튀어도 뭐라 안 할 이웃으로 부탁하네.',
  bowl: '뜨끈한 국이 담기면 그릇이 제일 고와 보입니다. 숫돌 소리도 저는 좋던데요.',
  cloth:
    '옷을 고른 손님은 꼭 발밑을 보시지요. 꽃무늬는 꽃 옆에서 잘 팔리고요. 냄새 배는 곳은 질색입니다.',
  shoes: '새 옷에는 새 신이지요. 아이들은 엿을 물려 주면 얌전히 신어 봅니다.',
  yeot: '엿은 구경하면서 먹는 거지! 재주넘는 데 없나? 떡판 옆도 좋고, 신 신어 보는 아이들도 좋고.',
  clown:
    '얼쑤! 탈 쓰고 부채 펴면 판이 벌어지지. 입이 심심한 손님에게는 엿이 최고고. 조용히 하라는 데는 못 가네!',
  book: '책은 조용한 데서, 차 한 잔 곁들여 읽는 것입니다. 해가 지면 등불도 있어야지요. 글씨 쓴 부채도 좋아합니다.',
  fish: '펄떡펄떡할 때 잡아야지! 칼이 잘 들어야 하고, 남은 건 장독에 절이면 되고. 향내 나는 집들은 우릴 싫어하더라고.',
  flower:
    '향이 고운 차, 고운 옷감, 은은한 불빛. 꽃은 그런 곁에서 오래 피어요. 비린내에는 금방 시들고요.',
  knife: '쓱쓱 소리가 좀 커. 생선집에서는 반기고, 그릇집도 괜찮다더군. 책 읽는 양반들은 싫어하고.',
  jar: '장은 국에도 들어가고 생선도 절이지요. 먹는 집 옆이면 어디든 좋습니다.',
  fan: '부채에는 글도 쓰고, 재주꾼은 부채를 펴고 줄을 타지요. 둘 다 제 단골입니다.',
  mask: '탈은 사람이 써야 살아나지. 밤에 불빛 받으면 더 무섭고, 허허.',
  lamp: '불빛 아래서는 책도 읽고 꽃도 보고, 탈은 살아 움직이는 것 같지요.',
};

export const backText = {
  title: '가게에 밑천 대기',
  give: (money: string) => `밑천 대기 (${money})`,
  share: (money: string) => `밤마다 ${money}을 나눕니다`,
  stage: (n: number, all: number) => `밑천 ${n}/${all}`,
  needHeart: (n: number) => `하트가 ${n}개가 되면 이야기를 꺼낼 수 있을 것 같습니다`,
  full: '더 키울 데가 없을 만큼 번듯해졌습니다',
};
/** 밑천을 댈 때마다 가게가 달라진 이야기 */
export const BACKED: Record<string, readonly [string, string, string]> = {
  'neighbor.dallae': [
    '문 앞에 꽃을 놓았어요. 들어오는 손님 얼굴이 다르더라니까요!',
    '처마에 등을 달았어요. 이제 밤손님도 길을 안 잃어요.',
    '간판을 새로 걸었어요. 금칠을 했는데… 너무 번쩍거리나요? 저는 좋아요!',
  ],
  'neighbor.moru': [
    '꽃이라니, 대장간에. …흠. 쇳내가 덜 나는 것 같기도 하군.',
    '등을 다니 밤에도 두드릴 수 있겠어. 잠은 언제 자느냐고? 허허.',
    '금 간판은 내가 직접 두드렸네. 자네 몫의 망치 자국도 하나 넣었지.',
  ],
  'neighbor.daepae': [
    '화분 짰어! 톱밥이 거름이 되더라. 일석이조지?',
    '등갓은 내가 깎았어. 나뭇결이 비쳐서 벽에 숲이 생겨.',
    '간판 봐! 못을 하나도 안 썼어. 백 년은 갈 거야.',
  ],
  'neighbor.neoksal': [
    '자네가 나한테 돈을? 하하, 후회할 걸세. 내가 더 벌 테니!',
    '등을 달았더니 자네 좌판이 어두워 보이지 않나? 농담일세, 농담!',
    '금 간판일세. 이걸로 우리가 비긴 셈 치지. 아니, 내가 조금 이겼나?',
  ],
  'neighbor.noeul': [
    '배에 꽃을 다 실어 보네. 물새들이 따라오더군.',
    '뱃머리에 등을 달았네. 돌아오는 배가 멀리서도 보인다네.',
    '배 이름을 새로 새겼네. 금빛으로. 이름은… 나중에 타 보면 알려 주지.',
  ],
  'neighbor.mulgyeol': [
    '가게 앞에 꽃을 심었어! 바닷바람에도 안 지는 걸로 골랐지.',
    '등을 다니까 할머니들이 해 져도 안 집에 가셔. 이야기가 끝이 없어!',
    '새 간판 멋지지? 전복 껍데기를 갈아 넣어서 물속처럼 반짝여.',
  ],
};

export const houseText = {
  locked: '상단은 큰상인이 되면 꾸릴 수 있습니다.',
  help: '마을마다 지점을 열고 이웃이나 일꾼을 앉히세요. 지점이 있는 옆 마을로 짐을 보내면 하룻밤 뒤에 맡은 이가 팔아 돈을 보내옵니다. 가끔 길에서 도적에게 붙들리는데, 짐은 잃지 않고 그대로 기다립니다. 그 숲으로 가서 구하면 더 비싸게 팔아 옵니다.',
  open: (region: string, money: string) => `${region} 지점 열기 (${money})`,
  here: (region: string) => `${region} 지점`,
  noHead: '맡은 이가 없습니다',
  headPick: '누구에게 맡길까요?',
  power: (pct: number) => `시세의 ${pct}%에 팝니다`,
  sold: (money: string) => `지금까지 ${money} 팔았습니다`,
  leave: '자리 비우기',
  change: '맡은 이 바꾸기',
  noOne: '맡아 줄 이가 없습니다. 일꾼을 고용하거나 이웃과 더 친해지세요(하트 3개).',
  crewNote: '일꾼을 앉히면 일터를 떠나고 일당이 들지 않습니다. 짐을 팔 때마다 솜씨가 늡니다.',
  sendTo: '보낼 곳',
  noBranch: (region: string) => `${region}에 가서 지점을 열어야 합니다`,
  emptyHead: (region: string) => `${region} 지점을 맡은 이가 없습니다`,
  way: (region: string) => `짐이 ${region} 쪽으로 가는 중입니다. 오늘 밤에 닿습니다`,
  held: (region: string, field: string) =>
    `${region} 쪽으로 가던 짐이 ${field}에서 도적에게 붙들렸습니다! 걸어가서 구해 주세요`,
  saved: (region: string) => `구해 낸 짐이 ${region} 쪽으로 가고 있습니다. 오늘 밤에 닿습니다`,
  volume: (n: number, max: number) => `수레 ${n}/${max}`,
  guess: (money: string) => `어림 ${money}`,
  unknown: '그곳 시세를 아직 모릅니다',
  send: '짐 보내기',
  sent: (region: string) => `소방울 소리를 내며 ${region} 쪽으로 떠났습니다!`,
  opened: (region: string) => `${region}에 우리 지점이 생겼습니다!`,
  headed: (name: string) => `${withJosa(name, '이', '가')} 지점을 맡았습니다. “맡겨 주세요!”`,
  left: '지점을 비웠습니다.',
  empty: '창고에 보낼 물건이 없습니다.',
  qty: (name: string) => `${name} 보낼 수`,
};

export const tradeReport = {
  rent: (money: string) => `큰장 자릿세 ${money}`,
  share: (money: string) => `이웃 가게에서 나눈 이익 ${money}`,
  sold: (region: string, qty: number, money: string) =>
    `${region} 지점에서 짐 ${qty}개를 팔아 ${money}`,
  held: (region: string, field: string) =>
    `${region} 쪽으로 가던 짐이 ${field}에서 도적에게 붙들렸습니다! 잃지는 않습니다. 구하러 가 주세요`,
};
