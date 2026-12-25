/** 그림일기(M9-50a)의 문구. 서른 장의 글은 data/diary.json */
export const diaryText = {
  tab: '일기',
  title: (n: number, all: number) => `그림일기 ${n}/${all}`,
  when: (day: number, season: string) => `${day}일째 · ${season}`,
  weather: (emoji: string, name: string) => `날씨 ${emoji} ${name}`,
  faded: '언제였더라… 날짜는 가물가물',
  blank: '아직 빈 장',
  prev: '앞장',
  next: '뒷장',
  page: (i: number, all: number) => `${i} / ${all}장`,
  all: '모든 장',
  help: [
    '처음 해낸 일은 그날의 모습 그대로 그림일기에 남아요. 그날 입은 옷과 곁에 있던 동무도 함께 그려져요.',
    '일기를 쓰기 전에 해낸 일은 빛바랜 그림으로 남아 있어요.',
  ],
  news: (titles: string) => `📔 그림일기에 새 장이 생겼어요: ${titles}`,
  try: {
    title: '그림일기 맛보기',
    note: '저장은 건드리지 않아요. 서른 장이 저마다 다른 날의 모습으로 채워져 있어요.',
    faded: '날짜를 잊은 장으로 보기',
    fresh: '날짜가 있는 장으로 보기',
  },
};
