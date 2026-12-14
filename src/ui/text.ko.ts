// UI 공용 문구. 콘텐츠(물건·지역·등급 등) 이름은 src/data/*.json에 둔다.
export const text = {
  gameTitle: '물빛나루 장돌뱅이',
  gameSubtitle: '노가다로 벌고, 굴려서 불리고, 장터의 어른이 되자',
  currency: '냥',

  nav: {
    label: '주 메뉴',
    work: '일터',
    market: '장터',
    assets: '재산',
    town: '마을',
    more: '더보기',
  },

  status: {
    label: '오늘 상태',
    day: (day: number) => `${day}일차`,
    seasonDay: (season: string, dayInSeason: number) => `${season} ${dayInSeason}일`,
    marketDay: '장날',
    marketDayIn: (days: number) => `장날 ${days}일 전`,
    clock: (hour: number) => `${hour}시`,
    hoursLeft: (hours: number) => `${hours}시간 남음`,
    dayOver: '해가 졌어요',
    money: '현금',
    grade: '등급',
  },

  screens: {
    work: { title: '일터', intro: '노가다로 돈을 법니다. 한 판에 1시간이 걸립니다.' },
    market: { title: '장터', intro: '잡은 물건을 팝니다. 한꺼번에 많이 팔수록 값이 떨어집니다.' },
    assets: { title: '재산', intro: '가진 물건과 예금, 도구를 봅니다.' },
    town: { title: '마을', intro: '은행과 가게, 의뢰가 있는 곳입니다.' },
    more: { title: '더보기', intro: '저장·불러오기와 설정입니다.' },
    comingSoon: '곧 열립니다.',
  },

  panel: {
    label: '곁들임 정보',
    inventory: '가진 물건',
    inventoryEmpty: '가진 물건이 없습니다.',
    qty: (n: number) => `${n}개`,
    age: (days: number) => (days === 0 ? '오늘' : `${days}일 지남`),
    lastReport: '어제 정산',
    earned: '번 돈',
    spent: '쓴 돈',
  },

  boot: {
    storageWarning:
      '이 브라우저에서는 진행 상황이 저장되지 않습니다(시크릿 모드 등). 더보기에서 저장 코드를 내보내 두세요.',
    corruptTitle: '저장을 읽지 못했어요',
    corruptBody:
      '저장된 진행 상황이 손상됐습니다. 백업에서 이어 하거나 새 게임을 시작할 수 있습니다. 손상된 저장은 백업으로 옮겨 둡니다.',
    backupTitle: '백업',
    backupItem: (index: number) => `백업 ${index + 1}`,
    backupSummary: (day: number, money: string) => `${day}일차 · 현금 ${money}`,
    backupBroken: '읽을 수 없음',
    restore: '이 백업으로 이어 하기',
    newGame: '새 게임 시작',
  },

  buildInfoLabel: '버전',
} as const;
