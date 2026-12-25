/** 뒤뜰(과수원·목장·벌치기, M9-30e)의 글. 밭 창과 함께 뒤에서 받는다 */
import { withJosa } from './format';

export const groveText = {
  tab: '뒤뜰',
  spot: (n: number) => `나무 자리 ${n}`,
  emptySpot: '빈 나무 자리',
  emptyPen: '빈 우리',
  emptyHive: '벌통 자리',
  ready: (n: number) => `${n}개`,
  gather: (hours: number) => `모두 거두기 (${hours}시간)`,
  gathered: (list: string, more: number) =>
    `${list}${more > 0 ? ` 말고도 ${more}가지를 더` : '를'} 거뒀어요.`,
  gold: '금빛 달걀이 섞여 있었어요!',
  nothing: '아직 거둘 것이 없어요. 자고 나면 조금씩 열려요.',
  help: [
    '제철이 되면 나무는 날마다, 짐승은 며칠마다, 벌통은 꽃이 피어 있을 때 저절로 모여요.',
    '바빠서 못 와도 죽거나 줄지 않아요. 네 번 거둘 만큼 쌓이면 거둘 때까지 기다려요.',
    '짐승은 하루에 한 번씩 쓰다듬고 먹이를 주면 하트가 차요. 하트가 둘, 넷이 되면 품질이 오르고, 다섯이면 한 개씩 더 줘요.',
  ],
  tree: {
    choose: '심을 나무를 고르세요',
    plant: (name: string) => `${name} 심기`,
    planted: (name: string, days: number) =>
      `${withJosa(name, '을', '를')} 심었어요. ${days}일이면 다 자라요.`,
    growing: (days: number) => `다 자라려면 ${days}일`,
    bears: (season: string, item: string, qty: number) => `${season}마다 ${item} 하루 ${qty}개`,
    onTree: (item: string, n: number) => `${item} ${n}개가 달려 있어요`,
    asleep: (season: string) => `${season}을 기다리고 있어요`,
    none: '내일이면 새로 열려요',
    graft: '✂️ 가지 접붙이기',
    graftHelp: '다 자란 다른 나무의 가지를 붙이면 한 나무에 두 가지 과일이 열려요.',
    graftWait: '다른 나무가 다 자라면 가지를 붙여 한 나무에 두 과일을 열 수 있어요.',
    grafted: (name: string) => `${name} 가지를 붙였어요. 이제 두 과일이 함께 열려요!`,
    fell: '나무 베기',
    fellSure: '정말 벨까요? 달린 과일도 사라져요',
    felled: '자리를 비웠어요.',
  },
  animal: {
    choose: '데려올 짐승을 고르세요',
    gives: (every: number, item: string, qty: number) =>
      `${every === 1 ? '날마다' : `${every}일마다`} ${item} ${qty}개`,
    buy: (name: string) => `${name} 데려오기`,
    bought: (name: string) => `${withJosa(name, '이', '가')} 뒤뜰에 왔어요!`,
    hearts: (n: number) => `하트 ${n}개`,
    waiting: (item: string, n: number) => `${item} ${n}개를 모아 뒀어요`,
    next: '아직 모으는 중이에요',
    stroke: '쓰다듬기',
    stroked: '오늘은 쓰다듬었어요',
    feed: '먹이 주기',
    fed: '오늘은 배불러요',
    noFeed: '밭에서 거둔 작물을 가져오면 먹일 수 있어요.',
    likes: (item: string) => `${withJosa(item, '을', '를')} 가장 좋아해요`,
    unknown: '무엇을 가장 좋아하는지 이것저것 먹여 보세요.',
    happy: (name: string) => `${withJosa(name, '이', '가')} 눈을 가늘게 뜨고 기대 와요.`,
    ate: (name: string) => `${withJosa(name, '이', '가')} 맛있게 먹었어요.`,
    loved: (name: string, item: string) =>
      `${withJosa(name, '이', '가')} 껑충껑충 뛰어요! ${withJosa(item, '을', '를')} 가장 좋아하는군요.`,
    up: (n: number) => ` 하트가 ${n}개가 됐어요!`,
    name: '이름',
    rename: '이름 짓기',
    renamed: (name: string) => `이제 ${name}라고 부를게요.`,
    part: (price: string) => `이웃 농장에 보내기 (+${price})`,
    partSure: '정말 보낼까요? 다시 데려올 수 없어요',
    parted: (name: string) => `${withJosa(name, '은', '는')} 이웃 농장에서 잘 지낼 거예요.`,
  },
  hive: {
    choose: '벌통을 놓을 꽃자리를 고르세요',
    set: '벌통 놓기',
    done: (flower: string) => `${flower}에 벌통을 놓았어요. 벌들이 부지런히 오가요.`,
    honey: (item: string, n: number) => `${item} ${n}병이 모였어요`,
    open: '벌들이 꿀을 모으고 있어요',
    shut: '지금은 꽃이 없어 벌들이 쉬어요. 다른 꽃자리로 옮겨 보세요.',
    always: '늘',
    orchard:
      '과수원 옆에 두면 나무마다 과일이 하루 한 개씩 더 열려요. 다 자란 나무가 있어야 꿀이 모여요.',
    move: '여기로 옮기기',
    moveHelp: '옮기면 모으던 꿀은 두고 가요. 먼저 거두세요.',
  },
};

/** 데려올 때 저절로 붙는 이름. 바꿀 수 있다 */
export const ANIMAL_NAMES = [
  '콩떡',
  '몽실',
  '점순',
  '보리',
  '누룽지',
  '구름',
  '깜장',
  '단풍',
  '복실',
  '송이',
  '하품',
  '꽃님',
];
/** 저마다의 버릇 */
export const QUIRKS = [
  '해가 지면 꼭 울타리 끝에 서서 노을을 봐요.',
  '낮잠을 자다가 제 코 고는 소리에 놀라 깨요.',
  '비가 오면 신이 나서 웅덩이만 골라 밟아요.',
  '발소리를 알아듣고 제일 먼저 마중 나와요.',
  '다른 친구가 먹는 걸 보면 꼭 제 것도 달라고 해요.',
  '나비를 쫓다가 여물통에 자주 빠져요.',
  '쓰다듬다 손을 멈추면 머리로 툭 밀어요.',
];
