/** 떠내려온 쪽지(M9-30i)의 글. 뒤에서 받는 묶음에서만 쓴다 */
export const noteText = {
  title: '떠내려온 쪽지',
  riddle: '물에 번진 글씨로 두 줄이 적혀 있다.',
  picture: '반쯤 찢어진 풍경 그림이다. 붉은 ✕가 그려져 있다.',
  /** 그림 뒷면: 마을이면 마을 이름, 숲이면 첫 글자만 */
  backTown: (name: string) => `뒷면에 '${name}'라고 적혀 있다.`,
  backField: (name: string) =>
    `뒷면에 적힌 이름이 물에 지워졌다. 숲길 어딘가, '${name[0]}${'○'.repeat(name.length - 1)}'.`,
  town: (name: string) => `${name} 어딘가에 묻혀 있다.`,
  howRiddle: '답이 되는 곳을 찾아가, 문 앞이 아니라 그 곁의 땅에서 [파 보기]를 누르세요.',
  howPicture: '그림 속 자리를 찾아가 [파 보기]를 누르세요.',
  /** 저장이 아니라 화면에서만: 틀려도 괜찮다는 말 */
  free: '틀려도 잃는 것은 없어요.',
  drop: '모르겠다. 도로 띄워 보낸다',
  close: '찾으러 간다',
  done: '닫기',
  chip: '쪽지 보기',
  count: (n: number, all: number) => `지금까지 찾은 쪽지 ${n} / ${all}`,
  found: '땅속에서 작은 상자가 나왔다!',
  answer: (name: string) => `답은 ${name}.`,
  prize: (emoji: string, name: string) => `${emoji} ${name}. 집에 꾸밀 수 있어요`,
};

/** 수수께끼 두 줄과 답 */
export const riddles: Record<string, { lines: readonly [string, string]; answer: string }> = {
  'note.riddle_well': {
    lines: ['하늘을 보려면 고개를 숙여야 하고', '목마른 이에게만 줄을 내어 준다'],
    answer: '우물',
  },
  'note.riddle_lighthouse': {
    lines: ['한 발로 서서 밤마다 눈을 뜨고', '소리 한 번 없이 뱃사람을 부른다'],
    answer: '등대',
  },
  'note.riddle_hearth': {
    lines: ['나무를 먹고 흰 숨을 쉬는데', '제 배가 아니라 남의 배를 채운다'],
    answer: '부뚜막',
  },
  'note.riddle_board': {
    lines: ['입이 없는데 온 마을 부탁을 다 말하고', '종이를 떼어 가면 그제야 조용해진다'],
    answer: '의뢰 게시판',
  },
  'note.riddle_waystone': {
    lines: ['발이 없는데 가 본 길을 다 알고', '손을 얹으면 먼 문 앞에 데려다준다'],
    answer: '이정표 돌',
  },
  'note.riddle_tower': {
    lines: ['마을에서 키가 가장 큰데 걷지 못하고', '달이 없는 밤이면 혼자 바빠진다'],
    answer: '밤 망루',
  },
  'note.riddle_farm': {
    lines: ['하나를 맡기면 열로 갚고', '갚고 나면 다시 맨몸이 된다'],
    answer: '밭',
  },
  'note.riddle_smith': {
    lines: ['하루 종일 때리는 소리가 나는데', '맞은 쪽이 더 단단해져서 나온다'],
    answer: '대장간',
  },
  'note.riddle_ring': {
    lines: ['발 넷 달린 장사들은 안에서 겨루고', '주인은 둥근 줄 밖에서 소리만 친다'],
    answer: '펫 겨루기 터',
  },
  'note.riddle_ferry': {
    lines: ['물 위에서 살지만 물을 마시면 죽고', '섬과 뭍 사이를 오가며 늙는다'],
    answer: '섬 가는 배',
  },
  'note.riddle_bank': {
    lines: ['맡기면 새끼를 쳐서 돌려주고', '빌려 가면 새끼까지 데려오라 한다'],
    answer: '은행',
  },
  'note.riddle_stage': {
    lines: ['철마다 하루만 온 마을이 모이고', '나머지 날에는 빈 마루로 존다'],
    answer: '장날 무대',
  },
  'note.riddle_mine': {
    lines: ['밖이 한낮이어도 안은 늘 밤이고', '덜어 낼수록 속이 커진다'],
    answer: '굴',
  },
  'note.riddle_inn': {
    lines: ['해가 져야 눈을 뜨는 집', '샅바와 술 사발이 함께 기다린다'],
    answer: '달래 주막',
  },
  'note.riddle_carry': {
    lines: ['어깨에 얹으면 무겁고 내려놓으면 높아진다', '한 번도 내 것이었던 적은 없다'],
    answer: '짐터',
  },
  'note.riddle_masters': {
    lines: ['재주 있는 이만 부르는 높은 마루', '하나 붙을 때마다 등이 하나 켜진다'],
    answer: '명장 마루',
  },
  'note.riddle_spa': {
    lines: ['눈이 와도 식지 않는 물', '무거운 몸으로 들어가 가벼운 몸으로 나온다'],
    answer: '온천',
  },
  'note.riddle_logs': {
    lines: ['산에서는 서서 살다가', '내려와서는 누워서 쌓인다'],
    answer: '산판 짐터',
  },
  'note.riddle_pass_inn': {
    lines: ['오르던 이도 내리던 이도 여기서 신을 벗고', '고개는 못 재워도 고개 넘는 이는 재운다'],
    answer: '고개 주막',
  },
  'note.riddle_dive': {
    lines: ['숨을 오래 참는 이가 많이 거두는 밭', '울타리도 이랑도 없고 바위 하나뿐이다'],
    answer: '해녀 바위',
  },
  'note.riddle_isle_market': {
    lines: ['섬에서 말이 가장 많은 곳', '물건보다 값이 먼저 오간다'],
    answer: '섬 장터',
  },
  'note.riddle_isle_rock': {
    lines: ['파도가 하루 종일 등을 밀어 주는데', '검은 때가 한 번도 벗겨지지 않는다'],
    answer: '섬 갯바위',
  },
};
