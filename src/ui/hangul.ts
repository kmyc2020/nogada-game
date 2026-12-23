/** 한글 찾기(M8-07f): 'ㅅㅅ'처럼 초성만 쳐도, 글자를 치는 도중이어도 걸린다 */
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const BASE = 0xac00;
const isSyllable = (c: number) => c >= 0 && c < 11172;

function sameLetter(typed: string, letter: string): boolean {
  if (typed === letter) return true;
  const of = letter.charCodeAt(0) - BASE;
  if (!isSyllable(of)) return false;
  if (INITIALS.includes(typed)) return INITIALS[Math.floor(of / 588)] === typed;
  // 받침을 아직 안 친 글자: '가'는 '감'에도 걸린다
  const by = typed.charCodeAt(0) - BASE;
  return isSyllable(by) && by % 28 === 0 && Math.floor(of / 28) === by / 28;
}

export function matchesText(text: string, query: string): boolean {
  const word = [...text.replace(/\s/g, '').toLowerCase()];
  const typed = [...query.replace(/\s/g, '').toLowerCase()];
  if (typed.length === 0) return true;
  return word.some(
    (_, at) =>
      at + typed.length <= word.length && typed.every((c, i) => sameLetter(c, word[at + i]!)),
  );
}
