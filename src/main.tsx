import { render } from 'preact';
import { applyComfort, DEFAULT_COMFORT } from './gfx/comfort';
import { startPwa } from './pwa/register';
import { browserStore } from './store/browser';
import { readSettings } from './store/settings';
import { App, opensTitle } from './ui/App';
import { ChunkWait, titleChunk } from './ui/chunks';
import './styles/global.css';

const root = document.getElementById('app');
if (!root) {
  throw new Error('#app 요소를 찾을 수 없습니다.');
}
const store = browserStore();
if (store) applyComfort(readSettings(store).comfort ?? DEFAULT_COMFORT);
// 데이터는 index.html이 코드와 나란히 미리 받는다(vite.config.ts)
render(<ChunkWait failed={false} />, root);
// `?try=<이름>`은 저장을 읽지도 쓰지도 않는 맛보기 판만 연다(MT-09)
const trying = new URLSearchParams(location.search).get('try');
if (!trying && opensTitle()) titleChunk.preload();
Promise.all([
  import('./content'),
  /^(field|road|secret|door|hunt|odd|pet|ride|grow|burst|abyss|trial)/.test(trying ?? '')
    ? import('./ui/try/TryField').then((m) => m.TryField)
    : /^case(\.|$)/.test(trying ?? '')
      ? import('./ui/try/TryCase').then((m) => m.TryCase)
      : trying === 'chore'
        ? import('./ui/try/TryChore').then((m) => m.TryChore)
        : trying === 'pal'
          ? import('./ui/try/TryPal').then((m) => m.TryPal)
          : /^fair(\.|$)/.test(trying ?? '')
            ? import('./ui/try/TryFair').then((m) => m.TryFair)
            : /^inn(\.|$)/.test(trying ?? '')
              ? import('./ui/try/TryInn').then((m) => m.TryInn)
              : /^exam(\.|$)/.test(trying ?? '')
                ? import('./ui/try/TryExam').then((m) => m.TryExam)
                : /^(feud|auction)(\.|$)/.test(trying ?? '')
                  ? import('./ui/try/TryFeud').then((m) => m.TryFeud)
                  : trying === 'tavern'
                    ? import('./ui/try/TryTavern').then((m) => m.TryTavern)
                    : trying === 'shop'
                      ? import('./ui/try/TryShop').then((m) => m.TryShop)
                      : /^cards(\.|$)/.test(trying ?? '')
                        ? import('./ui/try/TryCards').then((m) => m.TryCards)
                        : /^watch(\.|$)/.test(trying ?? '')
                          ? import('./ui/try/TryWatch').then((m) => m.TryWatch)
                          : /^blade(\.|$)/.test(trying ?? '')
                            ? import('./ui/try/TryBlade').then((m) => m.TryBlade)
                            : /^lord(\.|$)/.test(trying ?? '')
                              ? import('./ui/try/TryLord').then((m) => m.TryLord)
                              : /^(shield|path)(\.|$)/.test(trying ?? '')
                                ? import('./ui/try/TryDuel').then((m) => m.TryDuel)
                                : /^ring(\.|$)/.test(trying ?? '')
                                  ? import('./ui/try/TryRing').then((m) => m.TryRing)
                                  : /^museum(\.|$)/.test(trying ?? '')
                                    ? import('./ui/try/TryMuseum').then((m) => m.TryMuseum)
                                    : /^((today|affair|note)\..+|note|names|night|birthday(\..+)?|fete(\..+)?|own|grove|crew|grand|house|backed|forge|arms|wear|bag|posts|repair|work|gems|alloy|name|cook|promote|nursery|care|favor|fly|spa|team|legend|bonfire|egg|mythic|awaken|searoad|dragon(\.egg)?|sky(\.full)?|fairday|room|robe|sun|ledger(\.full)?)$/.test(
                                          trying ?? '',
                                        )
                                      ? import('./ui/try/TryVillage').then((m) => m.TryVillage)
                                      : null,
  trying ? import('./data/words').then((w) => w.wordsReady) : null,
  // 맛보기와 시험(?test=1)은 화면이 뜨자마자 무엇이든 한다. 게임은 창 묶음과 함께 받는다(ui/chunks)
  trying || new URLSearchParams(location.search).has('test') ? import('./core/reducerLate') : null,
]).then(
  ([{ getGameData }, Try]) => {
    const data = getGameData();
    render(Try ? <Try data={data} fieldId={trying} /> : <App data={data} />, root);
  },
  () => render(<ChunkWait failed />, root),
);
startPwa();
// 소리는 화면이 뜬 뒤에 받는다. 첫 누름부터 난다(M9-03)
setTimeout(
  () =>
    void import('./audio/speaker').then(
      (m) => m.startSpeaker(),
      () => {},
    ),
  600,
);
