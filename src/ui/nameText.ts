/** 별명(M9-40d)의 문구. 이름과 실마리는 data/nicknames.json */
export const nameText = {
  tab: '별명',
  got: (n: number, all: number) => `얻은 별명 ${n}/${all}`,
  left: '아직 모르는 별명',
  none: '아직 별명이 없어요. 살다 보면 누가 하나 지어 부를 거예요.',
  help: [
    '마을 사람들은 엉뚱한 것도 다 보고 있어요. 하던 대로 지내다 보면 별명이 하나씩 붙어요.',
    '하나를 골라 달면 사람들이 그 이름으로 불러 줘요. 힘이 세지지는 않아요. 다시 누르면 떼어요.',
  ],
  worn: '달고 있음',
  one: (emoji: string, name: string) => `${emoji} 별명이 생겼어요: ${name}`,
  many: (n: number, name: string) => `🏷️ 별명이 ${n}개 생겼어요. ‘${name}’도 있어요!`,
  where: '장부에서 골라 달 수 있어요.',
};
