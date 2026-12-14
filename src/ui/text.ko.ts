// UI 공용 문구. 콘텐츠(물건·지역·등급 등) 이름은 src/data/*.json에 둔다.
import type { RejectReason } from '../core/events';

/** 액션이 거부된 이유 → 화면 문구 */
const reject: Record<RejectReason, string> = {
  'unknown-tool': '없는 도구입니다.',
  'tool-not-owned': '가지고 있지 않은 도구입니다.',
  'not-enough-money': '돈이 모자랍니다.',
  'not-enough-time': '오늘 남은 시간이 모자랍니다.',
  locked: '아직 열리지 않았습니다.',
  'invalid-amount': '수량이 올바르지 않습니다.',
  'job-in-progress': '진행 중인 판이 있습니다.',
  'no-active-job': '진행 중인 판이 없습니다.',
  'unknown-item': '없는 물건입니다.',
  'not-enough-items': '물건이 모자랍니다.',
  spoiled: '상한 물건은 팔 수 없습니다.',
  'deposit-cap': '예금 한도를 넘습니다.',
  'not-enough-deposit': '예금이 모자랍니다.',
  'unknown-job': '없는 노가다입니다.',
  'unknown-zone': '없는 구역입니다.',
  'no-tool': '장착한 도구가 없습니다.',
  'invalid-result': '판 결과가 올바르지 않아 반영하지 못했습니다.',
};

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
    lab: {
      title: '입력 연습',
      intro:
        '미니게임 조작(누르기·떼기·길게 누르기·좌우 끌기)이 이 기기에서 잘 되는지 확인합니다. 보상은 없습니다.',
    },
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

  reject,

  work: {
    roundInfo: (seconds: number, hours: number) => `한 판 ${seconds}초 · 게임 시간 ${hours}시간`,
    tool: '장착한 도구',
    noTool: '없음',
    zone: '낚시 자리',
    zoneLocked: (grade: string) => `'${grade}' 등급부터`,
    locked: '잠김',
    start: (hours: number) => `한 판 하기 (${hours}시간)`,
    noTime: '오늘은 해가 졌습니다. 잠자고 내일 이어 하세요.',
    howTo: '하는 법',
    pending:
      '끝내지 못한 판이 있습니다(새로고침 등). 같은 판을 다시 시작하거나, 시간을 쓰지 않고 그만둘 수 있습니다.',
    resume: '다시 시작',
    cancel: '그만두기',
    resultTitle: '방금 판 결과',
    resultNothing: '아무것도 낚지 못했습니다.',
    resultItem: (label: string, qty: number) => `${label} ${qty}마리`,
    resultCasts: '던진 횟수',
    resultFails: '놓친 것',
    resultFailDetail: (spooked: number, missed: number, broke: number, escaped: number) =>
      `조급함 ${spooked} · 늦음 ${missed} · 끊김 ${broke} · 달아남 ${escaped}`,
    resultSell: '잡은 고기는 장터에서 팝니다. 날이 지날수록 신선도가 떨어집니다.',
    sleepTitle: '하루 마치기',
    sleepHelp: '잠자면 하루를 정산하고 다음 날 아침 8시로 넘어갑니다. 남은 시간은 사라집니다.',
    sleep: '잠자기',
    slept: (day: number) => `${day}일차 아침이 밝았습니다.`,
  },

  market: {
    where: (region: string) => `${region} 장터`,
    marketDayToday: '오늘은 장날: 값이 오르고, 많이 팔아도 덜 떨어집니다.',
    marketDayIn: (days: number) => `다음 장날까지 ${days}일`,
    fee: (percent: number) => `판매 수수료 ${percent}%`,
    sellTitle: '내 물건 팔기',
    nothingToSell: '팔 물건이 없습니다. 일터에서 낚시를 해 보세요.',
    owned: (n: number) => `${n}개 있음`,
    age: (days: number) => (days === 0 ? '오늘 잡음' : `${days}일 지남`),
    freshness: (percent: number) => `신선도 ${percent}%`,
    unitNow: (price: string) => `지금 개당 ${price}`,
    sell: '팔기',
    close: '닫기',
    qtyLabel: '팔 수량',
    less: '하나 덜',
    more: '하나 더',
    all: '전부',
    preview: '예상 수입',
    previewDetail: (avg: string, last: string, fee: string) =>
      `개당 평균 ${avg} · 마지막 한 개 ${last} · 수수료 ${fee}`,
    saturation: (percent: number) =>
      `한꺼번에 많이 팔면 값이 떨어집니다: 시세의 ${percent}%만 받습니다. 나눠 팔면(다음 날, 장날) 더 받을 수 있어요.`,
    confirm: (qty: number, money: string) => `${qty}개 팔기 (${money})`,
    sold: (name: string, qty: number, money: string) =>
      `${name} ${qty}개를 팔아 ${money}을 받았습니다.`,
    pricesTitle: '오늘 시세',
    pricesHelp: '시세는 날마다 조금씩 오르내리고, 많이 팔린 물건은 하루에 절반씩 회복합니다.',
    colItem: '물건',
    colPrice: '오늘',
    colChange: '어제보다',
    colTrend: '7일',
    trendLabel: (values: string) => `최근 시세: ${values}`,
    flooded: (percent: number) => `많이 풀림 −${percent}%`,
    noChange: '—',
  },

  fishing: {
    title: '나루 낚시',
    steps: [
      '누르고 있으면 힘 게이지가 오르내립니다. 떼는 순간의 힘만큼 멀리 던집니다. 멀리 던질수록 큰 고기가 잘 물지만 오래 기다립니다.',
      '찌가 살짝 떨리는 건 건드림입니다. 참으세요. 찌가 쑥 잠기고 ‘!’가 뜨면 바로 누르세요.',
      '누르면 감기(장력↑), 떼면 풀기(장력↓). 장력을 초록 구간에 두면 고기가 끌려옵니다. 너무 세면 줄이 끊어지고, 너무 느슨하면 달아납니다.',
    ],
    helpPointer: '마우스 왼쪽 버튼 또는 Space: 누르기·떼기 · Esc: 일시정지',
    helpTouch: '화면 아무 곳이나 누르기·떼기',
    labels: {
      basket: '바구니 {n}마리',
      ready: '누르고 있다가 떼면 던져요',
      charging: '떼면 던집니다',
      waiting: '찌를 보세요… 쑥 잠기면 누르기',
      bite: '지금 누르세요!',
      reeling: '누르면 감기 · 떼면 풀기',
      tooStrongHold: '너무 힘센 고기예요!',
      caught: '{fish} 낚았다!',
      spooked: '너무 일찍 당겼어요',
      missed: '입질을 놓쳤어요',
      broke: '줄이 끊어졌어요',
      escaped: '줄이 느슨해 달아났어요',
      tooStrong: '낚싯대가 못 버텨요 — 더 좋은 낚싯대가 필요해요',
      noBait: '오늘 이 판은 여기까지예요',
      tension: '장력 (초록 구간 유지)',
      near: '가까이',
      far: '멀리',
    },
  },

  /** 미니게임 공통 틀 */
  minigame: {
    pause: '일시정지',
    pausedTitle: '잠시 멈춤',
    pausedBody: '화면을 벗어나면 자동으로 멈춥니다. 남은 시간은 그대로입니다.',
    resume: '계속하기',
    finishNow: '지금 끝내기',
    stageLabel: '미니게임 화면',
  },

  lab: {
    linkTitle: '조작 확인',
    linkHelp: '미니게임 입력이 이 기기에서 잘 되는지 연습 화면에서 확인할 수 있습니다.',
    linkButton: '입력 연습 열기',
    start: '연습 시작',
    gameTitle: '입력 연습',
    help: '마우스 왼쪽 버튼 · 화면 터치 · Space로 누르고, 누른 채 좌우로 끌거나 ←·→ 키를 눌러 보세요. Esc는 일시정지.',
    resultTitle: '지난 연습 결과',
    labels: {
      presses: '누름',
      taps: '탭',
      longPresses: '길게 누름',
      drag: '끌기',
      hint: '누르고, 떼고, 끌어 보세요',
    },
    result: {
      presses: '누름',
      taps: '탭',
      longPresses: '길게 누름',
      cancels: '취소된 누름',
      dragDistance: '끈 거리',
      maxHoldMs: '가장 길게 누른 시간(ms)',
    },
  },

  save: {
    title: '저장',
    lastExport: (days: number | null) =>
      days === null
        ? '아직 저장을 내보낸 적이 없습니다. 기기를 옮기거나 브라우저가 저장을 지울 때를 대비해 가끔 내보내 두세요.'
        : days === 0
          ? '오늘 저장을 내보냈습니다.'
          : `마지막으로 내보낸 지 ${days}일 지났습니다.`,
    exportTitle: '내보내기',
    exportHelp:
      '코드를 복사해 메신저·메모로 옮기거나, 파일로 저장하세요. 다른 기기의 불러오기에 넣으면 이어서 할 수 있습니다.',
    copyCode: '저장 코드 복사',
    exportFile: '파일로 내보내기',
    codeLabel: '저장 코드',
    copied: '저장 코드를 복사했습니다.',
    copyFallback: '자동 복사가 안 됩니다. 아래 코드를 길게 눌러(또는 Ctrl+C) 복사하세요.',
    fileShared: '저장 파일을 공유했습니다.',
    fileDownloaded: '저장 파일을 내려받았습니다.',
    importTitle: '불러오기',
    importHelp: '저장 코드를 붙여넣거나 저장 파일을 고르세요. 바꾸기 전에 내용을 보여 드립니다.',
    pasteLabel: '저장 코드 붙여넣기',
    pastePlaceholder: 'NG1. 으로 시작하는 코드',
    read: '코드 읽기',
    chooseFile: '파일 고르기',
    previewTitle: '불러올 저장',
    previewDay: (day: number) => `${day}일차`,
    previewMoney: '현금',
    previewDeposit: '예금',
    previewGrade: '등급',
    previewSavedAt: '저장한 때',
    previewVersion: '버전',
    replace: '이 저장으로 바꾸기',
    replaceNote: '지금 진행 상황은 백업으로 옮겨 둡니다.',
    cancel: '취소',
    loaded: '불러왔습니다.',
    errors: {
      empty: '내용이 비어 있습니다.',
      'unknown-format':
        '저장 코드나 저장 파일이 아닙니다. NG1. 으로 시작하는 코드 전체를 넣었는지 확인하세요.',
      checksum: '코드가 잘렸거나 바뀌었습니다. 코드 전체를 다시 복사해 주세요.',
      corrupt: '저장 내용이 손상되어 읽을 수 없습니다.',
      'not-a-save': '이 게임의 저장 파일이 아닙니다.',
      'newer-version':
        '더 새로운 버전에서 만든 저장입니다. 새로고침해 최신 버전으로 연 뒤 다시 시도하세요.',
      'invalid-state': '저장 내용이 올바르지 않습니다.',
    },
    backupsTitle: '자동 백업',
    backupsHelp: '하루를 마칠 때마다 직전 저장을 백업합니다(최근 3개).',
    noBackups: '아직 백업이 없습니다.',
    restore: '이 백업으로 되돌리기',
    newGameTitle: '새 게임',
    newGameHelp: '처음부터 다시 시작합니다. 지금 진행 상황은 백업으로 옮겨 둡니다.',
    newGame: '새 게임 시작',
    newGameConfirm: '정말 처음부터 시작할까요?',
    confirm: '네, 시작합니다',
    started: '새 게임을 시작했습니다.',
  },
} as const;
