/** 저녁의 일을 여는 주막 창의 글(M9-76). 판 안의 글은 togetherText */
import type { EveId } from '../data/together';

export const eveText = {
  names: {
    fire: '불 지피기',
    salt: '소금 붓기',
    chair: '의자 고치기',
    brawl: '씨름꾼 쫓아내기',
    tusk: '엄니 거는 날',
  } satisfies Record<EveId, string>,
  emoji: { fire: '🔥', salt: '🧂', chair: '🪑', brawl: '🥄', tusk: '🍻' } satisfies Record<
    EveId,
    string
  >,
  ask: {
    fire: '고기는 구했는데 불이 말을 안 들어요. 저녁 손님 오기 전에 같이 좀 봐 줄래요?',
    salt: '오늘은 산나물 국이에요. 나물만 구해다 줘요. 간은 내가 볼게요.',
    chair: '손님은 느는데 성한 의자가 없어요. 나무토막 두 개면 고칠 수 있는데.',
    brawl: '저기… 구석에 앉은 손님 셋이 좀 커요. 오늘은 내 옆에 있어 줄래요?',
    tusk: '잠깐. 너 허리에 그거… 멧돼지 엄니야? 그 큰 놈을? 이리 줘 봐.',
  } satisfies Record<EveId, string>,
  /** 오늘 일을 마친 뒤, 다음에 쓸 것까지 부탁한다 */
  tomorrow: {
    fire: '내일 저녁에도 올 거죠?',
    salt: '오늘은 고마웠어요. 내일은 산나물 국이에요. 도라지나 더덕 세 뿌리만 구해다 줄래요?',
    chair: '오늘은 고마웠어요. 내일은 의자를 고쳐요. 나무토막 두 개만 들고 와요.',
    brawl: '오늘은 고마웠어요. 내일 저녁에도 올 거죠?',
    tusk: '그 엄니, 내일 저녁에 다들 모이면 걸자. 잃어버리지 마.',
  } satisfies Record<EveId, string>,
  morning: '낮에는 손님이 없어요. 저녁에 와요.',
  calm: '왔어요? 국 식기 전에 앉아요.',
  evening: (hour: number) => `저녁 ${hour - 12}시부터`,
  later: '다음 날 저녁에',
  busy: '하던 일을 먼저 마쳐요',
  go: '지금 시작',
  where: {
    salt: '산나물은 뒷산에서 캐요.',
    chair: '떠내려온 나무는 낚시하다 가끔 걸려 올라와요.',
  } as Partial<Record<EveId, string>>,
  soup: '저녁 국 한 그릇',
  soupNote: '다친 펫이 말끔히 나아요',
  soupAte: (n: number) => (n ? `따끈하다! 펫 ${n}마리가 다 나았어요.` : '따끈하다! 다들 든든해요.'),
  box: '🍱 오늘 아침 도시락은 허리춤에 들어 있어요. 싸우다 먹으면 체력이 절반 차요.',
  again: '지난 저녁 다시 해 보기',
  result: {
    stopped: '오늘은 여기까지',
    stay: '잃은 것은 없어요. 다시 해도 돼요.',
    close: '주막으로',
    again: '다시 하기',
    first: '처음부터',
    from: (name: string) => `${name}부터`,
    brawl: ['첫 손님', '둘째 손님', '맏형'],
    tusk: ['처음', '두 번 들이받기', '날아오르기', '건배'],
    next: {
      fire: '이제 저녁마다 국을 얻어먹을 수 있어요.',
      salt: '내일부터 아침마다 도시락이 허리춤에 들어 있어요.',
      chair: '주막 마당에도 의자가 놓였어요.',
      brawl: '이제 달래가 반말을 해요.',
      tusk: '다음 놈이 보고 그냥 가겠죠.',
    } satisfies Record<EveId, string>,
  },
} as const;
