/** 펫 가르치기·장비·빛깔·새끼(M9-04)의 글. 뒤에서 받는 묶음에서만 쓴다 */
import { withJosa } from './format';

export const petText = {
  tabs: { grow: '키우기', skill: '재주', gear: '장비', look: '모습', kin: '새끼' },
  /** 놀아 주기 판 */
  play: {
    title: '함께 놀기',
    helpTouch: '손가락으로 문질러 쓰다듬고, 펫이 보여 준 몸짓을 쓸거나 화살표를 눌러 따라 하세요.',
    helpPointer:
      '마우스로 문질러 쓰다듬고, 화살표나 방향키로 몸짓을 따라 하세요. 키보드는 방향키로 고르고 스페이스를 누르고 있으면 됩니다.',
    labels: {
      rub: '쓰다듬어 주세요. 어디를 좋아할까요?',
      'rub.love': '{sound} 거기예요, 거기!',
      'rub.like': '음, 나쁘지 않은가 봐요',
      'rub.no': '거긴 간지러운가 봐요. 다른 데를 찾아봐요',
      show: '{name}의 몸짓을 잘 보세요',
      again: '다시 한번 보여 줄게요. 천천히!',
      copy: '같은 차례로 따라 해 주세요',
      over: '{sound} 한 뼘 더 친해졌어요!',
      joy: '좋아하는 만큼',
      tap: '눌러서 돌아가기',
    },
  },
  skill: {
    slots: (on: number, max: number) => `끼운 재주 ${on}/${max}`,
    none: '아직 익힌 재주가 없어요. 아래에서 가르칠 재주를 골라 함께 놀아 주세요.',
    go: (hours: number) => `함께 놀아 주기 (${hours}시간)`,
    goal: (name: string) => `지금 가르치는 재주: ${name}`,
    noGoal: '가르칠 재주를 고르면 놀 때마다 하트가 쌓여요. 고르지 않아도 친해져요.',
    group: { fight: '싸울 때', field: '길에서', work: '일할 때' },
    groupHint: {
      fight: '맨 앞에서 싸우는 펫의 것이 들어요',
      field: '곁에서 걷는 두 마리의 것이 들어요. 같은 재주는 하나만 들어요',
      work: '곁에서 걷는 두 마리의 것이 들어요. 같은 재주는 하나만 들어요',
    },
    teach: '이걸 가르치기',
    teaching: '가르치는 중',
    put: '끼우기',
    take: '빼기',
    on: '끼움',
    known: '익힘',
    from: (grade: string) => `${grade}부터`,
    learned: (name: string, skill: string) =>
      `${withJosa(name, '이', '가')} ${withJosa(skill, '을', '를')} 익혔어요!`,
    played: (hearts: number, left: number | null) =>
      `${'❤️'.repeat(hearts)}${left === null ? ' 더 친해졌어요!' : ` 앞으로 ${left}개면 익혀요`}`,
    show: (pay: string) => `장날 무대에서 뽐내기 ${pay}`,
    showed: (name: string, pay: string) =>
      `모두가 손뼉을 쳤어요! ${withJosa(name, '이', '가')} ${pay}을 벌었어요.`,
    showDone: '오늘 무대는 끝났어요. 다음 장날에 또 나가요.',
    duel: {
      power: (n: number) => `재주의 힘 +${n}%`,
      ms: (n: number) => `재주가 ${n}% 더 오래 가요`,
      pace: (n: number) => `싸울 때 걸음 +${n}%`,
      quick: (n: number) => `재주를 ${n}% 더 자주 부려요`,
    },
  },
  gear: {
    hint: '목걸이·안장·방울은 싸움에 나선 펫의 것이 들어요. 언제든 다른 펫에게 옮겨 걸 수 있어요.',
    bare: '안 걸었어요',
    make: (money: string) => `새로 만들기 ${money}`,
    better: (tier: number, money: string) => `${tier}단계로 키우기 ${money}`,
    best: '끝까지 키웠어요',
    tier: (name: string, n: number) => `${name} ${n}단계`,
    on: '이 펫에게 걸기',
    off: '풀기',
    wornBy: (name: string) => `${withJosa(name, '이', '가')} 걸고 있어요`,
    free: '걸 수 있어요',
    gem: '보석 박기',
    noGem: '박을 보석이 없어요. 바위굴에서 캘 수 있어요.',
    pull: (name: string) => `${name} 빼기`,
    made: (name: string) => `${withJosa(name, '이', '가')} 반짝반짝 완성됐어요!`,
  },
  look: {
    name: '이름',
    rename: '이름 짓기',
    named: (name: string) => `이제 ${withJosa(name, '이라고', '라고')} 불러요!`,
    coats: '숨은 빛깔',
    coatHint:
      '알맞은 때에 함께 놀아 주면 빛깔을 하나씩 찾아요. 모습만 바뀌고, 찾은 것은 사라지지 않아요.',
    plain: '처음 빛깔',
    found: (name: string, coat: string) =>
      `${name}에게서 숨은 ${withJosa(coat, '을', '를')} 찾았어요!`,
    bond: (n: number) => `친한 정도 ${n}`,
  },
  kin: {
    hint: (bond: number, days: number) =>
      `친한 정도가 ${bond}이 넘은 두 마리가 둥지를 틀면 ${days}일 뒤에 새끼가 태어나요. 빛깔과 재주를 하나씩 골라 물려줘요. 부모는 하던 일을 그대로 해요.`,
    mythic: '하늘이 내린 펫은 세상에 하나뿐이라 둥지를 틀지 않아요.',
    shy: (name: string, now: number, need: number) =>
      `${withJosa(name, '은', '는')} 아직 수줍어해요 (친한 정도 ${now}/${need}). 함께 놀아 주세요.`,
    noMate: '짝이 될 만큼 친한 펫이 하나 더 있어야 해요.',
    mate: '짝',
    kind: '모습',
    coat: '물려줄 빛깔',
    skill: '물려줄 재주',
    nothing: '없음',
    go: '둥지 틀기',
    made: (days: number) => `둘이 나란히 둥지를 틀었어요. ${days}일 뒤에 만나요!`,
    wait: (days: number) => `둥지에 새끼가 있어요. ${days}일 뒤에 태어나요.`,
    ready: '둥지에서 소리가 나요!',
    meet: '새끼 만나기',
    born: (name: string) => `${withJosa(name, '이', '가')} 태어났어요! 이름을 지어 주세요.`,
    of: (a: string, b: string) => `${withJosa(a, '과', '와')} ${b}의 새끼`,
  },
  favor: {
    title: '하루 한 번 큰 부탁',
    ask: '부탁하기',
    pick: '다시 불러낼 보스',
    tomorrow: (name: string) =>
      `${withJosa(name, '이', '가')} 쉬고 있어요. 내일 다시 부탁할 수 있어요.`,
    flights: (n: number) => `오늘 ${n}번 더 날 수 있어요. 고갯길이나 뱃길에서 떠나세요.`,
    called: (field: string) => `${field}의 문이 오늘 열려 있어요!`,
    idle: {
      mend: '닳은 장비가 없어요',
      haul: '옮길 짐이나 빈자리가 없어요',
      flow: '줄어든 일터가 없어요',
      track: '찾을 흔적이 없어요',
      recall: '문이 닫힌 보스가 없어요',
      ripen: '자라는 밭이 없어요',
      market: '떨어진 값이 없어요',
      flight: '부탁하기',
      sun: '아직 아침이에요',
    },
    done: {
      mend: (n: number, _w: string) => `가마가 활활! 장비 ${n}개가 새것처럼 반짝여요!`,
      haul: (n: number, _w: string) => `은실을 타고 짐 ${n}개가 건너왔어요!`,
      flow: (n: number, _w: string) => `콸콸! 일터 ${n}곳이 가득 찼어요!`,
      track: (_n: number, where: string) =>
        where ? `오늘 ${where}에 특이한 적이 나왔대요!` : '큰 사냥의 흔적을 물어 왔어요!',
      recall: (_n: number, foe: string) => `불꽃이 피어올라요! 오늘 ${foe}, 한 번 더!`,
      ripen: (n: number, _w: string) => `보름달이 떴어요! ${n}칸이 모두 익었어요!`,
      market: (n: number, _w: string) => `구름 손님이 몰려와요! 물건 ${n}가지 값이 돌아왔어요!`,
      flight: (n: number, _w: string) => `날개를 폈어요! 오늘 ${n}번, 어디든 단숨에!`,
      sun: (n: number, _w: string) => `해를 붙잡았어요! 오늘이 ${n}시간 길어졌어요!`,
    },
  },
} as const;
