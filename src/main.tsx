import { render } from 'preact';
import { applyComfort, DEFAULT_COMFORT } from './gfx/comfort';
import { startPwa } from './pwa/register';
import { browserStore } from './store/browser';
import { readSettings } from './store/settings';
import { App } from './ui/App';
import { ChunkWait } from './ui/chunks';
import './styles/global.css';

const root = document.getElementById('app');
if (!root) {
  throw new Error('#app 요소를 찾을 수 없습니다.');
}
const store = browserStore();
if (store) applyComfort(readSettings(store).comfort ?? DEFAULT_COMFORT);
// 데이터는 index.html이 코드와 나란히 미리 받는다(vite.config.ts)
render(<ChunkWait failed={false} />, root);
import('./content').then(
  ({ getGameData }) => render(<App data={getGameData()} />, root),
  () => render(<ChunkWait failed />, root),
);
startPwa();
