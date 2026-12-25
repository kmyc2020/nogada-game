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
  trying ? import('./ui/try').then((m) => m.loadTry(trying)) : null,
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
