/** 도깨비 야시장(M9-30i)의 글. 뒤에서 받는 묶음에서만 쓴다 */
import type { Temper } from '../core/night';

export const nightText = {
  sign: '창밖 멀리 파란 불빛이 어른거려요. 도깨비 야시장이 섰어요!',
  how: '도깨비는 돈을 싫어해서 물건끼리만 바꿔요. 오늘 밤 한 번만 들를 수 있고, 시간은 들지 않아요.',
  go: '야시장에 들른다',
  back: '야시장으로 돌아간다',
  gone: '오늘 밤 야시장에는 다녀왔어요.',
  help: '도깨비를 눌러 말을 걸어요. 말투를 보면 조를 만한 도깨비인지 알 수 있어요. 시간 제한은 없어요.',
  bout: '밤 · 도깨비 씨름',
  over: '야시장에서 돌아왔어요',
  none: '바꾼 것 없이 구경만 하고 왔어요.',
  worth: (gave: string, got: string) => `값으로 치면 ${gave}어치를 주고 ${got}어치를 받았어요.`,
  won: '씨름에서 도깨비를 넘어뜨렸어요!',
  lost: '씨름에서 졌어요. 다음 야시장에서 다시 붙을 수 있어요.',
  prize: (emoji: string, name: string) => `${emoji} ${name}. 집의 방에 놓을 수 있어요`,
  sleep: '잠자리에 든다',
  stay: '조금 더 있다 잔다',
};

/** 성미를 드러내는 말투. 통 큰 이 / 욱하는 이 / 변덕스러운 이 */
export const nightLines: Record<Temper, readonly [string, string, string]> = {
  big: [
    '허허, 많고 적고가 뭐 대수라고!',
    '에라, 기분이다! 골라 봐, 골라 봐!',
    '도깨비 인심이 어디 가나. 허허!',
  ],
  hot: ['두말하지 마. 난 두말이 제일 싫어.', '자꾸 재지 말고 얼른 정해!', '흥, 싫으면 관두든가!'],
  coin: [
    '좋을까? 나쁠까? 히히, 나도 몰라!',
    '방금은 줄까 했는데, 지금은 또 모르겠네.',
    '동전을 던져 볼까? 아차, 돈은 싫지!',
  ],
};
export const nightLabels: Record<string, string> = {
  'title.night': '밤 · 도깨비 야시장',
  'g.pick': '누구와 바꿔 볼까요? 도깨비를 눌러 주세요',
  'g.want': '내가 줄 것',
  'g.give': '받을 것',
  'g.have': '가진 것 {n}',
  'g.trade': '바꾼다',
  'g.more': '조금만 더!',
  'g.moreSub': '한 번만 졸라 봐요',
  'g.yes': '“옜다, {n}개 더!”',
  'g.no': '“에잇, 안 해!” 판을 걷어 버렸어요',
  'g.done': '바꿨다! 도깨비가 껄껄 웃는다',
  'g.short': '줄 것이 모자라요',
  'g.full': '창고에 자리가 없어요',
  'g.closed': '판을 걷었어요',
  'g.wrestle': '🤼 씨름 한판',
  'g.wrestleSub': '{name}',
  'g.leave': '자러 간다',
  'g.leaveSub': '오늘 밤 장보기를 마쳐요',
  'over.won': '잘 놀았다!',
  'over.lost': '잘 놀았다!',
};
