/** 맞수와 겨루기(M9-82): 마을에서 말을 걸었을 때의 창과 이긴 뒤의 창 */
import { withJosa } from './format';

interface Skill {
  emoji: string;
  name: string;
  how: string;
  /** 바로 써 보러 가는 단추 */
  go: string;
}
interface RivalWords {
  /** 판마다 덤비는 말 */
  dare: readonly string[];
  /** 다 이긴 뒤 */
  fun: string;
  /** 판마다 이기면 열리는 것 */
  opens: readonly string[];
  skill: Skill;
  goDoor: string;
}
export const rivalText = {
  title: '겨루기',
  go: '겨루자!',
  later: '나중에',
  close: '좋아!',
  round: (n: number, all: number) => `${n}번째 판 · 모두 ${all}판`,
  won: (name: string) => `${withJosa(name, '을', '를')} 이겼다!`,
  learned: '배운 재주',
  teaches: '배울 재주',
  forfeit: {
    'neighbor.daepae': '대패는 저녁까지 톱밥을 머리에 이고 다녀요.',
    'neighbor.neoksal': '넉살은 저녁까지 "자네가 최고일세!"를 외쳐요.',
  } as Record<string, string>,
  mine: {
    'neighbor.daepae': '졌으니 저녁까지 톱밥을 머리에 이고 다녀요. 언제든 다시 덤벼요.',
    'neighbor.neoksal': '졌으니 저녁까지 "넉살이 최고!"를 외쳐요. 언제든 다시 덤벼요.',
  } as Record<string, string>,
  more: '며칠 뒤에 더 센 판으로 다시 부른대요.',
  end: '이제 둘도 없는 친구예요. 심심하면 또 겨뤄요.',
  notice: (name: string) => `${name} 목소리다! "이봐, 이번엔 안 져. 한 판 더 해!"`,
  gave: (name: string) => `${name}의 선물`,
  again: (name: string) => `재미로 한 판: ${name}`,
  meet: (name: string) => `${name}에게 가기`,
  who: {
    'neighbor.daepae': {
      dare: [
        '공방 쓰고 싶어? 나랑 나무 하나만 켜자. 마지막 결을 켜는 사람이 이기는 거야.',
        '큰 나무를 구했어. 이번엔 나도 톱을 잡을 거야.',
        '통나무 셋이야. 맨 끝 나무를 떨어뜨리는 사람이 이겨.',
      ],
      fun: '또 켜고 싶어? 나무는 얼마든지 있어.',
      opens: [
        '공방이 열려요: 말리기·부엌·나무 짜기',
        '통나무 셋을 겨루는 마지막 판',
        '이긴 나무로 만든 것이 마을에 놓여요',
      ],
      skill: {
        emoji: '🌲',
        name: '나무 넘기기',
        how: '숲에서 나무 앞에 서서 공격하면 내가 보는 쪽으로 쓰러져요. 그 줄에 있던 적은 깔리고, 물 위로 넘기면 다리가 돼요. 노란 줄이 쓰러질 자리예요.',
        go: '대숲에서 해 보기',
      },
      goDoor: '공방 가기',
    },
    'neighbor.neoksal': {
      dare: [
        '이 장터에 좌판을 펴겠다고? 나보다 많이 남기면 내 옆자리를 내주지.',
        '표정 연습을 했네. 이번엔 내 부채를 믿지 말게.',
      ],
      fun: '심심하면 한 판 하세. 이번엔 안 밑지네.',
      opens: [
        '좌판이 열려요: 손님과 흥정해서 비싸게 팔기',
        '골목·큰길 가게를 빌려 직접 볼 수 있어요',
      ],
      skill: {
        emoji: '🙅',
        name: '안 팔아!',
        how: '좌판 한 판에 한 번, 비싸다는 손님에게 "안 팔아!" 하고 돌려세워요. 욕심이 나서 되돌아와 더 비싸게 사요. 많이 사는 손님에게 쓰세요.',
        go: '좌판에서 해 보기',
      },
      goDoor: '좌판 가기',
    },
  } as Record<string, RivalWords>,
} as const;
